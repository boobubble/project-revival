import { useState } from "react";
import { HeartHandshake } from "lucide-react";
import { DEFAULT_BRAND } from "@/lib/branding";

export function BrandLogo({
  source = DEFAULT_BRAND.logoUrl,
  compact = false,
  className = "",
  priority = false,
}: {
  source?: string | null;
  compact?: boolean;
  className?: string;
  priority?: boolean;
}) {
  const [failed, setFailed] = useState<string | null>(null);
  const image = source && source !== failed;
  return (
    <span
      className={`yaarzo-brand ${compact ? "yaarzo-brand-compact" : ""} ${className}`}
      role="img"
      aria-label="Yaarzo"
    >
      {image ? (
        <img
          src={source}
          alt=""
          width={1954}
          height={805}
          fetchPriority={priority ? "high" : "auto"}
          onError={() => setFailed(source)}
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
