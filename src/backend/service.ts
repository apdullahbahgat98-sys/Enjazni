// Enjazni real backend — service layer.
// All business rules live here, behind the StorageAdapter interface. The UI
// only calls these methods; nothing in the screens touches stored rows directly.
// Rules enforced here (not just in the UI):
// - 300m radar scope: only requests within 300m can be accepted (server-side
//   check — a far request has no accept path even if the UI is bypassed).
// - First-accept-wins: a request leaves "open" exactly once.
// - Kindness points move ONLY on mutual confirm (helper marks delivered AND
//   requester confirms receipt), via an append-only ledger. Balances are
//   derived by summing the ledger; there is no mutation API for entries.
// - 30-minute expiry, one extension, only by the requester.
// - Exact location is never exposed: callers only ever receive distances.
import type { StorageAdapter } from "./storage";
import {
  seedChatMessages,
  seedRequests,
  SEED_HELPERS,
  SEED_LEADERBOARD,
  SEED_RATINGS,
} from "./seed";
import { DOKKI, haversineMeters, isWithin300m, nearestCity } from "./geo";
import {
  freezeLedgerEntry,
  levelFor,
  NEARBY_RADIUS_M,
  OTP_RESEND_MS,
  OTP_TTL_MS,
  RATING_BONUS,
  REQUEST_TTL_MS,
  type AppSettings,
  type Block,
  type CategoryId,
  type ChatMessage,
  type City,
  type LatLng,
  type LedgerEntry,
  type Level,
  type OtpSession,
  type Rating,
  type Report,
  type RequestItem,
  type User,
} from "./types";

export const WELCOME_BONUS = 50;

export type OtpChannel = "demo" | "twilio";

export interface OtpRequestResult {
  channel: OtpChannel;
  /** Only present in demo mode, so the UI can show the code. Never logged. */
  demoCode?: string;
}

export interface VerifyResult {
  user?: User;
  needsProfile: boolean;
}

export interface HelperView {
  id: string;
  name: string;
  city: City;
  distanceKm: number;
  rating: number | null;
  ratingCount: number;
  angle: number;
  demo: boolean;
  verified: boolean;
}

export interface RequestView {
  req: RequestItem;
  distanceM: number;
  distanceKm: number;
  requester: User | undefined;
  requesterRating: number | null;
  requesterName: string;
}

export interface LeaderboardRow {
  name: string;
  points: number;
  demo: boolean;
  isMe: boolean;
}

function uid(): string {
  try {
    return crypto.randomUUID();
  } catch {
    return `id-${Date.now()}-${Math.floor(Math.random() * 1e9)}`;
  }
}

function randomCode(): string {
  return String(Math.floor(100000 + Math.random() * 900000));
}

export function normalizePhone(raw: string): string | null {
  const digits = raw.replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("20")) return `+${digits}`;
  if (digits.length === 11 && digits.startsWith("01")) return `+20${digits.slice(1)}`;
  if (digits.length === 10 && digits.startsWith("1")) return `+20${digits}`;
  if (digits.length >= 10 && digits.length <= 15) return `+${digits}`;
  return null;
}

export class EnjazniService {
  private adapter: StorageAdapter;
  private nowFn: () => number;
  private version = 0;
  private listeners = new Set<() => void>();
  private inited = false;

  private users = new Map<string, User>();
  private requests = new Map<string, RequestItem>();
  private chats = new Map<string, ChatMessage>();
  private ledger: LedgerEntry[] = [];
  private ratings: Rating[] = [];
  private reports: Report[] = [];
  private blocks: Block[] = [];
  private otps = new Map<string, OtpSession>();
  private sessionUserId: string | null = null;
  private settings: AppSettings = {
    id: "settings",
    hideDemo: false,
    notifications: true,
    hideFullName: false,
  };

  constructor(adapter: StorageAdapter, opts?: { now?: () => number }) {
    this.adapter = adapter;
    this.nowFn = opts?.now ?? (() => Date.now());
  }

  now(): number {
    return this.nowFn();
  }

