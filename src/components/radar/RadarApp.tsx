import { useEffect, useRef, useState } from "react";
import {
  I18nContext,
  LANGS,
  LANG_KEY,
  dirOf,
  isLang,
  translate,
  useI18n,
  type Key,
  type Lang,
} from "./i18n";
import {
  Radar as RadarIcon,
  ListChecks,
  Award,
  User,
  Plus,
  X,
  Star,
  MapPin,
  Clock,
  ShieldCheck,
  Send,
  ChevronLeft,
  Check,
  Bike,
  PackageCheck,
  Trophy,
  Heart,
  Medal,
  Bell,
  Moon,
  Eye,
  Coins,
  Sparkles,
  Globe,
} from "lucide-react";
import {
  CATEGORIES,
  HELPERS,
  INITIAL_HISTORY,
  INITIAL_REQUESTS,
  LEADERBOARD,
  categoryOf,
  type CategoryId,
  type HistoryItem,
  type Req,
} from "./data";
import { cn } from "@/lib/utils";

type Tab = "radar" | "requests" | "points" | "profile";

function Toggle({
  on,
  onChange,
  label,
}: {
  on: boolean;
  onChange: (v: boolean) => void;
  label: string;
}) {
  return (
    <button
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={() => onChange(!on)}
      className={cn(
        "relative h-7 w-12 shrink-0 rounded-full transition-colors",
        on ? "bg-primary" : "bg-muted-foreground/30",
      )}
    >
      <span
        className={cn(
          "absolute top-1 size-5 rounded-full bg-card shadow transition-all",
          on ? "start-6" : "start-1",
        )}
      />
    </button>
  );
}

type T = (key: Key, vars?: Record<string, string | number>) => string;
const ago = (t: T, m: number) =>
  m < 1 ? t("now") : m < 60 ? t("min_ago", { n: m }) : t("hr_ago", { n: Math.floor(m / 60) });
const catLabel = (t: T, id: CategoryId) => t(`cat_${id}` as Key);

export function LanguageSwitcher({ className }: { className?: string }) {
  const { lang, setLang, t } = useI18n();
  return (
    <label
      className={cn(
        "relative inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold",
        className,
      )}
    >
      <Globe className="size-4 shrink-0" />
      <span className="sr-only">{t("language")}</span>
      <select
        aria-label={t("language")}
        value={lang}
        onChange={(e) => isLang(e.target.value) && setLang(e.target.value)}
        className="cursor-pointer appearance-none bg-transparent outline-hidden"
      >
        {LANGS.map((l) => (
          <option key={l.code} value={l.code} className="text-foreground">
            {l.label}
          </option>
        ))}
      </select>
    </label>
  );
}

export function RadarApp() {
  const [lang, setLangState] = useState<Lang>("ar");
  useEffect(() => {
    const saved = localStorage.getItem(LANG_KEY);
    if (isLang(saved)) setLangState(saved);
  }, []);
  const setLang = (l: Lang) => {
    setLangState(l);
    localStorage.setItem(LANG_KEY, l);
  };
  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = dirOf(lang);
    document.title = `${translate(lang, "brand")} - ${translate(lang, "tagline")}`;
  }, [lang]);
  const t: T = (k, v) => translate(lang, k, v);
  return (
    <I18nContext.Provider value={{ lang, setLang, t }}>
      <AppShell />
    </I18nContext.Provider>
  );
}

