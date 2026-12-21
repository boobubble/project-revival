import { levelFromXp } from "@/lib/social/competitions";

export function XpSummary({
  xp,
  compact = false,
}: {
  xp: number | null | undefined;
  compact?: boolean;
}) {
  if (xp == null) return <span className="text-xs text-muted-foreground">XP unavailable</span>;
  const level = levelFromXp(xp);
  if (compact)
    return (
      <span className="block text-xs text-primary">
        Level {level.level} · {level.xp.toLocaleString()} XP
      </span>
    );
  return (
    <section
      aria-label="XP and level"
      className="min-w-0 space-y-2 rounded-lg border border-primary/30 bg-primary/5 p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm font-semibold text-primary">Level {level.level}</span>
        <span className="text-lg font-bold text-amber">{level.xp.toLocaleString()} XP</span>
      </div>
      <div
        role="progressbar"
        aria-label="XP progress toward next level"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.floor(level.progress * 100)}
        aria-valuetext={`${(level.xp - level.start).toLocaleString()} of ${(level.next - level.start).toLocaleString()} XP toward level ${level.level + 1}`}
        className="h-2 overflow-hidden rounded-full bg-secondary"
      >
        <div
          className="h-full rounded-full bg-primary"
          style={{ width: `${level.progress * 100}%` }}
        />
      </div>
      <p className="text-xs text-muted-foreground">
        {(level.next - level.xp).toLocaleString()} XP to Level {level.level + 1} · next level at{" "}
        {level.next.toLocaleString()} XP
      </p>
    </section>
  );
}