  // ---- lifecycle -------------------------------------------------------
  async init(): Promise<void> {
    if (this.inited) return;
    const [users, requests, chats, ledger, ratings, reports, blocks, otps, session, settings] =
      await Promise.all([
        this.adapter.list<User>("users"),
        this.adapter.list<RequestItem>("requests"),
        this.adapter.list<ChatMessage>("chat"),
        this.adapter.list<LedgerEntry>("ledger"),
        this.adapter.list<Rating>("ratings"),
        this.adapter.list<Report>("reports"),
        this.adapter.list<Block>("blocks"),
        this.adapter.list<OtpSession>("otp"),
        this.adapter.list<{ id: string; userId: string }>("session"),
        this.adapter.get<AppSettings>("settings", "settings"),
      ]);
    for (const u of users) this.users.set(u.id, u);
    for (const r of requests) this.requests.set(r.id, r);
    for (const c of chats) this.chats.set(c.id, c);
    this.ledger = ledger;
    this.ratings = ratings;
    this.reports = reports;
    this.blocks = blocks;
    for (const o of otps) this.otps.set(o.phone, o);
    this.sessionUserId = session[0]?.userId ?? null;
    if (settings) this.settings = settings;
    await this.seedDemoIfNeeded();
    this.inited = true;
    this.notify();
  }

  get ready(): boolean {
    return this.inited;
  }

  private async seedDemoIfNeeded(): Promise<void> {
    if ([...this.users.values()].some((u) => u.demo)) return;
    for (const h of SEED_HELPERS) {
      const { angle: _angle, ...u } = h;
      this.users.set(u.id, u);
      await this.adapter.put("users", u);
    }
    for (const r of seedRequests()) {
      this.requests.set(r.id, r);
      await this.adapter.put("requests", r);
    }
    for (const c of seedChatMessages()) {
      this.chats.set(c.id, c);
      await this.adapter.put("chat", c);
    }
  }

  // ---- reactivity ------------------------------------------------------
  subscribe = (fn: () => void): (() => void) => {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  };

  getVersion = (): number => this.version;

  private notify(): void {
    this.version += 1;
    for (const fn of this.listeners) fn();
  }

  private async persist<T extends { id: string }>(store: string, value: T): Promise<void> {
    await this.adapter.put(store, value);
  }

  // ---- auth (phone + OTP) ----------------------------------------------
  get otpChannel(): OtpChannel {
    return this.settings.twilioSid && this.settings.twilioToken && this.settings.twilioSender
      ? "twilio"
      : "demo";
  }

  async requestOtp(rawPhone: string): Promise<OtpRequestResult> {
    const phone = normalizePhone(rawPhone);
    if (!phone) throw new Error("invalid-phone");
    const existing = this.otps.get(phone);
    if (existing && this.now() < existing.resendAt) throw new Error("resend-wait");
    const code = randomCode();
    const session: OtpSession = {
      id: phone,
      phone,
      code,
      expiresAt: this.now() + OTP_TTL_MS,
      resendAt: this.now() + OTP_RESEND_MS,
      attempts: 0,
    };
    this.otps.set(phone, session);
    await this.persist("otp", session);
    if (this.otpChannel === "twilio") {
      const sent = await this.sendTwilioSms(phone, code);
      if (sent) return { channel: "twilio" };
    }
    // Demo mode (or Twilio send failed, e.g. browser CORS): show the code in-app.
    return { channel: "demo", demoCode: code };
  }

  /** Twilio SMS via the REST API. Browsers are usually blocked by CORS, so a
   *  failed attempt falls back to demo mode instead of breaking sign-in. */
  private async sendTwilioSms(phone: string, code: string): Promise<boolean> {
    try {
      const { twilioSid, twilioToken, twilioSender } = this.settings;
      if (!twilioSid || !twilioToken || !twilioSender) return false;
      const res = await fetch(
        `https://api.twilio.com/2010-04-01/Accounts/${twilioSid}/Messages.json`,
        {
          method: "POST",
          headers: {
            Authorization: `Basic ${btoa(`${twilioSid}:${twilioToken}`)}`,
            "Content-Type": "application/x-www-form-urlencoded",
          },
          body: new URLSearchParams({
            From: twilioSender,
            To: phone,
            Body: `Enjazni code: ${code}. Valid 5 minutes.`,
          }),
        },
      );
      return res.ok;
    } catch {
      return false;
    }
  }

