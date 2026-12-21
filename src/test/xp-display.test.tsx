import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { XpSummary } from "@/components/social/xp-summary";
import { levelFromXp, levelStart } from "@/lib/social/competitions";

afterEach(cleanup);
describe("shared established XP levels", () => {
  it.each([
    [0, 1, 500, 0],
    [499, 1, 500, 0.998],
    [500, 2, 1500, 0],
    [1499, 2, 1500, 0.999],
    [1500, 3, 3000, 0],
    [3000, 4, 5000, 0],
    [5250, 5, 7500, 0.1],
    [1000000, 63, 1008000, (1000000 - 976500) / 31500],
  ])("%i XP has level %i and next threshold %i", (xp, level, next, progress) => {
    const value = levelFromXp(xp);
    expect(value.level).toBe(level);
    expect(value.next).toBe(next);
    expect(value.progress).toBeCloseTo(progress);
  });
  it("handles the largest exact supported total without iterating through all levels", () => {
    const value = levelFromXp(Number.MAX_SAFE_INTEGER);
    expect(value.start).toBeLessThanOrEqual(Number.MAX_SAFE_INTEGER);
    expect(value.next).toBeGreaterThan(Number.MAX_SAFE_INTEGER);
    expect(value.next).toBe(levelStart(value.level + 1));
  });
  it.each([NaN, Infinity, -Infinity, -1])("guards nonfinite/negative input %s", (xp) => {
    expect(levelFromXp(xp)).toMatchObject({ xp: 0, level: 1, progress: 0 });
  });
  it("shows zero as a real level-one total", () => {
    render(<XpSummary xp={0} />);
    expect(screen.getByText("0 XP")).toBeVisible();
    expect(screen.getByText("Level 1")).toBeVisible();
    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "0");
  });
  it("shows the same level on compact cards and full profiles", () => {
    render(
      <>
        <XpSummary xp={5250} />
        <XpSummary xp={5250} compact />
      </>,
    );
    expect(screen.getByText("Level 5 · 5,250 XP")).toBeVisible();
    expect(screen.getByText("2,250 XP to Level 6 · next level at 7,500 XP")).toBeVisible();
    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "10");
  });
  it("does not invent a level for unavailable XP", () => {
    render(<XpSummary xp={null} />);
    expect(screen.getByText("XP unavailable")).toBeVisible();
    expect(screen.queryByRole("progressbar")).toBeNull();
    expect(screen.queryByText("0 XP")).toBeNull();
  });
});
