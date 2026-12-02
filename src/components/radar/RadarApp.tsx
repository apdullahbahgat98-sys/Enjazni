import { useEffect, useRef, useState } from "react";
import { I18nContext, LANGS, LANG_KEY, dirOf, isLang, translate, useI18n, type Key, type Lang } from "./i18n";
import {
  Radar as RadarIcon, ListChecks, Award, User, Plus, X, Star, MapPin, Clock, ShieldCheck,
  Send, ChevronLeft, Check, Bike, PackageCheck, Trophy, Heart, Medal, Bell, Moon, Sun, Eye, Coins, Sparkles, Globe,
  Phone, Flag, Ban, MessageCircleWarning,
} from "lucide-react";
import {
  CATEGORIES, CITIES, categoryOf,
  type CategoryId, type City,
} from "./data";
import { Onboarding, ONBOARDED_KEY } from "./Onboarding";
import { cn } from "@/lib/utils";
import { useBackend } from "@/backend";
import type { EnjazniService, RequestView } from "@/backend/service";
import type { RequestItem, User as BackendUser } from "@/backend/types";
import { haversineMeters, nearestCity } from "@/backend/geo";
import { SEED_STREETS } from "@/backend/seed";

type Tab = "radar" | "requests" | "points" | "profile";

function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)}
      className={cn("relative h-7 w-12 shrink-0 rounded-full transition-colors", on ? "bg-primary" : "bg-muted-foreground/30")}
    >
      <span className={cn("absolute top-1 size-5 rounded-full bg-card shadow transition-all", on ? "start-6" : "start-1")} />
    </button>
  );
}

type T = (key: Key, vars?: Record<string, string | number>) => string;
const ago = (t: T, m: number) => (m < 1 ? t("now") : m < 60 ? t("min_ago", { n: m }) : t("hr_ago", { n: Math.floor(m / 60) }));
const fmtDist = (t: T, km: number) => (km < 1 ? `${Math.round(km * 1000)}${t("m")}` : `${Number.isInteger(km) ? km : km.toFixed(1)}${t("km")}`);
const catLabel = (t: T, id: CategoryId) => t(`cat_${id}` as Key);

function viewFor(svc: EnjazniService, req: RequestItem, loc: { lat: number; lng: number }): RequestView {
  const distanceM = haversineMeters(loc, { lat: req.lat, lng: req.lng });
  const requester = svc.getUser(req.requesterId);
  const { avg } = svc.getUserRating(req.requesterId);
  return {
    req,
    distanceM,
    distanceKm: distanceM / 1000,
    requester,
    requesterRating: avg,
    requesterName: requester?.name ?? "",
  };
}

export function LanguageSwitcher({ className }: { className?: string }) {
  const { lang, setLang, t } = useI18n();
  return (
    <label className={cn("relative inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold", className)}>
      <Globe className="size-4 shrink-0" />
      <span className="sr-only">{t("language")}</span>
      <select aria-label={t("language")} value={lang} onChange={(e) => isLang(e.target.value) && setLang(e.target.value)}
        className="cursor-pointer appearance-none bg-transparent outline-hidden">
        {LANGS.map((l) => <option key={l.code} value={l.code} className="text-foreground">{l.label}</option>)}
      </select>
    </label>
  );
}

export const THEME_KEY = "enjazni-theme";

export function RadarApp() {
  const [lang, setLangState] = useState<Lang>("ar");
  useEffect(() => {
    const saved = localStorage.getItem(LANG_KEY);
    if (isLang(saved)) setLangState(saved);
  }, []);
  const setLang = (l: Lang) => { setLangState(l); localStorage.setItem(LANG_KEY, l); };
  const [dark, setDark] = useState(false);
  useEffect(() => {
    const saved = localStorage.getItem(THEME_KEY);
    setDark(saved ? saved === "dark" : window.matchMedia("(prefers-color-scheme: dark)").matches);
  }, []);
  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
    localStorage.setItem(THEME_KEY, dark ? "dark" : "light");
  }, [dark]);
  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = dirOf(lang);
    document.title = `${translate(lang, "brand")} - ${translate(lang, "tagline")}`;
  }, [lang]);
  const t: T = (k, v) => translate(lang, k, v);
  return (
    <I18nContext.Provider value={{ lang, setLang, t }}>
      <AppShell dark={dark} setDark={setDark} />
    </I18nContext.Provider>
  );
}

/** Phone + OTP sign-in. In demo mode (no Twilio keys in settings) the code is
 *  shown inside the app; with Twilio configured it arrives by SMS. */