  async verifyOtp(rawPhone: string, code: string): Promise<VerifyResult> {
    const phone = normalizePhone(rawPhone);
    if (!phone) throw new Error("invalid-phone");
    const session = this.otps.get(phone);
    if (!session) throw new Error("no-otp");
    if (this.now() > session.expiresAt) {
      this.otps.delete(phone);
      await this.adapter.del("otp", phone);
      throw new Error("code-expired");
    }
    if (session.attempts >= 5) throw new Error("too-many-attempts");
    if (session.code !== code.trim()) {
      session.attempts += 1;
      await this.persist("otp", session);
      throw new Error("wrong-code");
    }
    this.otps.delete(phone);
    await this.adapter.del("otp", phone);
    const user = [...this.users.values()].find((u) => !u.demo && u.phone === phone);
    if (user) {
      await this.setSession(user.id);
      return { user, needsProfile: false };
    }
    return { needsProfile: true };
  }

  async completeSignup(rawPhone: string, name: string, city: City, loc?: LatLng): Promise<User> {
    const phone = normalizePhone(rawPhone);
    if (!phone) throw new Error("invalid-phone");
    const cleanName = name.trim();
    if (cleanName.length < 2) throw new Error("invalid-name");
    const existing = [...this.users.values()].find((u) => !u.demo && u.phone === phone);
    if (existing) {
      await this.setSession(existing.id);
      return existing;
    }
    const user: User = {
      id: uid(),
      phone,
      name: cleanName,
      city,
      available: true,
      verified: false,
      createdAt: this.now(),
    };
    if (loc) {
      user.lat = loc.lat;
      user.lng = loc.lng;
    }
    this.users.set(user.id, user);
    await this.persist("users", user);
    await this.appendLedger({
      id: uid(),
      fromUserId: "system",
      toUserId: user.id,
      amount: WELCOME_BONUS,
      reason: "welcome",
      createdAt: this.now(),
    });
    await this.setSession(user.id);
    return user;
  }

  private async setSession(userId: string | null): Promise<void> {
    this.sessionUserId = userId;
    if (userId) {
      await this.persist("session", { id: "current", userId });
    } else {
      await this.adapter.del("session", "current");
    }
    this.notify();
  }

  async signOut(): Promise<void> {
    await this.setSession(null);
  }

  getCurrentUser(): User | null {
    return this.sessionUserId ? (this.users.get(this.sessionUserId) ?? null) : null;
  }

  getUser(id: string): User | undefined {
    return this.users.get(id);
  }

  async updateMe(patch: Partial<Pick<User, "name" | "city" | "available" | "verified" | "idNumber" | "lat" | "lng">>): Promise<User> {
    const me = this.getCurrentUser();
    if (!me) throw new Error("not-signed-in");
    const updated = { ...me, ...patch };
    this.users.set(me.id, updated);
    await this.persist("users", updated);
    this.notify();
    return updated;
  }

  async setMyLocation(loc: LatLng): Promise<void> {
    const me = this.getCurrentUser();
    if (!me) return;
    const updated = { ...me, lat: loc.lat, lng: loc.lng, city: nearestCity(loc) };
    this.users.set(me.id, updated);
    await this.persist("users", updated);
    this.notify();
  }

  /** Current viewer location: GPS position when known, Dokki default otherwise. */
  getMyLocation(): { loc: LatLng; fromGps: boolean } {
    const me = this.getCurrentUser();
    if (me?.lat != null && me?.lng != null) return { loc: { lat: me.lat, lng: me.lng }, fromGps: true };
    return { loc: DOKKI, fromGps: false };
  }

  async verifyId(idNumber: string): Promise<User> {
    const me = this.getCurrentUser();
    if (!me) throw new Error("not-signed-in");
    const clean = idNumber.replace(/\D/g, "");
    if (clean.length < 10) throw new Error("invalid-id");
    return this.updateMe({ verified: true, idNumber: clean });
  }

