import { createContext, useContext, useState } from "react";
import { HeartHandshake } from "lucide-react";
import { DEFAULT_BRAND } from "@/lib/branding";

/** The website logo currently in use; the page shell supplies the saved one. */
const ActiveLogo = createContext<string>(DEFAULT_BRAND.logoUrl);
export const ActiveLogoProvider = ActiveLogo.Provider;

export function BrandLogo({
  source,
  compact = false,
  className = "",
  priority = false,
}: {
  /** Omit for the active website logo; null shows the plain mark. */
  source?: string | null;
  compact?: boolean;
  className?: string;
  priority?: boolean;
}) {
  const active = useContext(ActiveLogo);
  const shown = source === undefined ? active : source;
  const [failed, setFailed] = useState<string | null>(null);
  const image = shown && shown !== failed;
  return (
    <span
      className={`yaarzo-brand ${compact ? "yaarzo-brand-compact" : ""} ${className}`}
      role="img"
      aria-label="Yaarzo"
    >
      {image ? (
        <img
          src={shown}
          alt=""
          width={800}
          height={330}
          fetchPriority={priority ? "high" : "auto"}
          onError={() => setFailed(shown)}
        />
      ) : (
        <>
          <span className="yaarzo-brand-mark">
            <HeartHandshake size={19} aria-hidden="true" />
          </span>
          {!compact && <span className="yaarzo-brand-name">{DEFAULT_BRAND.name}</span>}
        </>
      )}
    </span>
  );
}