function AuthScreen() {
  const { t } = useI18n();
  const svc = useBackend();
  const [step, setStep] = useState<"phone" | "code" | "profile">("phone");
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [demoCode, setDemoCode] = useState<string | null>(null);
  const [isTwilio, setIsTwilio] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [resendIn, setResendIn] = useState(0);
  const [name, setName] = useState("");
  const [city, setCity] = useState<City>("الجيزة");
  useEffect(() => {
    if (resendIn <= 0) return;
    const id = setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => clearTimeout(id);
  }, [resendIn]);
  const errText = (e: unknown) => {
    const m = e instanceof Error ? e.message : "";
    if (m === "code-expired" || m === "no-otp") return t("auth_expired");
    if (m === "resend-wait") return t("auth_resend_in", { n: resendIn });
    return t("auth_wrong");
  };
  const sendCode = async () => {
    setBusy(true);
    setError(null);
    try {
      const r = await svc.requestOtp(phone);
      setIsTwilio(r.channel === "twilio");
      setDemoCode(r.demoCode ?? null);
      setResendIn(60);
      setStep("code");
    } catch (e) {
      setError(errText(e));
    } finally {
      setBusy(false);
    }
  };
  const verify = async () => {
    setBusy(true);
    setError(null);
    try {
      const r = await svc.verifyOtp(phone, code);
      if (r.needsProfile) setStep("profile");
    } catch (e) {
      setError(errText(e));
    } finally {
      setBusy(false);
    }
  };
  const finish = async () => {
    setBusy(true);
    setError(null);
    try {
      const { loc } = svc.getMyLocation();
      await svc.completeSignup(phone, name, city, loc);
    } catch (e) {
      setError(errText(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="flex min-h-[80dvh] flex-col justify-center px-6 py-10">
      <div className="mx-auto w-full max-w-sm">
        <p className="text-center text-4xl">🏮</p>
        <h1 className="mt-3 text-center text-2xl font-extrabold">{t("auth_title")}</h1>
        <p className="mt-1 text-center text-sm text-muted-foreground">{t("auth_sub")}</p>
        {step === "phone" && (
          <div className="mt-6">
            <label className="mb-2 block text-sm font-bold" htmlFor="phone">{t("auth_phone")}</label>
            <div className="flex items-center gap-2 rounded-2xl border bg-card px-3 py-3">
              <Phone className="size-5 shrink-0 text-primary" />
              <input id="phone" value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" dir="ltr"
                placeholder={t("auth_phone_ph")} className="min-w-0 flex-1 bg-transparent text-base outline-hidden" />
            </div>
            <button disabled={busy || phone.replace(/\D/g, "").length < 10} onClick={() => void sendCode()}
              className="mt-4 w-full rounded-2xl bg-primary py-4 text-lg font-extrabold text-primary-foreground disabled:opacity-40">
              {t("auth_send_code")}
            </button>
          </div>
        )}
        {step === "code" && (
          <div className="mt-6">
            <label className="mb-2 block text-sm font-bold" htmlFor="code">{t("auth_code")}</label>
            <input id="code" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
              inputMode="numeric" dir="ltr" placeholder={t("auth_code_ph")}
              className="w-full rounded-2xl border bg-card p-3 text-center text-2xl font-extrabold tracking-[0.5em] outline-hidden focus:ring-2 focus:ring-ring" />
            {!isTwilio && demoCode && (
              <p className="mt-3 rounded-2xl bg-secondary p-3 text-center text-sm font-bold text-secondary-foreground">
                {t("auth_demo_code")} <span dir="ltr" className="text-lg tracking-[0.3em]">{demoCode}</span>
              </p>
            )}
            <button disabled={busy || code.length !== 6} onClick={() => void verify()}
              className="mt-4 w-full rounded-2xl bg-primary py-4 text-lg font-extrabold text-primary-foreground disabled:opacity-40">
              {t("auth_verify")}
            </button>
            <button disabled={resendIn > 0 || busy} onClick={() => void sendCode()}
              className="mt-2 w-full rounded-2xl border bg-card py-3 text-sm font-bold disabled:opacity-40">
              {resendIn > 0 ? t("auth_resend_in", { n: resendIn }) : t("auth_resend")}
            </button>
          </div>
        )}
        {step === "profile" && (
          <div className="mt-6">
            <p className="mb-2 text-sm font-bold">{t("auth_new_name")}</p>
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder={t("auth_name_ph")}
              className="w-full rounded-2xl border bg-card p-3 text-sm outline-hidden focus:ring-2 focus:ring-ring" />
            <label className="mb-2 mt-4 flex items-center gap-2 rounded-2xl border bg-card px-3 py-2">
              <MapPin className="size-4 shrink-0 text-primary" />
              <span className="text-sm font-semibold">{t("city_filter")}</span>
              <select aria-label={t("city_filter")} value={city} onChange={(e) => setCity(e.target.value as City)}
                className="min-w-0 flex-1 cursor-pointer appearance-none bg-transparent text-sm font-semibold outline-hidden">
                {CITIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </label>
            <button disabled={busy || name.trim().length < 2} onClick={() => void finish()}
              className="mt-4 w-full rounded-2xl bg-primary py-4 text-lg font-extrabold text-primary-foreground disabled:opacity-40">
              {t("auth_start")}
            </button>
          </div>
        )}
        {error && <p className="mt-4 rounded-2xl bg-destructive/10 p-3 text-center text-sm font-bold text-destructive">{error}</p>}
      </div>
    </div>
  );
}

function AppShell({ dark, setDark }: { dark: boolean; setDark: (v: boolean) => void }) {
  const { t, lang } = useI18n();
  const svc = useBackend();
  const [tab, setTab] = useState<Tab>("radar");
  const [showOnboarding, setShowOnboarding] = useState(true);
  useEffect(() => {
    if (localStorage.getItem(ONBOARDED_KEY) === "1") setShowOnboarding(false);
  }, []);
  const finishOnboarding = () => {
    localStorage.setItem(ONBOARDED_KEY, "1");
    setShowOnboarding(false);
  };
  const replayOnboarding = () => {
    localStorage.removeItem(ONBOARDED_KEY);
    setShowOnboarding(true);
  };
  const [available, setAvailable] = useState(true);
  const [openId, setOpenId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [success, setSuccess] = useState<string | null>(null);
  const me = svc.getCurrentUser();
  const { loc } = svc.getMyLocation();
  const meId = me?.id;

  useEffect(() => {
    if (me) setAvailable(me.available);
  }, [me?.available]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!svc.ready || !me || me.lat != null) return;
    if (!("geolocation" in navigator)) return;
    navigator.geolocation.getCurrentPosition(
      (p) => { void svc.setMyLocation({ lat: p.coords.latitude, lng: p.coords.longitude }); },
      () => {},
      { timeout: 8000 },
    );
  }, [svc.ready, meId]); // eslint-disable-line react-hooks/exhaustive-deps

  const nearby = me ? svc.getNearbyRequests(loc) : [];
  const far = me ? svc.getFarRequests(loc) : [];
  const helpers = me ? svc.getHelpers(loc) : [];
  const openView = openId && me ? (() => { const r = svc.getRequest(openId); return r ? viewFor(svc, r, loc) : null; })() : null;

  const flash = (msg: string) => {
    setSuccess(msg);
    setTimeout(() => setSuccess(null), 1800);
  };

  const setAvailableBoth = (v: boolean) => {
    setAvailable(v);
    if (me) void svc.updateMe({ available: v });
  };

  const handleAccept = async (v: RequestView) => {
    try {
      await svc.acceptRequest(v.req.id, loc);
    } catch (e) {
      const m = e instanceof Error ? e.message : "";
      flash(m === "too-far" ? t("too_far") : m === "expired" ? t("expired_req") : t("accepted"));
    }
  };
  const handleDeliver = async (v: RequestView) => {
    await svc.markDelivered(v.req.id);
    if (v.req.demo) {
      setTimeout(() => {
        void svc.demoConfirmReceipt(v.req.id).then((e) => {
          if (e) flash(t("ok_points", { n: e.amount }));
        });
      }, 2000);
    }
  };
  const handleConfirm = async (v: RequestView) => {
    try {
      const e = await svc.confirmReceipt(v.req.id);
      flash(t("ok_points", { n: e.amount }));
    } catch {
      /* already confirmed or not awaiting confirm */
    }
  };
  const handleRate = async (v: RequestView, stars: number) => {
    try {
      await svc.rateRequest(v.req.id, stars);
      if (stars === 5) flash(t("ok_points", { n: 5 }));
    } catch {
      /* already rated */
    }
  };
  const handleSend = async (v: RequestView, text: string) => {
    await svc.sendMessage(v.req.id, text);
    if (v.req.demo) {
      setTimeout(() => { void svc.demoReply(v.req.id, t("chat_reply")); }, 1200);
    }
  };
  const handleExtend = async (v: RequestView) => {
    try {
      await svc.extendRequest(v.req.id);
      flash(t("extend"));
    } catch {
      /* already extended or not open */
    }
  };
  const handleReport = async (v: RequestView, reason: string) => {
    await svc.reportUser(v.req.requesterId, reason);
    flash(t("reported_ok"));
  };
  const handleDispute = async (v: RequestView, reason: string) => {
    await svc.reportUser(v.req.requesterId, reason, "dispute", v.req.id);
    flash(t("reported_ok"));
  };
  const handleBlock = async (v: RequestView) => {
    await svc.blockUser(v.req.requesterId);
    setOpenId(null);
  };
  const handleCreate = async (input: { category: CategoryId; desc: string; urgent: boolean; reward: "points" | "cash" }) => {
    const city = nearestCity(loc);
    await svc.createRequest({
      ...input,
      title: `${catLabel(t, input.category)}${input.urgent ? ` - ${t("urgent")}` : ""}`,
      city,
      lat: loc.lat,
      lng: loc.lng,
    });
    setCreating(false);
    setTab("requests");
    flash(t("ok_posted"));
  };

  // No early return on !svc.ready: onboarding must render on the server
  // exactly like before (otherwise the static build ships an empty shell).
  // The loading state only shows after onboarding, while the service loads.
  return (
    <div className="min-h-screen bg-muted sm:flex sm:items-center sm:justify-center sm:py-6" dir={dirOf(lang)}>
      <div className="relative mx-auto flex h-[100dvh] w-full max-w-[420px] flex-col overflow-hidden bg-background font-sans sm:h-[860px] sm:rounded-[2.5rem] sm:border-8 sm:border-foreground/90 sm:shadow-2xl">
        <main className={cn("flex-1 overflow-y-auto", !showOnboarding && me && "pb-24")}>
          {showOnboarding ? (
            <div className="h-full"><Onboarding onDone={finishOnboarding} /></div>
          ) : !svc.ready ? (
            <div className="flex min-h-[80dvh] items-center justify-center">
              <p className="text-4xl">🏮</p>
            </div>
          ) : !me ? (
            <AuthScreen />
          ) : (
            <div key={tab} className="animate-slide-up">
              {tab === "radar" && (
                <RadarScreen me={me} available={available} setAvailable={setAvailableBoth} helpers={helpers}
                  nearby={nearby} onCreate={() => setCreating(true)} onOpen={setOpenId} dark={dark} setDark={setDark} />
              )}
              {tab === "requests" && <RequestsScreen nearby={nearby} far={far} meId={me.id} onOpen={setOpenId} onCreate={() => setCreating(true)} />}
              {tab === "points" && <PointsScreen me={me} svc={svc} />}
              {tab === "profile" && <ProfileScreen me={me} svc={svc} available={available} setAvailable={setAvailableBoth} dark={dark} setDark={setDark} onShowOnboarding={replayOnboarding} />}
            </div>
          )}
        </main>

        {!showOnboarding && me && (
          <nav className="absolute inset-x-0 bottom-0 grid grid-cols-4 border-t bg-card/95 px-2 pb-3 pt-2 backdrop-blur">
          {([
            ["radar", t("nav_radar"), RadarIcon], ["requests", t("nav_requests"), ListChecks],
            ["points", t("nav_points"), Award], ["profile", t("nav_profile"), User],
          ] as const).map(([id, label, Icon]) => (
            <button key={id} onClick={() => setTab(id)}
              className={cn("flex flex-col items-center gap-1 rounded-xl py-1.5 text-xs font-semibold transition-colors",
                tab === id ? "text-primary" : "text-muted-foreground")}>
              <span className={cn("rounded-full px-4 py-1 transition-colors", tab === id && "bg-secondary")}><Icon className="size-5" /></span>
              {label}
            </button>
          ))}
          </nav>
        )}

        {creating && me && (
          <CreateSheet onClose={() => setCreating(false)} onSubmit={(r) => void handleCreate(r)} />
        )}
        {openView && me && (
          <DetailSheet v={openView} me={me} svc={svc}
            onClose={() => setOpenId(null)}
            onAccept={() => void handleAccept(openView)}
            onDeliver={() => void handleDeliver(openView)}
            onConfirm={() => void handleConfirm(openView)}
            onRate={(s) => void handleRate(openView, s)}
            onSend={(text) => void handleSend(openView, text)}
            onExtend={() => void handleExtend(openView)}
            onReport={(reason) => void handleReport(openView, reason)}
            onDispute={(reason) => void handleDispute(openView, reason)}
            onBlock={() => void handleBlock(openView)} />
        )}
        {success && (
          <div className="pointer-events-none absolute inset-0 z-50 flex items-center justify-center bg-foreground/30">
            <div className="animate-pop flex flex-col items-center gap-3 rounded-3xl bg-card px-8 py-6 shadow-2xl">
              <span className="flex size-16 items-center justify-center rounded-full bg-primary text-primary-foreground"><Check className="size-9" /></span>
              <p className="text-lg font-bold">{success}</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function RadarScreen({ me, available, setAvailable, helpers, nearby, onCreate, onOpen, dark, setDark }: {
  me: BackendUser; available: boolean; setAvailable: (v: boolean) => void;
  helpers: import("@/backend/service").HelperView[]; nearby: RequestView[];
  onCreate: () => void; onOpen: (id: string) => void;
  dark: boolean; setDark: (v: boolean) => void;
}) {
  const { t } = useI18n();
  const [picked, setPicked] = useState<string | null>(null);
  const helper = helpers.find((h) => h.id === picked);
  const urgent = nearby.slice(0, 2);
  return (
    <div>
      <section className="rounded-b-[2rem] bg-radar-deep px-5 pb-6 pt-6 text-primary-foreground">
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
          <div className="min-w-0">
            <p className="text-sm opacity-70">{t("greeting", { name: me.name })}</p>
            <h1 className="text-2xl font-extrabold">إنجزني <span className="text-radar-line">Enjazni</span></h1>
            <p className="text-xs text-radar-line">{t("tagline")}</p>
          </div>
          <div className="flex shrink-0 flex-col items-end gap-2">
            <div className="flex items-center gap-2">
              <button onClick={() => setDark(!dark)} aria-label={t("s_dark")}
                className="flex size-9 items-center justify-center rounded-full bg-primary-foreground/10 transition-colors hover:bg-primary-foreground/20">
                {dark ? <Sun className="size-4" /> : <Moon className="size-4" />}
              </button>
              <LanguageSwitcher className="bg-primary-foreground/10" />
            </div>
            <span className="flex items-center gap-1 rounded-full bg-primary-foreground/10 px-3 py-1.5 text-xs"><MapPin className="size-3.5" /> {t("location")}</span>
          </div>
        </div>

        <div className="relative mx-auto mt-5 aspect-square w-full max-w-[320px] rounded-full bg-radar">
          {[1, 0.66, 0.33].map((s) => (
            <div key={s} className="absolute rounded-full border border-radar-line/30" style={{ inset: `${(1 - s) * 50}%` }} />
          ))}
          <div className="absolute inset-0 rounded-full border-2 border-radar-line/60" />
          <div className="absolute inset-x-0 top-1/2 h-px bg-radar-line/15" />
          <div className="absolute inset-y-0 left-1/2 w-px bg-radar-line/15" />
          <div className="animate-sweep absolute inset-0 rounded-full" style={{ background: "conic-gradient(from 0deg, color-mix(in oklab, var(--radar-line) 45%, transparent), transparent 25%)" }} />
          <span className="absolute left-1/2 top-2 -translate-x-1/2 text-[10px] text-radar-line">1000{t("km")}</span>
          <span className="absolute left-1/2 top-[18%] -translate-x-1/2 text-[10px] text-radar-line/70">300{t("km")}</span>
          <span className="absolute left-1/2 top-[34%] -translate-x-1/2 text-[10px] text-radar-line/50">100{t("km")}</span>
          {helpers.map((h) => {
            const r = Math.sqrt(h.distanceKm / 1000) * 46;
            const a = (h.angle * Math.PI) / 180;
            return (
              <button key={h.id} onClick={() => setPicked(h.id === picked ? null : h.id)} aria-label={h.name}
                className="animate-blip absolute flex size-8 items-center justify-center rounded-full bg-primary-glow text-xs font-bold text-radar-deep shadow-lg ring-2 ring-radar-deep"
                style={{ left: `${50 + r * Math.cos(a)}%`, top: `${50 + r * Math.sin(a)}%`, animationDelay: `${h.angle * 4}ms` }}>
                {h.name[0]}
              </button>
            );
          })}
          <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
            <span className="animate-ping-ring absolute inset-0 rounded-full bg-accent" />
            <span className="relative flex size-6 items-center justify-center rounded-full bg-accent ring-4 ring-accent/30" />
          </div>
        </div>

        <div className="mt-3 h-12 text-center text-sm">
          {helper ? (
            <p className="animate-pop inline-flex items-center gap-2 rounded-full bg-primary-foreground/10 px-4 py-2">
              <b>{helper.name}</b> · {helper.city} · {fmtDist(t, helper.distanceKm)}
              {helper.rating != null && (<><Star className="size-3.5 fill-accent text-accent" /> {helper.rating.toFixed(1)}</>)}
            </p>
          ) : (
            <p className="opacity-80"><b className="text-xl text-radar-line">{helpers.length}</b> {t("helpers_available")}</p>
          )}
        </div>

        <div className="flex items-center justify-between rounded-2xl bg-primary-foreground/10 p-4">
          <div>
            <p className="font-bold">{t("available")}</p>
            <p className="text-xs opacity-70">{available ? t("available_on") : t("available_off")}</p>
          </div>
          <Toggle on={available} onChange={setAvailable} label={t("available")} />
        </div>
      </section>

      <div className="px-5">
        <button onClick={onCreate}
          className="mt-5 flex w-full items-center justify-center gap-2 rounded-2xl bg-primary py-4 text-lg font-extrabold text-primary-foreground shadow-lg shadow-primary/30 transition-transform active:scale-95">
          <Plus className="size-6" /> {t("ask_help")}
        </button>
        <h2 className="mb-3 mt-6 font-bold">{t("nearby")}</h2>
        {urgent.length === 0 ? (
          <p className="rounded-2xl border bg-card p-4 text-center text-sm text-muted-foreground">{t("no_nearby")}</p>
        ) : (
          <div className="space-y-3">{urgent.map((v) => <RequestCard key={v.req.id} v={v} meId={me.id} onOpen={onOpen} />)}</div>
        )}
      </div>
    </div>
  );
}

function RequestCard({ v, meId, onOpen }: { v: RequestView; meId: string; onOpen: (id: string) => void }) {
  const { t } = useI18n();
  const r = v.req;
  const c = categoryOf(r.category);
  const Icon = c.icon;
  return (
    <button onClick={() => onOpen(r.id)}
      className="grid w-full grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-2xl border bg-card p-3 text-start transition-all hover:shadow-md active:scale-[0.98]">
      <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-secondary text-secondary-foreground"><Icon className="size-6" /></span>
      <div className="min-w-0">
        <div className="flex items-center gap-1.5">
          <p className="truncate font-bold">{r.title}</p>
        </div>
        <p className="mt-1 flex flex-wrap items-center gap-x-3 text-xs text-muted-foreground">
          <span className="flex items-center gap-1"><MapPin className="size-3" />{r.city} · {fmtDist(t, v.distanceKm)}</span>
          <span className="flex items-center gap-1"><Clock className="size-3" />{ago(t, Math.max(0, Math.floor((Date.now() - r.createdAt) / 60000)))}</span>
          {r.urgent && <span className="font-bold text-destructive">{t("urgent")}</span>}
          {r.status === "onway" && <span className="font-bold text-primary">{t("onway")}</span>}
          {r.status === "awaiting-confirm" && <span className="font-bold text-primary">{t("awaiting_confirm")}</span>}
          {r.status === "completed" && <span className="font-bold text-primary">{t("delivered")} ✓</span>}
          {r.status === "expired" && <span className="font-bold text-muted-foreground">{t("expired_req")}</span>}
          {r.requesterId === meId && <span className="font-bold text-accent-foreground">{t("mine")}</span>}
        </p>
      </div>
      <span className="shrink-0 rounded-full bg-accent/30 px-2.5 py-1 text-xs font-bold text-accent-foreground">
        {r.reward === "cash" ? t("cash") : t("n_points", { n: r.points })}
      </span>
    </button>
  );
}

function RequestsScreen({ nearby, far, meId, onOpen, onCreate }: {
  nearby: RequestView[]; far: RequestView[]; meId: string;
  onOpen: (id: string) => void; onCreate: () => void;
}) {
  const { t } = useI18n();
  const [filter, setFilter] = useState<"all" | "near" | "urgent">("all");
  const [city, setCity] = useState<"all" | City>("all");
  const apply = (list: RequestView[]) => list.filter((v) => (city !== "all" && v.req.city !== city ? false : filter === "urgent" ? v.req.urgent : true));
  const nearList = apply(nearby);
  const farList = filter === "near" ? [] : apply(far);
  return (
    <div className="px-5 pt-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-extrabold">{t("requests_title")}</h1>
        <button onClick={onCreate} aria-label={t("ask_help")} className="flex size-10 items-center justify-center rounded-full bg-primary text-primary-foreground"><Plus /></button>
      </div>
      <p className="text-sm text-muted-foreground">{t("requests_sub")}</p>
      <label className="mt-4 flex items-center gap-2 rounded-2xl border bg-card px-3 py-2">
        <MapPin className="size-4 shrink-0 text-primary" />
        <span className="text-sm font-semibold">{t("city_filter")}</span>
        <select aria-label={t("city_filter")} value={city} onChange={(e) => setCity(e.target.value as "all" | City)}
          className="min-w-0 flex-1 cursor-pointer appearance-none bg-transparent text-sm font-semibold outline-hidden">
          <option value="all">{t("city_all")}</option>
          {CITIES.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
      </label>
      <div className="my-4 flex gap-2">
        {([["all", t("f_all")], ["near", t("f_near")], ["urgent", t("urgent")]] as const).map(([id, l]) => (
          <button key={id} onClick={() => setFilter(id)}
            className={cn("rounded-full border px-4 py-1.5 text-sm font-semibold transition-colors", filter === id ? "border-primary bg-primary text-primary-foreground" : "bg-card")}>{l}</button>
        ))}
      </div>
      <h2 className="mb-3 font-bold">{t("nearby_300")}</h2>
      {nearList.length === 0 ? (
        <p className="rounded-2xl border bg-card p-4 text-center text-sm text-muted-foreground">{t("no_nearby")}</p>
      ) : (
        <div className="space-y-3">{nearList.map((v) => <RequestCard key={v.req.id} v={v} meId={meId} onOpen={onOpen} />)}</div>
      )}
      {farList.length > 0 && (
        <>
          <h2 className="mb-3 mt-6 font-bold">{t("farther")}</h2>
          <div className="space-y-3">{farList.map((v) => <RequestCard key={v.req.id} v={v} meId={meId} onOpen={onOpen} />)}</div>
        </>
      )}
    </div>
  );
}

function Sheet({ children, onClose, title }: { children: React.ReactNode; onClose: () => void; title: string }) {
  const { t } = useI18n();
  return (
    <div className="absolute inset-0 z-40 flex flex-col justify-end bg-foreground/40" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} className="animate-slide-up flex max-h-[92%] flex-col rounded-t-[2rem] bg-background">
        <div className="flex items-center justify-between border-b px-5 py-4">
          <h2 className="text-lg font-extrabold">{title}</h2>
          <button onClick={onClose} aria-label={t("close")} className="rounded-full bg-muted p-2"><X className="size-5" /></button>
        </div>
        <div className="overflow-y-auto px-5 py-4">{children}</div>
      </div>
    </div>
  );
}

function CreateSheet({ onClose, onSubmit }: {
  onClose: () => void;
  onSubmit: (r: { category: CategoryId; desc: string; urgent: boolean; reward: "points" | "cash" }) => void;
}) {
  const { t } = useI18n();
  const [cat, setCat] = useState<CategoryId | null>(null);
  const [desc, setDesc] = useState("");
  const [urgent, setUrgent] = useState(false);
  const [reward, setReward] = useState<"points" | "cash">("points");
  const ok = cat && desc.trim().length > 2;
  return (
    <Sheet title={t("ask_help")} onClose={onClose}>
      <p className="mb-2 text-sm font-bold">{t("what_need")}</p>
      <div className="flex flex-wrap gap-2">
        {CATEGORIES.map((c) => {
          const Icon = c.icon;
          return (
            <button key={c.id} onClick={() => setCat(c.id)}
              className={cn("flex items-center gap-1.5 rounded-full border px-3 py-2 text-sm font-semibold transition-all",
                cat === c.id ? "scale-105 border-primary bg-primary text-primary-foreground" : "bg-card")}>
              <Icon className="size-4" />{catLabel(t, c.id)}
            </button>
          );
        })}
      </div>
      <label className="mb-2 mt-5 block text-sm font-bold" htmlFor="desc">{t("details_label")}</label>
      <textarea id="desc" value={desc} onChange={(e) => setDesc(e.target.value)} rows={3}
        placeholder={t("details_ph")}
        className="w-full rounded-2xl border bg-card p-3 text-sm outline-hidden focus:ring-2 focus:ring-ring" />
      <p className="mb-2 mt-5 text-sm font-bold">{t("urgency")}</p>
      <div className="grid grid-cols-2 gap-2">
        {([[false, t("normal")], [true, `${t("urgent")} 🔥`]] as const).map(([v, l]) => (
          <button key={l} onClick={() => setUrgent(v)}
            className={cn("rounded-2xl border py-3 font-bold transition-colors", urgent === v ? (v ? "border-destructive bg-destructive text-destructive-foreground" : "border-primary bg-primary text-primary-foreground") : "bg-card")}>{l}</button>
        ))}
      </div>
      <p className="mb-2 mt-5 text-sm font-bold">{t("reward")}</p>
      <div className="grid grid-cols-2 gap-2">
        {([["points", t("kindness_points"), Heart], ["cash", t("cash"), Coins]] as const).map(([v, l, Icon]) => (
          <button key={v} onClick={() => setReward(v)}
            className={cn("flex items-center justify-center gap-2 rounded-2xl border py-3 font-bold transition-colors", reward === v ? "border-primary bg-secondary text-secondary-foreground" : "bg-card")}>
            <Icon className="size-4" />{l}
          </button>
        ))}
      </div>
      <button disabled={!ok}
        onClick={() => cat && onSubmit({ category: cat, desc: desc.trim(), urgent, reward })}
        className="mt-6 w-full rounded-2xl bg-primary py-4 text-lg font-extrabold text-primary-foreground transition-opacity disabled:opacity-40">
        {t("publish")}
      </button>
    </Sheet>
  );
}

function DetailSheet({ v, me, svc, onClose, onAccept, onDeliver, onConfirm, onRate, onSend, onExtend, onReport, onDispute, onBlock }: {
  v: RequestView; me: BackendUser; svc: EnjazniService;
  onClose: () => void; onAccept: () => void; onDeliver: () => void; onConfirm: () => void;
  onRate: (stars: number) => void; onSend: (t: string) => void; onExtend: () => void;
  onReport: (reason: string) => void; onDispute: (reason: string) => void; onBlock: () => void;
}) {
  const { t } = useI18n();
  const [msg, setMsg] = useState("");
  const [stars, setStars] = useState(0);
  const [showReport, setShowReport] = useState(false);
  const [reportText, setReportText] = useState("");
  const [showDispute, setShowDispute] = useState(false);
  const [disputeText, setDisputeText] = useState("");
  const endRef = useRef<HTMLDivElement>(null);
  const req = v.req;
  const isMine = req.requesterId === me.id;
  const isHelper = req.helperId === me.id;
  const isParty = isMine || isHelper;
  const chat = svc.getMessages(req.id);
  const myRating = svc.myRatingFor(req.id);
  useEffect(() => endRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }), [chat.length]);
  const c = categoryOf(req.category);
  const Icon = c.icon;
  const step = req.status === "open" ? 0 : req.status === "onway" ? 1 : req.status === "awaiting-confirm" ? 2 : req.status === "completed" ? 3 : 0;
  const steps = [[t("accepted"), Check], [t("onway"), Bike], [t("delivered"), PackageCheck]] as const;
  const street = req.demo ? SEED_STREETS[req.id] : undefined;
  const within300 = v.distanceM <= 300;
  return (
    <Sheet title={t("details_title")} onClose={onClose}>
      <div className="flex items-start gap-3">
        <span className="flex size-14 shrink-0 items-center justify-center rounded-2xl bg-secondary text-secondary-foreground"><Icon className="size-7" /></span>
        <div className="min-w-0">
          <p className="text-lg font-extrabold">{req.title}</p>
          <p className="text-xs text-muted-foreground">{catLabel(t, c.id)} · {req.city} · {fmtDist(t, v.distanceKm)} · {ago(t, Math.max(0, Math.floor((Date.now() - req.createdAt) / 60000)))}</p>
        </div>
      </div>
      <p className="mt-3 rounded-2xl bg-muted p-3 text-sm leading-relaxed">{req.desc}</p>

      <div className="mt-4 flex items-center gap-3 rounded-2xl border bg-card p-3">
        <span className="flex size-11 items-center justify-center rounded-full bg-primary text-lg font-bold text-primary-foreground">{v.requesterName[0] ?? "؟"}</span>
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-1 font-bold">{v.requesterName} {v.requester?.verified && <ShieldCheck className="size-4 text-primary" />}</p>
          <p className="flex items-center gap-1 text-xs text-muted-foreground">
            {v.requesterRating != null && (<><Star className="size-3 fill-accent text-accent" />{v.requesterRating.toFixed(1)} · </>)}
            {street ?? req.city}
          </p>
        </div>
        <span className="rounded-full bg-accent/30 px-3 py-1 text-sm font-bold text-accent-foreground">{t("n_points", { n: req.points })}</span>
      </div>

      {req.status !== "open" && req.status !== "expired" && (
        <div className="mt-4 rounded-2xl border bg-card p-4">
          <div className="flex items-center justify-between">
            {steps.map(([l, I], i) => (
              <div key={l} className="flex flex-1 items-center">
                <div className="flex flex-col items-center gap-1">
                  <span className={cn("flex size-9 items-center justify-center rounded-full transition-colors", i < step ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground", i === step && req.status !== "completed" && "ring-4 ring-primary/25")}>
                    <I className="size-4" />
                  </span>
                  <span className={cn("text-[11px] font-bold", i < step ? "text-primary" : "text-muted-foreground")}>{l}</span>
                </div>
                {i < 2 && <div className={cn("mx-1 mb-5 h-1 flex-1 rounded-full", i < step - 1 ? "bg-primary" : "bg-muted")} />}
              </div>
            ))}
          </div>
        </div>
      )}

      {req.status === "expired" && (
        <p className="mt-4 rounded-2xl bg-muted py-3 text-center text-sm font-bold text-muted-foreground">{t("expired_req")}</p>
      )}
      {!isMine && req.status === "open" && within300 && (
        <button onClick={onAccept} className="mt-4 w-full rounded-2xl bg-primary py-4 text-lg font-extrabold text-primary-foreground active:scale-95">{t("accept")}</button>
      )}
      {!isMine && req.status === "open" && !within300 && (
        <p className="mt-4 rounded-2xl bg-muted py-3 text-center text-sm font-bold text-muted-foreground">{t("too_far")}</p>
      )}
      {isMine && req.status === "open" && (
        <>
          {!req.extended && (
            <button onClick={onExtend} className="mt-4 w-full rounded-2xl border bg-card py-3 font-bold">{t("extend")}</button>
          )}
          <p className="mt-4 rounded-2xl bg-secondary py-3 text-center text-sm font-bold text-secondary-foreground">{t("waiting", { n: 0 })}</p>
        </>
      )}
      {isHelper && req.status === "onway" && (
        <button onClick={onDeliver} className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl bg-accent py-4 text-lg font-extrabold text-accent-foreground active:scale-95">
          <PackageCheck /> {t("delivered")}
        </button>
      )}
      {isMine && req.status === "awaiting-confirm" && (
        <>
          <p className="mt-4 rounded-2xl bg-secondary py-3 text-center text-sm font-bold text-secondary-foreground">{t("delivered_wait")}</p>
          <button onClick={onConfirm} className="mt-4 w-full rounded-2xl bg-primary py-4 text-lg font-extrabold text-primary-foreground active:scale-95">{t("confirm_receipt")}</button>
        </>
      )}
      {req.status === "completed" && (
        <p className="mt-4 flex items-center justify-center gap-2 rounded-2xl bg-secondary py-3 font-bold text-secondary-foreground"><Sparkles className="size-5" /> {isHelper ? t("earned", { n: req.points }) : t("delivered")}</p>
      )}
      {req.status === "completed" && isParty && !myRating && (
        <div className="mt-4 rounded-2xl border bg-card p-4 text-center">
          <p className="mb-2 text-sm font-bold">{t("rate_title")}</p>
          <div className="flex justify-center gap-1">
            {[1, 2, 3, 4, 5].map((s) => (
              <button key={s} aria-label={`${s}`} onClick={() => { setStars(s); onRate(s); }}>
                <Star className={cn("size-8", s <= stars ? "fill-accent text-accent" : "text-muted-foreground")} />
              </button>
            ))}
          </div>
        </div>
      )}
      {req.status === "completed" && isParty && myRating && (
        <p className="mt-4 flex items-center justify-center gap-1 rounded-2xl bg-card py-3 text-sm font-bold">
          {[1, 2, 3, 4, 5].map((s) => (
            <Star key={s} className={cn("size-4", s <= myRating.stars ? "fill-accent text-accent" : "text-muted-foreground")} />
          ))}
        </p>
      )}

      {isParty && (req.status === "awaiting-confirm" || req.status === "completed" || req.status === "onway") && (
        <div className="mt-4">
          {!showDispute ? (
            <button onClick={() => setShowDispute(true)} className="flex w-full items-center justify-center gap-2 rounded-2xl border bg-card py-3 text-sm font-bold text-muted-foreground">
              <MessageCircleWarning className="size-4" /> {t("dispute")}
            </button>
          ) : (
            <div className="rounded-2xl border bg-card p-3">
              <input value={disputeText} onChange={(e) => setDisputeText(e.target.value)} placeholder={t("report_ph")}
                className="w-full rounded-xl border bg-background px-3 py-2 text-sm outline-hidden focus:ring-2 focus:ring-ring" />
              <button disabled={disputeText.trim().length < 3} onClick={() => { onDispute(disputeText.trim()); setShowDispute(false); setDisputeText(""); }}
                className="mt-2 w-full rounded-xl bg-primary py-2.5 text-sm font-bold text-primary-foreground disabled:opacity-40">{t("dispute")}</button>
            </div>
          )}
        </div>
      )}

      {!isMine && req.status === "open" && (
        <div className="mt-4 flex gap-2">
          {!showReport ? (
            <>
              <button onClick={() => setShowReport(true)} className="flex flex-1 items-center justify-center gap-1.5 rounded-2xl border bg-card py-3 text-sm font-bold text-muted-foreground">
                <Flag className="size-4" /> {t("report")}
              </button>
              <button onClick={onBlock} className="flex flex-1 items-center justify-center gap-1.5 rounded-2xl border bg-card py-3 text-sm font-bold text-muted-foreground">
                <Ban className="size-4" /> {t("block")}
              </button>
            </>
          ) : (
            <div className="w-full rounded-2xl border bg-card p-3">
              <input value={reportText} onChange={(e) => setReportText(e.target.value)} placeholder={t("report_ph")}
                className="w-full rounded-xl border bg-background px-3 py-2 text-sm outline-hidden focus:ring-2 focus:ring-ring" />
              <button disabled={reportText.trim().length < 3} onClick={() => { onReport(reportText.trim()); setShowReport(false); setReportText(""); }}
                className="mt-2 w-full rounded-xl bg-primary py-2.5 text-sm font-bold text-primary-foreground disabled:opacity-40">{t("report")}</button>
            </div>
          )}
        </div>
      )}

      {(!isMine || req.status !== "open") && (
        <div className="mt-5">
          <p className="mb-2 text-sm font-bold">{t("chat")}</p>
          <div className="max-h-48 space-y-2 overflow-y-auto rounded-2xl bg-muted p-3">
            {chat.map((m) => (
              <div key={m.id} className={cn("flex", m.senderId === me.id ? "justify-start" : "justify-end")}>
                <p className={cn("animate-pop max-w-[80%] rounded-2xl px-3 py-2 text-sm", m.senderId === me.id ? "bg-primary text-primary-foreground" : "bg-card")}>{m.text}</p>
              </div>
            ))}
            <div ref={endRef} />
          </div>
          {isParty && req.status !== "open" && (
            <form className="mt-2 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (msg.trim()) { onSend(msg.trim()); setMsg(""); } }}>
              <input value={msg} onChange={(e) => setMsg(e.target.value)} placeholder={t("msg_ph")} aria-label={t("message")}
                className="min-w-0 flex-1 rounded-full border bg-card px-4 py-2.5 text-sm outline-hidden focus:ring-2 focus:ring-ring" />
              <button aria-label={t("send")} className="flex size-11 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground"><Send className="size-4 rtl:-scale-x-100" /></button>
            </form>
          )}
        </div>
      )}
    </Sheet>
  );
}

function PointsScreen({ me, svc }: { me: BackendUser; svc: EnjazniService }) {
  const { t } = useI18n();
  const points = svc.getBalance(me.id);
  const level = svc.getLevel(me.id);
  const board = svc.getWeeklyLeaderboard();
  const stats = svc.getStats(me.id);
  const ledger = svc.getLedger(me.id);
  const history = ledger.map((e) => {
    const toMe = e.toUserId === me.id;
    const signed = toMe ? e.amount : -e.amount;
    let label: string;
    if (e.reason === "welcome") label = `${t("brand")} 🎉`;
    else if (e.reason === "rating-bonus") label = t("rate_title");
    else {
      const r = e.requestId ? svc.getRequest(e.requestId) : undefined;
      label = r ? t("helped_person", { name: svc.getUser(r.requesterId)?.name ?? "", title: r.title }) : t("n_points", { n: e.amount });
    }
    return { id: e.id, label, points: signed, when: ago(t, Math.max(0, Math.floor((Date.now() - e.createdAt) / 60000))) };
  });
  const badges = [
    { label: t("b_first"), icon: Heart, on: stats.helped >= 1 },
    { label: t("b_trusted"), icon: ShieldCheck, on: stats.helped >= 10 },
    { label: t("b_hero"), icon: Trophy, on: points >= 200 },
  ];
  return (
    <div className="px-5 pt-6">
      <h1 className="text-2xl font-extrabold">{t("points_title")}</h1>
      <div className="mt-4 rounded-3xl bg-primary p-6 text-primary-foreground shadow-lg shadow-primary/30">
        <p className="text-sm opacity-80">{t("balance")}</p>
        <p key={points} className="animate-pop mt-1 text-5xl font-extrabold">{points} <span className="text-lg">{t("points_word")}</span></p>
        <p className="mt-2 text-xs font-bold opacity-90">{t(`level_${level}` as Key)} · {points >= 200 ? t("hero_done") : t("hero_left", { n: 200 - points })}</p>
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-primary-foreground/20"><div className="h-full rounded-full bg-accent transition-all" style={{ width: `${Math.min(100, (points / 200) * 100)}%` }} /></div>
      </div>

      <h2 className="mb-3 mt-6 font-bold">{t("badges")}</h2>
      <div className="grid grid-cols-3 gap-3">
        {badges.map(({ label, icon: I, on }) => (
          <div key={label} className={cn("flex flex-col items-center gap-2 rounded-2xl border bg-card p-3 text-center", !on && "opacity-40 grayscale")}>
            <span className="flex size-12 items-center justify-center rounded-full bg-accent/30 text-accent-foreground"><I className="size-6" /></span>
            <span className="text-xs font-bold">{label}</span>
          </div>
        ))}
      </div>

      <h2 className="mb-3 mt-6 font-bold">{t("leaderboard")} · {t("weekly")}</h2>
      <div className="divide-y rounded-2xl border bg-card">
        {board.map((b, i) => (
          <div key={`${b.name}-${i}`} className={cn("flex items-center gap-3 p-3", b.isMe && "bg-secondary")}>
            <span className="w-6 text-center font-extrabold text-muted-foreground">{i < 3 ? <Medal className={cn("mx-auto size-5", i === 0 ? "text-accent" : "text-primary")} /> : i + 1}</span>
            <span className="flex-1 font-semibold">{b.name}{b.isMe ? ` (${t("you")})` : ""}</span>
            <span className="font-bold text-primary">{b.points}</span>
          </div>
        ))}
      </div>

      <h2 className="mb-3 mt-6 font-bold">{t("history")}</h2>
      <div className="space-y-2 pb-4">
        {history.length === 0 ? (
          <p className="rounded-2xl border bg-card p-4 text-center text-sm text-muted-foreground">{t("empty_sub")}</p>
        ) : history.map((h) => (
          <div key={h.id} className="animate-slide-up grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-2xl border bg-card p-3">
            <div className="min-w-0"><p className="truncate text-sm font-semibold">{h.label}</p><p className="text-xs text-muted-foreground">{h.when}</p></div>
            <span className={cn("font-extrabold", h.points > 0 ? "text-primary" : "text-destructive")}>{h.points > 0 ? `+${h.points}` : h.points}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function ProfileScreen({ me, svc, available, setAvailable, dark, setDark, onShowOnboarding }: {
  me: BackendUser; svc: EnjazniService;
  available: boolean; setAvailable: (v: boolean) => void;
  dark: boolean; setDark: (v: boolean) => void; onShowOnboarding: () => void;
}) {
  const { t } = useI18n();
  const settings = svc.getSettings();
  const [notif, setNotif] = useState(settings.notifications);
  const [hideName, setHideName] = useState(settings.hideFullName);
  const [hideDemo, setHideDemo] = useState(settings.hideDemo);
  const [sid, setSid] = useState(settings.twilioSid ?? "");
  const [token, setToken] = useState(settings.twilioToken ?? "");
  const [sender, setSender] = useState(settings.twilioSender ?? "");
  const [showId, setShowId] = useState(false);
  const [idNumber, setIdNumber] = useState("");
  const [idDone, setIdDone] = useState(false);
  const { avg } = svc.getUserRating(me.id);
  const stats = svc.getStats(me.id);
  const rows = [
    { label: t("s_available"), icon: Heart, on: available, set: setAvailable },
    { label: t("s_notif"), icon: Bell, on: notif, set: (v: boolean) => { setNotif(v); void svc.saveSettings({ notifications: v }); } },
    { label: t("s_dark"), icon: Moon, on: dark, set: setDark },
    { label: t("s_hide"), icon: Eye, on: hideName, set: (v: boolean) => { setHideName(v); void svc.saveSettings({ hideFullName: v }); } },
    { label: t("hide_demo"), icon: Eye, on: hideDemo, set: (v: boolean) => { setHideDemo(v); void svc.saveSettings({ hideDemo: v }); } },
  ];
  return (
    <div className="px-5 pt-6">
      <div className="flex flex-col items-center text-center">
        <span className="flex size-24 items-center justify-center rounded-full bg-primary text-4xl font-extrabold text-primary-foreground ring-4 ring-secondary">{me.name[0]}</span>
        <h1 className="mt-3 text-2xl font-extrabold">{me.name}</h1>
        {me.verified || idDone ? (
          <p className="mt-2 flex items-center gap-1.5 rounded-full bg-secondary px-3 py-1.5 text-xs font-bold text-secondary-foreground"><ShieldCheck className="size-4" /> {t("verified")}</p>
        ) : (
          <button onClick={() => setShowId(true)} className="mt-2 flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-bold">
            <ShieldCheck className="size-4" /> {t("verify_id")}
          </button>
        )}
        {showId && !me.verified && !idDone && (
          <div className="mt-3 flex w-full max-w-xs gap-2">
            <input value={idNumber} onChange={(e) => setIdNumber(e.target.value.replace(/\D/g, ""))} inputMode="numeric" dir="ltr"
              placeholder={t("id_ph")} className="min-w-0 flex-1 rounded-2xl border bg-card px-3 py-2 text-sm outline-hidden focus:ring-2 focus:ring-ring" />
            <button disabled={idNumber.length < 10} onClick={() => { void svc.verifyId(idNumber).then(() => setIdDone(true)); }}
              className="rounded-2xl bg-primary px-4 py-2 text-sm font-bold text-primary-foreground disabled:opacity-40">{t("auth_verify")}</button>
          </div>
        )}
        {idDone && <p className="mt-2 text-sm font-bold text-primary">{t("id_done")}</p>}
        <p className="mt-2 flex items-center gap-1 font-bold">
          {[1, 2, 3, 4, 5].map((i) => (
            <Star key={i} className={cn("size-4", avg != null && i <= Math.round(avg) ? "fill-accent text-accent" : "text-muted-foreground")} />
          ))}
          <span className="ms-1">{avg != null ? avg.toFixed(1) : "—"}</span>
        </p>
      </div>
      <div className="mt-5 grid grid-cols-3 gap-3 text-center">
        {[[stats.helped, t("helped")], [stats.gotHelp, t("got_helped")], [me.city, t("area")]].map(([v, l]) => (
          <div key={String(l)} className="rounded-2xl border bg-card p-3"><p className="truncate text-xl font-extrabold text-primary">{v}</p><p className="text-xs text-muted-foreground">{l}</p></div>
        ))}
      </div>
      <h2 className="mb-3 mt-6 font-bold">{t("settings")}</h2>
      <div className="divide-y rounded-2xl border bg-card">
        {rows.map(({ label, icon: I, on, set }) => (
          <div key={label} className="flex items-center gap-3 p-4">
            <I className="size-5 text-primary" /><span className="flex-1 text-sm font-semibold">{label}</span>
            <Toggle on={on} onChange={set} label={label} />
          </div>
        ))}
        <div className="flex items-center gap-3 p-4">
          <Globe className="size-5 text-primary" /><span className="flex-1 text-sm font-semibold">{t("language")}</span>
          <LanguageSwitcher className="border bg-muted" />
        </div>
        <button onClick={onShowOnboarding} className="flex w-full items-center gap-3 p-4 text-sm font-semibold">
          <Sparkles className="size-5 text-primary" /><span className="flex-1 text-start">{t("ob_again")}</span><ChevronLeft className="size-4 ltr:rotate-180" />
        </button>
        <button onClick={() => void svc.signOut()} className="flex w-full items-center gap-3 p-4 text-sm font-semibold text-destructive">
          <span className="flex-1 text-start">{t("logout")}</span><ChevronLeft className="size-4 ltr:rotate-180" />
        </button>
      </div>

      <h2 className="mb-3 mt-6 font-bold">{t("sms_settings")}</h2>
      <div className="space-y-2 rounded-2xl border bg-card p-4">
        <input value={sid} onChange={(e) => setSid(e.target.value)} placeholder={t("twilio_sid")} dir="ltr"
          className="w-full rounded-xl border bg-background px-3 py-2 text-sm outline-hidden focus:ring-2 focus:ring-ring" />
        <input value={token} onChange={(e) => setToken(e.target.value)} placeholder={t("twilio_token")} dir="ltr" type="password"
          className="w-full rounded-xl border bg-background px-3 py-2 text-sm outline-hidden focus:ring-2 focus:ring-ring" />
        <input value={sender} onChange={(e) => setSender(e.target.value)} placeholder={t("twilio_sender")} dir="ltr"
          className="w-full rounded-xl border bg-background px-3 py-2 text-sm outline-hidden focus:ring-2 focus:ring-ring" />
        <button onClick={() => void svc.saveSettings({ twilioSid: sid.trim(), twilioToken: token.trim(), twilioSender: sender.trim() })}
          className="w-full rounded-xl bg-primary py-2.5 text-sm font-bold text-primary-foreground">{t("twilio_save")}</button>
        <p className="text-xs text-muted-foreground">{svc.otpChannel === "twilio" ? "Twilio ✓" : t("twilio_demo")}</p>
      </div>
      <div className="h-6" />
    </div>
  );
}