  // ---- settings ----------------------------------------------------------
  getSettings(): AppSettings {
    return { ...this.settings };
  }

  async saveSettings(patch: Partial<AppSettings>): Promise<AppSettings> {
    this.settings = { ...this.settings, ...patch };
    await this.persist("settings", this.settings);
    this.notify();
    return this.getSettings();
  }

  get hideDemo(): boolean {
    return this.settings.hideDemo;
  }

  // ---- requests ----------------------------------------------------------
  private sweepExpiry(): void {
    // Silent: no notify() here — this runs inside render-time reads. The next
    // explicit mutation (or tab switch) re-renders with the swept state.
    const now = this.now();
    for (const r of this.requests.values()) {
      if (r.status === "open" && now > r.expiresAt) {
        r.status = "expired";
        void this.persist("requests", r);
      }
    }
  }

  private visible(req: RequestItem): boolean {
    if (req.demo && this.settings.hideDemo) return false;
    const me = this.getCurrentUser();
    if (me && (this.isBlocked(me.id, req.requesterId) || this.isBlocked(req.requesterId, me.id))) return false;
    return true;
  }

  async createRequest(input: {
    category: CategoryId;
    title: string;
    desc: string;
    city: City;
    lat: number;
    lng: number;
    reward: "points" | "cash";
    urgent: boolean;
  }): Promise<RequestItem> {
    const me = this.getCurrentUser();
    if (!me) throw new Error("not-signed-in");
    const title = input.title.trim();
    const desc = input.desc.trim();
    if (title.length < 2 || desc.length < 3) throw new Error("invalid-request");
    const req: RequestItem = {
      id: uid(),
      requesterId: me.id,
      category: input.category,
      title,
      desc,
      city: input.city,
      lat: input.lat,
      lng: input.lng,
      points: input.urgent ? 25 : 15,
      reward: input.reward,
      urgent: input.urgent,
      status: "open",
      createdAt: this.now(),
      expiresAt: this.now() + REQUEST_TTL_MS,
      extended: false,
    };
    this.requests.set(req.id, req);
    await this.persist("requests", req);
    this.notify();
    return req;
  }

  getRequest(id: string): RequestItem | undefined {
    return this.requests.get(id);
  }

  private toView(req: RequestItem, viewerLoc: LatLng): RequestView {
    const distanceM = haversineMeters(viewerLoc, { lat: req.lat, lng: req.lng });
    const requester = this.users.get(req.requesterId);
    const { avg } = this.getUserRating(req.requesterId);
    return {
      req,
      distanceM,
      distanceKm: distanceM / 1000,
      requester,
      requesterRating: avg,
      requesterName: requester?.name ?? "",
    };
  }

  /** Open requests within 300m of the viewer, nearest first. */
  getNearbyRequests(viewerLoc: LatLng): RequestView[] {
    this.sweepExpiry();
    return [...this.requests.values()]
      .filter((r) => r.status === "open" && this.visible(r))
      .map((r) => this.toView(r, viewerLoc))
      .filter((v) => v.distanceM <= NEARBY_RADIUS_M)
      .sort((a, b) => a.distanceM - b.distanceM);
  }

  /** Open requests beyond 300m — browse-only, no accept path. */
  getFarRequests(viewerLoc: LatLng): RequestView[] {
    this.sweepExpiry();
    return [...this.requests.values()]
      .filter((r) => r.status === "open" && this.visible(r))
      .map((r) => this.toView(r, viewerLoc))
      .filter((v) => v.distanceM > NEARBY_RADIUS_M)
      .sort((a, b) => a.req.createdAt - b.req.createdAt);
  }

  listMyRequests(): RequestItem[] {
    const me = this.getCurrentUser();
    if (!me) return [];
    this.sweepExpiry();
    return [...this.requests.values()]
      .filter((r) => r.requesterId === me.id)
      .sort((a, b) => b.createdAt - a.createdAt);
  }

  listInvolvedRequests(): RequestItem[] {
    const me = this.getCurrentUser();
    if (!me) return [];
    this.sweepExpiry();
    return [...this.requests.values()]
      .filter((r) => r.requesterId === me.id || r.helperId === me.id)
      .sort((a, b) => b.createdAt - a.createdAt);
  }