function AppShell() {
  const { t, lang } = useI18n();
  const [tab, setTab] = useState<Tab>("radar");
  const [available, setAvailable] = useState(true);
  const [requests, setRequests] = useState<Req[]>(INITIAL_REQUESTS);
  const [openId, setOpenId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [success, setSuccess] = useState<string | null>(null);
  const [points, setPoints] = useState(145);
  const [history, setHistory] = useState<HistoryItem[]>(INITIAL_HISTORY);
  const [given, setGiven] = useState(23);
  const received = 7;

  const open = requests.find((r) => r.id === openId) ?? null;
  const update = (id: string, fn: (r: Req) => Req) =>
    setRequests((rs) => rs.map((r) => (r.id === id ? fn(r) : r)));

  const flash = (msg: string) => {
    setSuccess(msg);
    setTimeout(() => setSuccess(null), 1800);
  };

  const deliver = (r: Req) => {
    update(r.id, (x) => ({ ...x, status: "delivered" }));
    setPoints((p) => p + r.points);
    setGiven((g) => g + 1);
    setHistory((h) => [
      {
        id: `h${Date.now()}`,
        label: t("helped_person", { name: r.person, title: r.title }),
        points: r.points,
        when: t("now"),
      },
      ...h,
    ]);
    flash(t("ok_points", { n: r.points }));
  };

  return (
    <div
      className="min-h-screen bg-muted sm:flex sm:items-center sm:justify-center sm:py-6"
      dir={dirOf(lang)}
    >
      <div className="relative mx-auto flex h-[100dvh] w-full max-w-[420px] flex-col overflow-hidden bg-background font-sans sm:h-[860px] sm:rounded-[2.5rem] sm:border-8 sm:border-foreground/90 sm:shadow-2xl">
        <main className="flex-1 overflow-y-auto pb-24">
          <div key={tab} className="animate-slide-up">
            {tab === "radar" && (
              <RadarScreen
                available={available}
                setAvailable={setAvailable}
                requests={requests}
                onCreate={() => setCreating(true)}
                onOpen={setOpenId}
              />
            )}
            {tab === "requests" && (
              <RequestsScreen
                requests={requests}
                onOpen={setOpenId}
                onCreate={() => setCreating(true)}
              />
            )}
            {tab === "points" && <PointsScreen points={points} history={history} given={given} />}
            {tab === "profile" && (
              <ProfileScreen
                given={given}
                received={received}
                available={available}
                setAvailable={setAvailable}
              />
            )}
          </div>
        </main>

        <nav className="absolute inset-x-0 bottom-0 grid grid-cols-4 border-t bg-card/95 px-2 pb-3 pt-2 backdrop-blur">
          {(
            [
              ["radar", t("nav_radar"), RadarIcon],
              ["requests", t("nav_requests"), ListChecks],
              ["points", t("nav_points"), Award],
              ["profile", t("nav_profile"), User],
            ] as const
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              className={cn(
                "flex flex-col items-center gap-1 rounded-xl py-1.5 text-xs font-semibold transition-colors",
                tab === id ? "text-primary" : "text-muted-foreground",
              )}
            >
              <span
                className={cn(
                  "rounded-full px-4 py-1 transition-colors",
                  tab === id && "bg-secondary",
                )}
              >
                <Icon className="size-5" />
              </span>
              {label}
            </button>
          ))}
        </nav>

        {creating && (
          <CreateSheet
            onClose={() => setCreating(false)}
            onSubmit={(r) => {
              setRequests((rs) => [r, ...rs]);
              setCreating(false);
              setTab("requests");
              flash(t("ok_posted"));
            }}
          />
        )}
        {open && (
          <DetailSheet
            req={open}
            onClose={() => setOpenId(null)}
            onAccept={() =>
              update(open.id, (x) => ({
                ...x,
                status: "onway",
                chat: [...x.chat, { from: "them", text: "ألف شكر! مستنيك 🙏" }],
              }))
            }
            onDeliver={() => deliver(open)}
            onSend={(text) => {
              update(open.id, (x) => ({ ...x, chat: [...x.chat, { from: "me", text }] }));
              setTimeout(
                () =>
                  update(open.id, (x) => ({
                    ...x,
                    chat: [...x.chat, { from: "them", text: "تمام، ربنا يكرمك 👍" }],
                  })),
                1200,
              );
            }}
          />
        )}
        {success && (
          <div className="pointer-events-none absolute inset-0 z-50 flex items-center justify-center bg-foreground/30">
            <div className="animate-pop flex flex-col items-center gap-3 rounded-3xl bg-card px-8 py-6 shadow-2xl">
              <span className="flex size-16 items-center justify-center rounded-full bg-primary text-primary-foreground">
                <Check className="size-9" />
              </span>
              <p className="text-lg font-bold">{success}</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function RadarScreen({
  available,
  setAvailable,
  requests,
  onCreate,
  onOpen,
}: {
  available: boolean;
  setAvailable: (v: boolean) => void;
  requests: Req[];
  onCreate: () => void;
  onOpen: (id: string) => void;
}) {
  const { t } = useI18n();
  const [picked, setPicked] = useState<string | null>(null);
  const helper = HELPERS.find((h) => h.id === picked);
  const urgent = requests.filter((r) => r.status === "open").slice(0, 2);
  return (
    <div>
      <section className="rounded-b-[2rem] bg-radar-deep px-5 pb-6 pt-6 text-primary-foreground">
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
          <div className="min-w-0">
            <p className="text-sm opacity-70">{t("greeting", { name: "عبدالله" })}</p>
            <h1 className="text-2xl font-extrabold">
              إنجزني <span className="text-radar-line">Enjazni</span>
            </h1>
            <p className="text-xs text-radar-line">{t("tagline")}</p>
          </div>
          <div className="flex shrink-0 flex-col items-end gap-2">
            <LanguageSwitcher className="bg-primary-foreground/10" />
            <span className="flex items-center gap-1 rounded-full bg-primary-foreground/10 px-3 py-1.5 text-xs">
              <MapPin className="size-3.5" /> {t("location")}
            </span>
          </div>
        </div>

        <div className="relative mx-auto mt-5 aspect-square w-full max-w-[320px] rounded-full bg-radar">
          {[1, 0.66, 0.33].map((s) => (
            <div
              key={s}
              className="absolute rounded-full border border-radar-line/30"
              style={{ inset: `${(1 - s) * 50}%` }}
            />
          ))}
          <div className="absolute inset-0 rounded-full border-2 border-radar-line/60" />
          <div className="absolute inset-x-0 top-1/2 h-px bg-radar-line/15" />
          <div className="absolute inset-y-0 left-1/2 w-px bg-radar-line/15" />
          <div
            className="animate-sweep absolute inset-0 rounded-full"
            style={{
              background:
                "conic-gradient(from 0deg, color-mix(in oklab, var(--radar-line) 45%, transparent), transparent 25%)",
            }}
          />
          <span className="absolute left-1/2 top-2 -translate-x-1/2 text-[10px] text-radar-line">
            300{t("m")}
          </span>
          <span className="absolute left-1/2 top-[18%] -translate-x-1/2 text-[10px] text-radar-line/70">
            200{t("m")}
          </span>
          {HELPERS.map((h) => {
            const r = (h.distance / 300) * 46;
            const a = (h.angle * Math.PI) / 180;
            return (
              <button
                key={h.id}
                onClick={() => setPicked(h.id === picked ? null : h.id)}
                aria-label={h.name}
                className="animate-blip absolute flex size-8 items-center justify-center rounded-full bg-primary-glow text-xs font-bold text-radar-deep shadow-lg ring-2 ring-radar-deep"
                style={{
                  left: `${50 + r * Math.cos(a)}%`,
                  top: `${50 + r * Math.sin(a)}%`,
                  animationDelay: `${h.angle * 4}ms`,
                }}
              >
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
              <b>{helper.name}</b> · {helper.distance}
              {t("m")} · <Star className="size-3.5 fill-accent text-accent" />{" "}
              {helper.rating.toFixed(1)}
            </p>
          ) : (
            <p className="opacity-80">
              <b className="text-xl text-radar-line">{HELPERS.length}</b> {t("helpers_available")}
            </p>
          )}
        </div>

        <div className="flex items-center justify-between rounded-2xl bg-primary-foreground/10 p-4">
          <div>
            <p className="font-bold">{t("available")}</p>
            <p className="text-xs opacity-70">
              {available ? t("available_on") : t("available_off")}
            </p>
          </div>
          <Toggle on={available} onChange={setAvailable} label={t("available")} />
        </div>
      </section>

      <div className="px-5">
        <button
          onClick={onCreate}
          className="mt-5 flex w-full items-center justify-center gap-2 rounded-2xl bg-primary py-4 text-lg font-extrabold text-primary-foreground shadow-lg shadow-primary/30 transition-transform active:scale-95"
        >
          <Plus className="size-6" /> {t("ask_help")}
        </button>
        <h2 className="mb-3 mt-6 font-bold">{t("nearby")}</h2>
        <div className="space-y-3">
          {urgent.map((r) => (
            <RequestCard key={r.id} r={r} onOpen={onOpen} />
          ))}
        </div>
      </div>
    </div>
  );
}

function RequestCard({ r, onOpen }: { r: Req; onOpen: (id: string) => void }) {
  const { t } = useI18n();
  const c = categoryOf(r.category);
  const Icon = c.icon;
  return (
    <button
      onClick={() => onOpen(r.id)}
      className="grid w-full grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-2xl border bg-card p-3 text-start transition-all hover:shadow-md active:scale-[0.98]"
    >
      <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-secondary text-secondary-foreground">
        <Icon className="size-6" />
      </span>
      <div className="min-w-0">
        <div className="flex items-center gap-1.5">
          <p className="truncate font-bold">{r.title}</p>
        </div>
        <p className="mt-1 flex flex-wrap items-center gap-x-3 text-xs text-muted-foreground">
          <span className="flex items-center gap-1">
            <MapPin className="size-3" />
            {r.distance}
            {t("m")}
          </span>
          <span className="flex items-center gap-1">
            <Clock className="size-3" />
            {ago(t, r.minutesAgo)}
          </span>
          {r.urgent && <span className="font-bold text-destructive">{t("urgent")}</span>}
          {r.status === "onway" && <span className="font-bold text-primary">{t("onway")}</span>}
          {r.status === "delivered" && (
            <span className="font-bold text-primary">{t("delivered")} ✓</span>
          )}
          {r.mine && <span className="font-bold text-accent-foreground">{t("mine")}</span>}
        </p>
      </div>
      <span className="shrink-0 rounded-full bg-accent/30 px-2.5 py-1 text-xs font-bold text-accent-foreground">
        {r.reward === "cash" ? t("cash") : t("n_points", { n: r.points })}
      </span>
    </button>
  );
}

function RequestsScreen({
  requests,
  onOpen,
  onCreate,
}: {
  requests: Req[];
  onOpen: (id: string) => void;
  onCreate: () => void;
}) {
  const { t } = useI18n();
  const [filter, setFilter] = useState<"all" | "near" | "urgent">("all");
  const list = requests.filter((r) =>
    filter === "near" ? r.distance <= 150 : filter === "urgent" ? r.urgent : true,
  );
  return (
    <div className="px-5 pt-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-extrabold">{t("requests_title")}</h1>
        <button
          onClick={onCreate}
          aria-label={t("ask_help")}
          className="flex size-10 items-center justify-center rounded-full bg-primary text-primary-foreground"
        >
          <Plus />
        </button>
      </div>
      <p className="text-sm text-muted-foreground">{t("requests_sub")}</p>
      <div className="my-4 flex gap-2">
        {(
          [
            ["all", t("f_all")],
            ["near", t("f_near")],
            ["urgent", t("urgent")],
          ] as const
        ).map(([id, l]) => (
          <button
            key={id}
            onClick={() => setFilter(id)}
            className={cn(
              "rounded-full border px-4 py-1.5 text-sm font-semibold transition-colors",
              filter === id ? "border-primary bg-primary text-primary-foreground" : "bg-card",
            )}
          >
            {l}
          </button>
        ))}
      </div>
      <div className="space-y-3">
        {list.map((r) => (
          <RequestCard key={r.id} r={r} onOpen={onOpen} />
        ))}
      </div>
    </div>
  );
}

function Sheet({
  children,
  onClose,
  title,
}: {
  children: React.ReactNode;
  onClose: () => void;
  title: string;
}) {
  const { t } = useI18n();
  return (
    <div
      className="absolute inset-0 z-40 flex flex-col justify-end bg-foreground/40"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="animate-slide-up flex max-h-[92%] flex-col rounded-t-[2rem] bg-background"
      >
        <div className="flex items-center justify-between border-b px-5 py-4">
          <h2 className="text-lg font-extrabold">{title}</h2>
          <button onClick={onClose} aria-label={t("close")} className="rounded-full bg-muted p-2">
            <X className="size-5" />
          </button>
        </div>
        <div className="overflow-y-auto px-5 py-4">{children}</div>
      </div>
    </div>
  );
}

function CreateSheet({ onClose, onSubmit }: { onClose: () => void; onSubmit: (r: Req) => void }) {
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
            <button
              key={c.id}
              onClick={() => setCat(c.id)}
              className={cn(
                "flex items-center gap-1.5 rounded-full border px-3 py-2 text-sm font-semibold transition-all",
                cat === c.id
                  ? "scale-105 border-primary bg-primary text-primary-foreground"
                  : "bg-card",
              )}
            >
              <Icon className="size-4" />
              {catLabel(t, c.id)}
            </button>
          );
        })}
      </div>
      <label className="mb-2 mt-5 block text-sm font-bold" htmlFor="desc">
        {t("details_label")}
      </label>
      <textarea
        id="desc"
        value={desc}
        onChange={(e) => setDesc(e.target.value)}
        rows={3}
        placeholder={t("details_ph")}
        className="w-full rounded-2xl border bg-card p-3 text-sm outline-hidden focus:ring-2 focus:ring-ring"
      />
      <p className="mb-2 mt-5 text-sm font-bold">{t("urgency")}</p>
      <div className="grid grid-cols-2 gap-2">
        {(
          [
            [false, t("normal")],
            [true, `${t("urgent")} 🔥`],
          ] as const
        ).map(([v, l]) => (
          <button
            key={l}
            onClick={() => setUrgent(v)}
            className={cn(
              "rounded-2xl border py-3 font-bold transition-colors",
              urgent === v
                ? v
                  ? "border-destructive bg-destructive text-destructive-foreground"
                  : "border-primary bg-primary text-primary-foreground"
                : "bg-card",
            )}
          >
            {l}
          </button>
        ))}
      </div>
      <p className="mb-2 mt-5 text-sm font-bold">{t("reward")}</p>
      <div className="grid grid-cols-2 gap-2">
        {(
          [
            ["points", t("kindness_points"), Heart],
            ["cash", t("cash"), Coins],
          ] as const
        ).map(([v, l, Icon]) => (
          <button
            key={v}
            onClick={() => setReward(v)}
            className={cn(
              "flex items-center justify-center gap-2 rounded-2xl border py-3 font-bold transition-colors",
              reward === v ? "border-primary bg-secondary text-secondary-foreground" : "bg-card",
            )}
          >
            <Icon className="size-4" />
            {l}
          </button>
        ))}
      </div>
      <button
        disabled={!ok}
        onClick={() =>
          cat &&
          onSubmit({
            id: `r${Date.now()}`,
            category: cat,
            title: `${catLabel(t, cat)}${urgent ? ` - ${t("urgent")}` : ""}`,
            desc: desc.trim(),
            distance: 0,
            minutesAgo: 0,
            points: urgent ? 25 : 15,
            reward,
            urgent,
            person: "عبدالله",
            rating: 4.9,
            street: "عند بيتك",
            status: "open",
            mine: true,
            chat: [],
          })
        }
        className="mt-6 w-full rounded-2xl bg-primary py-4 text-lg font-extrabold text-primary-foreground transition-opacity disabled:opacity-40"
      >
        {t("publish")}
      </button>
    </Sheet>
  );
}

function DetailSheet({
  req,
  onClose,
  onAccept,
  onDeliver,
  onSend,
}: {
  req: Req;
  onClose: () => void;
  onAccept: () => void;
  onDeliver: () => void;
  onSend: (t: string) => void;
}) {
  const { t } = useI18n();
  const [msg, setMsg] = useState("");
  const endRef = useRef<HTMLDivElement>(null);
  useEffect(
    () => endRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }),
    [req.chat.length],
  );
  const c = categoryOf(req.category);
  const Icon = c.icon;
  const step = req.status === "open" ? 0 : req.status === "onway" ? 2 : 3;
  const steps = [
    [t("accepted"), Check],
    [t("onway"), Bike],
    [t("delivered"), PackageCheck],
  ] as const;
  return (
    <Sheet title={t("details_title")} onClose={onClose}>
      <div className="flex items-start gap-3">
        <span className="flex size-14 shrink-0 items-center justify-center rounded-2xl bg-secondary text-secondary-foreground">
          <Icon className="size-7" />
        </span>
        <div className="min-w-0">
          <p className="text-lg font-extrabold">{req.title}</p>
          <p className="text-xs text-muted-foreground">
            {catLabel(t, c.id)} · {req.distance}
            {t("m")} · {ago(t, req.minutesAgo)}
          </p>
        </div>
      </div>
      <p className="mt-3 rounded-2xl bg-muted p-3 text-sm leading-relaxed">{req.desc}</p>

      <div className="mt-4 flex items-center gap-3 rounded-2xl border bg-card p-3">
        <span className="flex size-11 items-center justify-center rounded-full bg-primary text-lg font-bold text-primary-foreground">
          {req.person[0]}
        </span>
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-1 font-bold">
            {req.person} <ShieldCheck className="size-4 text-primary" />
          </p>
          <p className="flex items-center gap-1 text-xs text-muted-foreground">
            <Star className="size-3 fill-accent text-accent" />
            {req.rating.toFixed(1)} · {req.street}
          </p>
        </div>
        <span className="rounded-full bg-accent/30 px-3 py-1 text-sm font-bold text-accent-foreground">
          {t("n_points", { n: req.points })}
        </span>
      </div>

      {req.status !== "open" && (
        <div className="mt-4 rounded-2xl border bg-card p-4">
          <div className="flex items-center justify-between">
            {steps.map(([l, I], i) => (
              <div key={l} className="flex flex-1 items-center">
                <div className="flex flex-col items-center gap-1">
                  <span
                    className={cn(
                      "flex size-9 items-center justify-center rounded-full transition-colors",
                      i < step
                        ? "bg-primary text-primary-foreground"
                        : "bg-muted text-muted-foreground",
                      i === step - 1 && req.status === "onway" && "ring-4 ring-primary/25",
                    )}
                  >
                    <I className="size-4" />
                  </span>
                  <span
                    className={cn(
                      "text-[11px] font-bold",
                      i < step ? "text-primary" : "text-muted-foreground",
                    )}
                  >
                    {l}
                  </span>
                </div>
                {i < 2 && (
                  <div
                    className={cn(
                      "mx-1 mb-5 h-1 flex-1 rounded-full",
                      i < step - 1 ? "bg-primary" : "bg-muted",
                    )}
                  />
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {!req.mine && req.status === "open" && (
        <button
          onClick={onAccept}
          className="mt-4 w-full rounded-2xl bg-primary py-4 text-lg font-extrabold text-primary-foreground active:scale-95"
        >
          {t("accept")}
        </button>
      )}
      {req.status === "onway" && (
        <button
          onClick={onDeliver}
          className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl bg-accent py-4 text-lg font-extrabold text-accent-foreground active:scale-95"
        >
          <PackageCheck /> {t("delivered")}
        </button>
      )}
      {req.status === "delivered" && (
        <p className="mt-4 flex items-center justify-center gap-2 rounded-2xl bg-secondary py-3 font-bold text-secondary-foreground">
          <Sparkles className="size-5" /> {t("earned", { n: req.points })}
        </p>
      )}
      {req.mine && req.status === "open" && (
        <p className="mt-4 rounded-2xl bg-secondary py-3 text-center text-sm font-bold text-secondary-foreground">
          {t("waiting", { n: HELPERS.length })}
        </p>
      )}

      {!req.mine && (
        <div className="mt-5">
          <p className="mb-2 text-sm font-bold">{t("chat")}</p>
          <div className="max-h-48 space-y-2 overflow-y-auto rounded-2xl bg-muted p-3">
            {req.chat.map((m, i) => (
              <div
                key={i}
                className={cn("flex", m.from === "me" ? "justify-start" : "justify-end")}
              >
                <p
                  className={cn(
                    "animate-pop max-w-[80%] rounded-2xl px-3 py-2 text-sm",
                    m.from === "me" ? "bg-primary text-primary-foreground" : "bg-card",
                  )}
                >
                  {m.text}
                </p>
              </div>
            ))}
            <div ref={endRef} />
          </div>
          <form
            className="mt-2 flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (msg.trim()) {
                onSend(msg.trim());
                setMsg("");
              }
            }}
          >
            <input
              value={msg}
              onChange={(e) => setMsg(e.target.value)}
              placeholder={t("msg_ph")}
              aria-label={t("message")}
              className="min-w-0 flex-1 rounded-full border bg-card px-4 py-2.5 text-sm outline-hidden focus:ring-2 focus:ring-ring"
            />
            <button
              aria-label={t("send")}
              className="flex size-11 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground"
            >
              <Send className="size-4 rtl:-scale-x-100" />
            </button>
          </form>
        </div>
      )}
    </Sheet>
  );
}

function PointsScreen({
  points,
  history,
  given,
}: {
  points: number;
  history: HistoryItem[];
  given: number;
}) {
  const { t } = useI18n();
  const meName = `عبدالله (${t("you")})`;
  const board = [...LEADERBOARD, { name: meName, points }].sort((a, b) => b.points - a.points);
  const badges = [
    { label: t("b_first"), icon: Heart, on: given >= 1 },
    { label: t("b_trusted"), icon: ShieldCheck, on: given >= 10 },
    { label: t("b_hero"), icon: Trophy, on: points >= 200 },
  ];
  return (
    <div className="px-5 pt-6">
      <h1 className="text-2xl font-extrabold">{t("points_title")}</h1>
      <div className="mt-4 rounded-3xl bg-primary p-6 text-primary-foreground shadow-lg shadow-primary/30">
        <p className="text-sm opacity-80">{t("balance")}</p>
        <p key={points} className="animate-pop mt-1 text-5xl font-extrabold">
          {points} <span className="text-lg">{t("points_word")}</span>
        </p>
        <p className="mt-2 text-xs opacity-80">
          {points >= 200 ? t("hero_done") : t("hero_left", { n: 200 - points })}
        </p>
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-primary-foreground/20">
          <div
            className="h-full rounded-full bg-accent transition-all"
            style={{ width: `${Math.min(100, (points / 200) * 100)}%` }}
          />
        </div>
      </div>

      <h2 className="mb-3 mt-6 font-bold">{t("badges")}</h2>
      <div className="grid grid-cols-3 gap-3">
        {badges.map(({ label, icon: I, on }) => (
          <div
            key={label}
            className={cn(
              "flex flex-col items-center gap-2 rounded-2xl border bg-card p-3 text-center",
              !on && "opacity-40 grayscale",
            )}
          >
            <span className="flex size-12 items-center justify-center rounded-full bg-accent/30 text-accent-foreground">
              <I className="size-6" />
            </span>
            <span className="text-xs font-bold">{label}</span>
          </div>
        ))}
      </div>

      <h2 className="mb-3 mt-6 font-bold">{t("leaderboard")}</h2>
      <div className="divide-y rounded-2xl border bg-card">
        {board.map((b, i) => (
          <div
            key={b.name}
            className={cn("flex items-center gap-3 p-3", b.name === meName && "bg-secondary")}
          >
            <span className="w-6 text-center font-extrabold text-muted-foreground">
              {i < 3 ? (
                <Medal className={cn("mx-auto size-5", i === 0 ? "text-accent" : "text-primary")} />
              ) : (
                i + 1
              )}
            </span>
            <span className="flex-1 font-semibold">{b.name}</span>
            <span className="font-bold text-primary">{b.points}</span>
          </div>
        ))}
      </div>

      <h2 className="mb-3 mt-6 font-bold">{t("history")}</h2>
      <div className="space-y-2 pb-4">
        {history.map((h) => (
          <div
            key={h.id}
            className="animate-slide-up grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-2xl border bg-card p-3"
          >
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold">{h.label}</p>
              <p className="text-xs text-muted-foreground">{h.when}</p>
            </div>
            <span
              className={cn("font-extrabold", h.points > 0 ? "text-primary" : "text-destructive")}
            >
              {h.points > 0 ? `+${h.points}` : h.points}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

function ProfileScreen({
  given,
  received,
  available,
  setAvailable,
}: {
  given: number;
  received: number;
  available: boolean;
  setAvailable: (v: boolean) => void;
}) {
  const { t } = useI18n();
  const [notif, setNotif] = useState(true);
  const [dark, setDark] = useState(false);
  const [hideName, setHideName] = useState(false);
  const rows = [
    { label: t("s_available"), icon: Heart, on: available, set: setAvailable },
    { label: t("s_notif"), icon: Bell, on: notif, set: setNotif },
    { label: t("s_dark"), icon: Moon, on: dark, set: setDark },
    { label: t("s_hide"), icon: Eye, on: hideName, set: setHideName },
  ];
  return (
    <div className="px-5 pt-6">
      <div className="flex flex-col items-center text-center">
        <span className="flex size-24 items-center justify-center rounded-full bg-primary text-4xl font-extrabold text-primary-foreground ring-4 ring-secondary">
          ع
        </span>
        <h1 className="mt-3 text-2xl font-extrabold">عبدالله</h1>
        <p className="mt-2 flex items-center gap-1.5 rounded-full bg-secondary px-3 py-1.5 text-xs font-bold text-secondary-foreground">
          <ShieldCheck className="size-4" /> {t("verified")}
        </p>
        <p className="mt-2 flex items-center gap-1 font-bold">
          {[1, 2, 3, 4, 5].map((i) => (
            <Star key={i} className="size-4 fill-accent text-accent" />
          ))}{" "}
          <span className="ms-1">4.9</span>
        </p>
      </div>
      <div className="mt-5 grid grid-cols-3 gap-3 text-center">
        {[
          [given, t("helped")],
          [received, t("got_helped")],
          [t("dokki"), t("area")],
        ].map(([v, l]) => (
          <div key={String(l)} className="rounded-2xl border bg-card p-3">
            <p className="text-xl font-extrabold text-primary">{v}</p>
            <p className="text-xs text-muted-foreground">{l}</p>
          </div>
        ))}
      </div>
      <h2 className="mb-3 mt-6 font-bold">{t("settings")}</h2>
      <div className="divide-y rounded-2xl border bg-card">
        {rows.map(({ label, icon: I, on, set }) => (
          <div key={label} className="flex items-center gap-3 p-4">
            <I className="size-5 text-primary" />
            <span className="flex-1 text-sm font-semibold">{label}</span>
            <Toggle on={on} onChange={set} label={label} />
          </div>
        ))}
        <div className="flex items-center gap-3 p-4">
          <Globe className="size-5 text-primary" />
          <span className="flex-1 text-sm font-semibold">{t("language")}</span>
          <LanguageSwitcher className="border bg-muted" />
        </div>
        <button className="flex w-full items-center gap-3 p-4 text-sm font-semibold text-destructive">
          <span className="flex-1 text-start">{t("logout")}</span>
          <ChevronLeft className="size-4 ltr:rotate-180" />
        </button>
      </div>
    </div>
  );
}
