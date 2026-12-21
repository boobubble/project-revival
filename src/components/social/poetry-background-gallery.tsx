import { useMemo, useState } from "react";
import { Check, ImageOff } from "lucide-react";
import {
  POETRY_CATEGORIES,
  backgroundsByCategory,
  findPoetryBackground,
  type PoetryBackgroundCategory,
} from "@/lib/social/poetry-backgrounds";
import { cn } from "@/lib/utils";

type Filter = PoetryBackgroundCategory | "All";

const FILTERS: Filter[] = ["All", ...POETRY_CATEGORIES];

/**
 * Background picker for the Create Poetry form: category filters, a "No
 * Background" option and a responsive thumbnail grid. Thumbnails are inline CSS
 * scenes, so nothing is fetched and off-screen tiles skip painting.
 */
export function PoetryBackgroundGallery({
  value,
  onChange,
}: {
  value: string | null;
  onChange: (id: string | null) => void;
}) {
  const [filter, setFilter] = useState<Filter>("All");
  const shown = useMemo(() => backgroundsByCategory(filter), [filter]);
  const selected = findPoetryBackground(value);

  return (
    <section className="poetry-backgrounds space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-sm font-semibold">Choose your poetry background</h4>
        <p className="text-[11px] text-muted-foreground">{shown.length} of 25 backgrounds</p>
      </div>

      <div
        className="poetry-bg-filters flex flex-wrap gap-1.5"
        role="group"
        aria-label="Filter backgrounds by category"
      >
        {FILTERS.map((item) => (
          <button
            key={item}
            type="button"
            aria-pressed={filter === item}
            onClick={() => setFilter(item)}
            className={cn(
              "rounded-full border px-2.5 py-1 text-[11px] transition-colors",
              filter === item
                ? "border-primary bg-primary/15 text-primary"
                : "border-border bg-secondary/40 text-muted-foreground hover:border-primary/50 hover:text-foreground",
            )}
          >
            {item}
          </button>
        ))}
      </div>

      <button
        type="button"
        aria-pressed={value === null}
        onClick={() => onChange(null)}
        className={cn(
          "flex w-full items-center gap-2 rounded-xl border px-3 py-2 text-left text-xs transition-colors",
          value === null
            ? "border-primary bg-primary/10 text-foreground"
            : "border-border bg-secondary/30 text-muted-foreground hover:border-primary/50",
        )}
      >
        <ImageOff className="size-4 shrink-0 text-muted-foreground" />
        <span className="min-w-0">
          <span className="block font-medium">No background</span>
          <span className="block text-[11px] text-muted-foreground">
            Use the standard poetry card.
          </span>
        </span>
        {value === null ? <Check className="ml-auto size-4 shrink-0 text-primary" /> : null}
      </button>

      <ul className="poetry-bg-grid grid grid-cols-2 gap-2 sm:grid-cols-3">
        {shown.map((bg) => {
          const active = selected?.id === bg.id;
          return (
            <li key={bg.id}>
              <button
                type="button"
                aria-pressed={active}
                aria-label={`${bg.name} — ${bg.category}`}
                onClick={() => onChange(bg.id)}
                className={cn("poetry-bg-thumb group", active && "is-selected")}
                style={{ backgroundImage: bg.image, backgroundColor: bg.color }}
              >
                <span className="poetry-bg-thumb-scrim" aria-hidden="true" />
                <span className="poetry-bg-thumb-label">{bg.category}</span>
                <span className="poetry-bg-thumb-name">{bg.name}</span>
                {active ? (
                  <span className="poetry-bg-check" aria-hidden="true">
                    <Check className="size-3.5" />
                  </span>
                ) : null}
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