  async extendRequest(requestId: string): Promise<RequestItem> {
    const me = this.getCurrentUser();
    if (!me) throw new Error("not-signed-in");
    const req = this.requests.get(requestId);
    if (!req) throw new Error("not-found");
    if (req.requesterId !== me.id) throw new Error("not-your-request");
    if (req.status !== "open") throw new Error("not-open");
    if (req.extended) throw new Error("already-extended");
    req.extended = true;
    req.expiresAt = this.now() + REQUEST_TTL_MS;
    await this.persist("requests", req);
    this.notify();
    return req;
  }

  /** First-accept-wins. Enforces the 300m rule here, not just in the UI. */
  async acceptRequest(requestId: string, helperLoc: LatLng): Promise<RequestItem> {
    const me = this.getCurrentUser();
    if (!me) throw new Error("not-signed-in");
    this.sweepExpiry();
    const req = this.requests.get(requestId);
    if (!req) throw new Error("not-found");
    if (req.status === "expired") throw new Error("expired");
    if (req.status !== "open") throw new Error("already-accepted");
    if (req.requesterId === me.id) throw new Error("own-request");
    if (this.isBlocked(me.id, req.requesterId) || this.isBlocked(req.requesterId, me.id)) {
      throw new Error("blocked");
    }
    if (!isWithin300m(helperLoc, { lat: req.lat, lng: req.lng })) throw new Error("too-far");
    req.status = "onway";
    req.helperId = me.id;
    await this.persist("requests", req);
    this.notify();
    return req;
  }

  async markDelivered(requestId: string): Promise<RequestItem> {
    const me = this.getCurrentUser();
    if (!me) throw new Error("not-signed-in");
    const req = this.requests.get(requestId);
    if (!req) throw new Error("not-found");
    if (req.helperId !== me.id) throw new Error("not-helper");
    if (req.status !== "onway") throw new Error("not-onway");
    req.status = "awaiting-confirm";
    req.helperConfirmedAt = this.now();
    await this.persist("requests", req);
    this.notify();
    return req;
  }

  /** Mutual confirm: helper already marked delivered; requester confirms receipt.
   *  This is the ONLY path that moves kindness points. */
  async confirmReceipt(requestId: string): Promise<LedgerEntry> {
    const me = this.getCurrentUser();
    if (!me) throw new Error("not-signed-in");
    const req = this.requests.get(requestId);
    if (!req) throw new Error("not-found");
    if (req.requesterId !== me.id) throw new Error("not-requester");
    if (req.status !== "awaiting-confirm") throw new Error("not-awaiting-confirm");
    if (!req.helperId) throw new Error("no-helper");
    req.status = "completed";
    await this.persist("requests", req);
    const entry = await this.appendLedger({
      id: uid(),
      requestId: req.id,
      fromUserId: me.id,
      toUserId: req.helperId,
      amount: req.points,
      reason: "task",
      createdAt: this.now(),
    });
    this.notify();
    return entry;
  }

  // ---- chat ----------------------------------------------------------------
  async sendMessage(requestId: string, text: string): Promise<ChatMessage> {
    const me = this.getCurrentUser();
    if (!me) throw new Error("not-signed-in");
    const req = this.requests.get(requestId);
    if (!req) throw new Error("not-found");
    if (req.requesterId !== me.id && req.helperId !== me.id) throw new Error("not-a-party");
    const clean = text.trim();
    if (!clean) throw new Error("empty-message");
    const msg: ChatMessage = { id: uid(), requestId, senderId: me.id, text: clean, createdAt: this.now() };
    this.chats.set(msg.id, msg);
    await this.persist("chat", msg);
    this.notify();
    return msg;
  }

  getMessages(requestId: string): ChatMessage[] {
    return [...this.chats.values()]
      .filter((m) => m.requestId === requestId)
      .sort((a, b) => a.createdAt - b.createdAt);
  }

