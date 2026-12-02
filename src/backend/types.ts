// Enjazni real backend — domain types.
// Local-first: all data lives in the user's browser (IndexedDB, in-memory
// fallback). No exact location is ever shown to another user — only distance.

export type CategoryId = "charger" | "pharmacy" | "ride" | "tools" | "quick" | "market";
export type City =
  | "القاهرة"
  | "الجيزة"
  | "الإسكندرية"
  | "المنصورة"
  | "طنطا"
  | "أسيوط"
  | "الأقصر"
  | "أسوان";

export interface LatLng {
  lat: number;
  lng: number;
}

export interface User {
  id: string;
  phone: string;
  name: string;
  city: City;
  /** Last known location. NEVER sent to other users; only distances derived from it are shown. */
  lat?: number;
  lng?: number;
  available: boolean;
  verified: boolean;
  idNumber?: string;
  createdAt: number;
  /** Demo seed neighbours are flagged and stored separately from real users. */
  demo?: boolean;
}

export type RequestStatus =
  | "open"
  | "onway"
  | "awaiting-confirm"
  | "completed"
  | "expired";

export interface RequestItem {
  id: string;
  requesterId: string;
  category: CategoryId;
  title: string;
  desc: string;
  city: City;
  lat: number;
  lng: number;
  points: number;
  reward: "points" | "cash";
  urgent: boolean;
  status: RequestStatus;
  helperId?: string;
  createdAt: number;
  expiresAt: number;
  extended: boolean;
  helperConfirmedAt?: number;
  /** Demo seed requests are flagged and stored separately from real requests. */
  demo?: boolean;
}

export interface ChatMessage {
  id: string;
  requestId: string;
  senderId: string;
  text: string;
  createdAt: number;
}

export type LedgerReason = "task" | "rating-bonus" | "welcome";

export interface LedgerEntry {
  id: string;
  requestId?: string;
  fromUserId: string;
  toUserId: string;
  amount: number;
  reason: LedgerReason;
  createdAt: number;
}

/** Append-only: entries are frozen after creation and balances are derived by summing. */
export function freezeLedgerEntry(e: LedgerEntry): LedgerEntry {
  return Object.freeze({ ...e });
}

export interface Rating {
  id: string;
  requestId: string;
  raterId: string;
  rateeId: string;
  stars: number;
  createdAt: number;
}

export interface Report {
  id: string;
  kind: "report" | "dispute";
  reporterId: string;
  targetUserId?: string;
  requestId?: string;
  reason: string;
  status: "open" | "resolved";
  createdAt: number;
}

export interface Block {
  id: string;
  blockerId: string;
  blockedId: string;
  createdAt: number;
}

export interface OtpSession {
  id: string;
  phone: string;
  code: string;
  expiresAt: number;
  resendAt: number;
  attempts: number;
}

export interface AppSettings {
  id: "settings";
  twilioSid?: string;
  twilioToken?: string;
  twilioSender?: string;
  /** Hide demo seed neighbours/requests from every screen. */
  hideDemo: boolean;
  notifications: boolean;
  hideFullName: boolean;
}

export type Level = "bronze" | "silver" | "gold";

export function levelFor(points: number): Level {
  if (points >= 200) return "gold";
  if (points >= 100) return "silver";
  return "bronze";
}

export const REQUEST_TTL_MS = 30 * 60 * 1000;
export const OTP_TTL_MS = 5 * 60 * 1000;
export const OTP_RESEND_MS = 60 * 1000;
export const RATING_BONUS = 5;
export const NEARBY_RADIUS_M = 300;
