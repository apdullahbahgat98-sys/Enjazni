import { useState, type CSSProperties } from "react";
import { Check, Heart, House, Sparkles, Trophy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useI18n } from "./i18n";

export function NeighbourFace({
  tone = 0,
  asleep = false,
  className,
}: {
  tone?: number;
  asleep?: boolean;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn("neighbour-face", `face-tone-${tone % 4}`, asleep && "face-asleep", className)}
    >
      <span className="face-hair" />
      <span className="face-eyes">
        <i />
        <i />
      </span>
      <span className="face-cheek cheek-start" />
      <span className="face-cheek cheek-end" />
      <span className="face-smile" />
    </span>
  );
}

export function Mascot({ available }: { available: boolean }) {
  const { t } = useI18n();
  const [happy, setHappy] = useState(false);
  return (
    <Button
      variant="unstyled"
      size="custom"
      title={t("mascot_hello")}
      aria-label={t("mascot_hello")}
      className={cn("mascot", happy && "mascot-happy")}
      onClick={() => {
        setHappy(true);
        setTimeout(() => setHappy(false), 1400);
      }}
    >
      <Sparkles className="mascot-spark" />
      <NeighbourFace asleep={!available} />
      <Heart className="mascot-heart" />
    </Button>
  );
}

export function EmptyNeighbourhood() {
  const { t } = useI18n();
  return (
    <div className="empty-neighbourhood">
      <div className="empty-art" aria-hidden="true">
        <House />
        <Heart />
        <Sparkles />
        <NeighbourFace tone={1} />
      </div>
      <h3>{t("empty_title")}</h3>
      <p>{t("empty_sub")}</p>
    </div>
  );
}

export function Celebration({ message, badge }: { message: string; badge?: boolean }) {
  const { t } = useI18n();
  return (
    <div className="celebration-overlay" role="status" aria-live="polite">
      <div className="celebration animate-pop">
        <div className="confetti" aria-hidden="true">
          {Array.from({ length: 18 }, (_, i) => (
            <i
              key={i}
              style={
                {
                  "--piece": i,
                  "--angle": `${i * 20}deg`,
                  "--travel": `${85 + (i % 4) * 18}px`,
                } as CSSProperties
              }
            />
          ))}
        </div>
        <span className="success-seal">{badge ? <Trophy /> : <Check />}</span>
        <h2>{message}</h2>
        {badge && (
          <p className="badge-celebration">
            <Sparkles />
            {t("badge_unlocked")}
          </p>
        )}
        <span className="celebration-hearts" aria-hidden="true">
          <Heart />
          <Sparkles />
          <Heart />
        </span>
      </div>
    </div>
  );
}