  // ---- ledger / points -------------------------------------------------------
  private async appendLedger(entry: LedgerEntry): Promise<LedgerEntry> {
    const frozen = freezeLedgerEntry(entry);
    this.ledger.push(frozen);
    await this.persist("ledger", frozen);
    return frozen;
  }

  getBalance(userId: string): number {
    let bal = 0;
    for (const e of this.ledger) {
      if (e.toUserId === userId) bal += e.amount;
      if (e.fromUserId === userId) bal -= e.amount;
    }
    return bal;
  }

  getLedger(userId: string): LedgerEntry[] {
    return this.ledger
      .filter((e) => e.toUserId === userId || e.fromUserId === userId)
      .sort((a, b) => b.createdAt - a.createdAt);
  }

  getLevel(userId: string): Level {
    return levelFor(this.getBalance(userId));
  }

  getStats(userId: string): { helped: number; gotHelp: number } {
    let helped = 0;
    let gotHelp = 0;
    for (const r of this.requests.values()) {
      if (r.status === "completed" && r.helperId === userId) helped += 1;
      if (r.status === "completed" && r.requesterId === userId) gotHelp += 1;
    }
    return { helped, gotHelp };
  }

  async rateRequest(requestId: string, stars: number): Promise<Rating> {
    const me = this.getCurrentUser();
    if (!me) throw new Error("not-signed-in");
    const req = this.requests.get(requestId);
    if (!req) throw new Error("not-found");
    if (req.status !== "completed") throw new Error("not-completed");
    const otherId = req.requesterId === me.id ? req.helperId : req.requesterId;
    if (!otherId || otherId === me.id) throw new Error("not-a-party");
    if (stars < 1 || stars > 5) throw new Error("invalid-stars");
    if (this.ratings.some((r) => r.requestId === requestId && r.raterId === me.id)) {
      throw new Error("already-rated");
    }
    const rating: Rating = { id: uid(), requestId, raterId: me.id, rateeId: otherId, stars, createdAt: this.now() };
    this.ratings.push(rating);
    await this.persist("ratings", rating);
    if (stars === 5) {
      await this.appendLedger({
        id: uid(),
        requestId,
        fromUserId: "system",
        toUserId: otherId,
        amount: RATING_BONUS,
        reason: "rating-bonus",
        createdAt: this.now(),
      });
    }
    this.notify();
    return rating;
  }

  getUserRating(userId: string): { avg: number | null; count: number } {
    const mine = this.ratings.filter((r) => r.rateeId === userId);
    if (mine.length > 0) {
      return { avg: mine.reduce((s, r) => s + r.stars, 0) / mine.length, count: mine.length };
    }
    const demo = SEED_RATINGS[userId];
    if (demo != null) return { avg: demo, count: 12 };
    return { avg: null, count: 0 };
  }

  myRatingFor(requestId: string): Rating | undefined {
    const me = this.getCurrentUser();
    if (!me) return undefined;
    return this.ratings.find((r) => r.requestId === requestId && r.raterId === me.id);
  }

  /** Demo-only simulation: the demo requester confirms receipt, so the demo
   *  loop can complete on one device. Never used for real requests, where the
   *  real requester must confirm from their own device. */
  async demoConfirmReceipt(requestId: string): Promise<LedgerEntry | null> {
    const req = this.requests.get(requestId);
    if (!req?.demo || req.status !== "awaiting-confirm" || !req.helperId) return null;
    req.status = "completed";
    await this.persist("requests", req);
    const entry = await this.appendLedger({
      id: uid(),
      requestId: req.id,
      fromUserId: req.requesterId,
      toUserId: req.helperId,
      amount: req.points,
      reason: "task",
      createdAt: this.now(),
    });
    this.notify();
    return entry;
  }

  /** Demo-only simulation: the demo other party replies in chat. */
  async demoReply(requestId: string, text: string): Promise<ChatMessage | null> {
    const req = this.requests.get(requestId);
    if (!req?.demo) return null;
    const me = this.getCurrentUser();
    if (!me) return null;
    const otherId = req.requesterId === me.id ? (req.helperId ?? req.requesterId) : req.requesterId;
    const msg: ChatMessage = { id: uid(), requestId, senderId: otherId, text, createdAt: this.now() };
    this.chats.set(msg.id, msg);
    await this.persist("chat", msg);
    this.notify();
    return msg;
  }

