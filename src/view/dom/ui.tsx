import { useEffect, type ReactNode } from "react";
import { createPortal } from "react-dom";
import type { AnimalVM, FosterVM, Species } from "../../contracts";
import { useI18n } from "../../i18n/LocaleProvider";
import type { MessageKey } from "../../i18n";
import { COAT_CSS } from "../theme";

export function SpeciesIcon({ species, size = 22 }: { species: Species; size?: number }) {
  if (species === "dog") {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
        <path d="M6 6 3 9v5l3-2h12l3 2V9l-3-3-2 4H8L6 6Z" fill="currentColor" opacity=".9" />
        <path d="M8 12h8v5a4 4 0 0 1-8 0v-5Z" fill="currentColor" />
        <circle cx="10" cy="14" r="1" fill="#f3ebdd" />
        <circle cx="14" cy="14" r="1" fill="#f3ebdd" />
      </svg>
    );
  }
  if (species === "cat") {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
        <path d="M5 9 4 4l5 3h6l5-3-1 5v6a6 6 0 0 1-6 6h-2a6 6 0 0 1-6-6V9Z" fill="currentColor" />
        <circle cx="9.5" cy="12" r="1" fill="#f3ebdd" />
        <circle cx="14.5" cy="12" r="1" fill="#f3ebdd" />
        <path d="M11 15h2l-1 1.5L11 15Z" fill="#f3ebdd" />
      </svg>
    );
  }
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <ellipse cx="11" cy="14" rx="7" ry="6" fill="currentColor" />
      <circle cx="16" cy="9" r="4" fill="currentColor" />
      <path d="m20 8 3 2-3 2V8Z" fill="#e0a33e" />
      <circle cx="17" cy="8" r=".8" fill="#f3ebdd" />
    </svg>
  );
}

export function Tag({
  children,
  tone = "neutral",
}: {
  children: ReactNode;
  tone?: "neutral" | "good" | "bad" | "info" | "ink";
}) {
  return <span className={`tag tag-${tone}`}>{children}</span>;
}

export function statusTag(
  animal: AnimalVM,
  t: (key: MessageKey, params?: Record<string, string | number>) => string
) {
  if (animal.isNew) return <Tag tone="info">{t("status.new")}</Tag>;
  if (animal.status === "overflow") return <Tag tone="bad">{t("status.corridor")}</Tag>;
  if (animal.status === "medical") return <Tag tone="info">{t("status.clinic")}</Tag>;
  if (animal.status === "floor") return <Tag tone="good">{t("status.floor")}</Tag>;
  if (animal.status === "foster") return <Tag tone="good">{t("status.foster")}</Tag>;
  return null;
}

export function AnimalAvatar({
  animal,
  size = 38,
}: {
  animal: Pick<AnimalVM, "species" | "color" | "name">;
  size?: number;
}) {
  return (
    <span
      className="avatar"
      style={{
        width: size,
        height: size,
        background: COAT_CSS[animal.color],
        color: animal.color === "black" ? "#f3ebdd" : "#211d19",
      }}
      aria-hidden="true"
    >
      <SpeciesIcon species={animal.species} size={size * 0.62} />
    </span>
  );
}

export function AnimalChip({
  animal,
  selected,
  onClick,
  compact = false,
}: {
  animal: AnimalVM;
  selected?: boolean;
  onClick?: () => void;
  compact?: boolean;
}) {
  const { t } = useI18n();
  return (
    <button
      type="button"
      className={`animal-chip${selected ? " is-selected" : ""}${compact ? " is-compact" : ""}`}
      onClick={onClick}
    >
      <AnimalAvatar animal={animal} size={compact ? 30 : 38} />
      <span className="chip-main">
        <span className="chip-name">{animal.name}</span>
        <span className="chip-sub">
          {t(`age.${animal.age}` as MessageKey)} · {animal.breedLabel}
        </span>
      </span>
      <span className="chip-side">
        {animal.breed === "pit" && <Tag tone="info">{t("status.pit")}</Tag>}
        {statusTag(animal, t)}
        {animal.stress >= 78 && <Tag tone="bad">!</Tag>}
      </span>
    </button>
  );
}

export function FosterChip({ foster }: { foster: FosterVM }) {
  const { t } = useI18n();
  return (
    <span className={`foster-chip${foster.animal ? " is-full" : ""}`}>
      <span className="foster-kind">{foster.label}</span>
      {foster.animal ? (
        <span className="foster-name">{foster.animal.name}</span>
      ) : (
        <span className="foster-empty">{t("status.open")}</span>
      )}
      {foster.compatible && <Tag tone="good">{t("status.compatible")}</Tag>}
    </span>
  );
}

export function Meter({
  value,
  max = 100,
  tone = "ink",
  label,
}: {
  value: number;
  max?: number;
  tone?: "ink" | "good" | "bad" | "info";
  label?: string;
}) {
  const pct = Math.max(0, Math.min(100, (value / max) * 100));
  return (
    <div className={`meter meter-${tone}`} aria-label={label}>
      <span style={{ width: `${pct}%` }} />
    </div>
  );
}

export function Modal({
  open,
  onClose,
  children,
  className = "",
  labelledBy,
}: {
  open: boolean;
  onClose?: () => void;
  children: ReactNode;
  className?: string;
  labelledBy?: string;
}) {
  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose?.();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  if (!open) return null;
  return createPortal(
    <div
      className="backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <div
        className={`modal ${className}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
      >
        {children}
      </div>
    </div>,
    document.body
  );
}

export function ConditionTag({ animal }: { animal: AnimalVM }) {
  const { t } = useI18n();
  if (animal.condition === "normal") return null;
  return (
    <Tag tone={animal.condition === "injured" || animal.condition === "sick" ? "bad" : "neutral"}>
      {t(`condition.${animal.condition}` as MessageKey)}
    </Tag>
  );
}

export function SpeciesTag({ animal }: { animal: AnimalVM }) {
  const { t } = useI18n();
  return <Tag tone="neutral">{t(`species.${animal.species}` as MessageKey)}</Tag>;
}

export function LanguageSwitch() {
  const { locale, setLocale, t } = useI18n();
  return (
    <span className="lang-switch" role="group" aria-label={t("hud.language")}>
      <button
        type="button"
        className={locale === "en" ? "is-active" : ""}
        aria-pressed={locale === "en"}
        onClick={() => setLocale("en")}
      >
        EN
      </button>
      <button
        type="button"
        className={locale === "zh-HK" ? "is-active" : ""}
        aria-pressed={locale === "zh-HK"}
        onClick={() => setLocale("zh-HK")}
      >
        繁
      </button>
    </span>
  );
}
