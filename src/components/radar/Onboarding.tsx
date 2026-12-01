import { useState } from "react";
import { Heart, MapPin, Radar as RadarIcon, Sparkles, Trophy } from "lucide-react";
import { LanguageSwitcher } from "./RadarApp";
import { useI18n } from "./i18n";
import { cn } from "@/lib/utils";

export const ONBOARDED_KEY = "enjazni-onboarded";

/** Approved v2 logo mark: two house roofs + heart + amber dot. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 96" className={className} aria-hidden="true">
      <path d="M8 58 L38 30 L68 58" fill="none" stroke="currentColor" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M52 58 L82 30 L112 58" fill="none" stroke="currentColor" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" opacity="0.55" />
      <path d="M60 84 C44 72 36 62 42 53 C46 47 55 47 60 55 C65 47 74 47 78 53 C84 62 76 72 60 84 Z" fill="currentColor" opacity="0.9" />
      <circle cx="60" cy="18" r="7" fill="var(--accent)" />
    </svg>
  );
}

function SlideRadar() {
  return (
    <div className="relative mx-auto aspect-square w-full max-w-[240px] rounded-full bg-radar">
      {[1, 0.66, 0.33].map((s) => (
        <div key={s} className="absolute rounded-full border border-radar-line/30" style={{ inset: `${(1 - s) * 50}%` }} />
      ))}
      <div className="absolute inset-0 rounded-full border-2 border-radar-line/60" />
      <div className="animate-sweep absolute inset-0 rounded-full" style={{ background: "conic-gradient(from 0deg, color-mix(in oklab, var(--radar-line) 45%, transparent), transparent 25%)" }} />
      <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
        <span className="animate-ping-ring absolute inset-0 rounded-full bg-accent" />
        <span className="relative flex size-6 items-center justify-center rounded-full bg-accent ring-4 ring-accent/30">
          <MapPin className="size-3.5 text-accent-foreground" />
        </span>
      </span>
      {[["أ", 30, 25], ["س", 68, 62], ["م", 22, 70]].map(([ch, x, y]) => (
        <span key={ch} className="animate-blip absolute flex size-8 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-primary-glow text-xs font-bold text-radar-deep shadow-lg ring-2 ring-radar-deep" style={{ left: `${x}%`, top: `${y}%` }}>
          {ch}
        </span>
      ))}
    </div>
  );
}

function SlidePoints() {
  const { t } = useI18n();
  return (
    <div className="mx-auto w-full max-w-[260px] space-y-3">
      <div className="animate-pop rounded-3xl bg-primary p-5 text-primary-foreground shadow-lg shadow-primary/30">
        <p className="flex items-center gap-1.5 text-sm opacity-80"><Heart className="size-4" /> {t("kindness_points")}</p>
        <p className="mt-1 text-4xl font-extrabold">145 <span className="text-base">{t("points_word")}</span></p>
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-primary-foreground/20"><div className="h-full w-3/4 rounded-full bg-accent" /></div>
      </div>
      <div className="flex items-center gap-3 rounded-2xl border bg-card p-3 text-start text-card-foreground shadow-sm">
        <span className="flex size-11 items-center justify-center rounded-full bg-accent/30 text-accent-foreground"><Trophy className="size-5" /></span>
        <div><p className="text-sm font-bold">{t("b_hero")} 🏆</p><p className="text-xs text-muted-foreground">{t("ob3_badge")}</p></div>
      </div>
    </div>
  );
}

export function Onboarding({ onDone }: { onDone: () => void }) {
  const { t } = useI18n();
  const [step, setStep] = useState(0);
  const last = step === 2;
  const slides = [
    { title: t("ob1_title"), sub: t("ob1_sub"), art: "logo" },
    { title: t("ob2_title"), sub: t("ob2_sub"), art: "radar" },
    { title: t("ob3_title"), sub: t("ob3_sub"), art: "points" },
  ] as const;
  const slide = slides[step]!;
  return (
    <div className="flex h-full flex-col bg-radar-deep text-primary-foreground">
      <div className="flex items-center justify-between px-5 pt-6">
        <LanguageSwitcher className="bg-primary-foreground/10" />
        <button onClick={onDone} className="rounded-full bg-primary-foreground/10 px-4 py-1.5 text-xs font-bold transition-colors hover:bg-primary-foreground/20">
          {t("ob_skip")}
        </button>
      </div>

      <div key={step} className="animate-slide-up flex flex-1 flex-col items-center justify-center px-6 text-center">
        {slide.art === "logo" && (
          <div className="mb-2 flex flex-col items-center">
            <span className="flex size-28 items-center justify-center rounded-[2rem] bg-primary-foreground/10 ring-1 ring-primary-foreground/20">
              <LogoMark className="w-20 text-radar-line" />
            </span>
            <h1 className="mt-5 text-4xl font-extrabold">إنجزني <span className="text-radar-line">Enjazni</span></h1>
            <p className="mt-1 text-sm text-radar-line">{t("tagline")}</p>
          </div>
        )}
        {slide.art === "radar" && (
          <div className="mb-2 flex flex-col items-center">
            <span className="mb-4 flex size-14 items-center justify-center rounded-2xl bg-primary-foreground/10 ring-1 ring-primary-foreground/20">
              <RadarIcon className="size-7 text-radar-line" />
            </span>
            <SlideRadar />
          </div>
        )}
        {slide.art === "points" && (
          <div className="mb-2 flex flex-col items-center">
            <span className="mb-4 flex size-14 items-center justify-center rounded-2xl bg-primary-foreground/10 ring-1 ring-primary-foreground/20">
              <Sparkles className="size-7 text-radar-line" />
            </span>
            <SlidePoints />
          </div>
        )}
        <h2 className="mt-6 text-2xl font-extrabold leading-snug">{slide.title}</h2>
        <p className="mt-3 max-w-[300px] text-sm leading-relaxed opacity-80">{slide.sub}</p>
      </div>

      <div className="bg-background px-5 pb-6 pt-5 text-foreground">
        <div className="mb-5 flex items-center justify-center gap-2">
          {slides.map((_, i) => (
            <button key={i} aria-label={`slide ${i + 1}`} onClick={() => setStep(i)}
              className={cn("h-2 rounded-full transition-all", i === step ? "w-8 bg-accent" : "w-2 bg-muted-foreground/30")} />
          ))}
        </div>
        <button
          onClick={() => (last ? onDone() : setStep(step + 1))}
          className="w-full rounded-2xl bg-primary py-4 text-lg font-extrabold text-primary-foreground shadow-lg shadow-primary/30 transition-transform active:scale-95">
          {last ? t("ob_start") : t("ob_next")}
        </button>
      </div>
    </div>
  );
}