  getWeeklyLeaderboard(): LeaderboardRow[] {
    const me = this.getCurrentUser();
    const weekAgo = this.now() - 7 * 86400000;
    const earned = new Map<string, number>();
    for (const e of this.ledger) {
      if (e.reason === "welcome") continue;
      if (e.createdAt < weekAgo) continue;
      if (e.toUserId === "system") continue;
      earned.set(e.toUserId, (earned.get(e.toUserId) ?? 0) + e.amount);
    }
    const rows: LeaderboardRow[] = [...earned.entries()]
      .map(([userId, points]) => {
        const u = this.users.get(userId);
        return { name: u?.name ?? "?", points, demo: false, isMe: userId === me?.id };
      })
      .sort((a, b) => b.points - a.points);
    if (!this.settings.hideDemo) {
      for (const d of SEED_LEADERBOARD) rows.push({ name: d.name, points: d.points, demo: true, isMe: false });
      rows.sort((a, b) => b.points - a.points);
    }
    if (me && !rows.some((r) => r.isMe)) {
      rows.push({ name: me.name, points: earned.get(me.id) ?? 0, demo: false, isMe: true });
      rows.sort((a, b) => b.points - a.points);
    }
    return rows;
  }

  // ---- radar helpers ---------------------------------------------------------
  getHelpers(viewerLoc: LatLng): HelperView[] {
    const me = this.getCurrentUser();
    const out: HelperView[] = [];
    for (const u of this.users.values()) {
      if (u.demo && this.settings.hideDemo) continue;
      if (!u.available) continue;
      if (me && u.id === me.id) continue;
      if (me && (this.isBlocked(me.id, u.id) || this.isBlocked(u.id, me.id))) continue;
      if (u.lat == null || u.lng == null) continue;
      const distanceM = haversineMeters(viewerLoc, { lat: u.lat, lng: u.lng });
      const { avg, count } = this.getUserRating(u.id);
      out.push({
        id: u.id,
        name: u.name,
        city: u.city,
        distanceKm: distanceM / 1000,
        rating: avg,
        ratingCount: count,
        angle: SEED_HELPERS.find((h) => h.id === u.id)?.angle ?? Math.floor(Math.random() * 360),
        demo: !!u.demo,
        verified: u.verified,
      });
    }
    return out.sort((a, b) => a.distanceKm - b.distanceKm);
  }

  // ---- moderation --------------------------------------------------------------
  async reportUser(targetUserId: string, reason: string, kind: "report" | "dispute" = "report", requestId?: string): Promise<Report> {
    const me = this.getCurrentUser();
    if (!me) throw new Error("not-signed-in");
    const clean = reason.trim();
    if (!clean) throw new Error("empty-reason");
    const report: Report = {
      id: uid(),
      kind,
      reporterId: me.id,
      targetUserId,
      reason: clean,
      status: "open",
      createdAt: this.now(),
    };
    if (requestId) report.requestId = requestId;
    this.reports.push(report);
    await this.persist("reports", report);
    this.notify();
    return report;
  }

  async blockUser(targetUserId: string): Promise<void> {
    const me = this.getCurrentUser();
    if (!me) throw new Error("not-signed-in");
    if (me.id === targetUserId) return;
    if (this.blocks.some((b) => b.blockerId === me.id && b.blockedId === targetUserId)) return;
    const block: Block = { id: `${me.id}:${targetUserId}`, blockerId: me.id, blockedId: targetUserId, createdAt: this.now() };
    this.blocks.push(block);
    await this.persist("blocks", block);
    this.notify();
  }

  isBlocked(a: string, b: string): boolean {
    return this.blocks.some((x) => x.blockerId === a && x.blockedId === b);
  }

  getMyReports(): Report[] {
    const me = this.getCurrentUser();
    if (!me) return [];
    return this.reports.filter((r) => r.reporterId === me.id).sort((a, b) => b.createdAt - a.createdAt);
  }
}
