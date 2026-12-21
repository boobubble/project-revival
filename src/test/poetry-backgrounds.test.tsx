import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import {
  POETRY_BACKGROUNDS,
  POETRY_CATEGORIES,
  backgroundsByCategory,
  findPoetryBackground,
  overlayOpacity,
  resolvePoetryBackground,
  type PoetryBackgroundCategory,
} from "@/lib/social/poetry-backgrounds";
import { actionSchema } from "@/lib/social/contracts";
import { PoetryBackgroundGallery } from "@/components/social/poetry-background-gallery";

/** Counts fixed by the feature spec: Love 4, Life 3, Friendship 3, Motivation 3,
 * Sadness 3, Nature 3, Social 2, Spiritual 3, General 1 — 25 in total. */
const EXPECTED_COUNTS: Record<PoetryBackgroundCategory, number> = {
  Love: 4,
  Life: 3,
  Friendship: 3,
  Motivation: 3,
  Sadness: 3,
  Nature: 3,
  Social: 2,
  Spiritual: 3,
  General: 1,
};

describe("poetry background catalog", () => {
  it("ships exactly 25 backgrounds", () => {
    expect(POETRY_BACKGROUNDS).toHaveLength(25);
  });

  it("keeps the required category counts", () => {
    for (const category of POETRY_CATEGORIES) {
      expect(backgroundsByCategory(category)).toHaveLength(EXPECTED_COUNTS[category]);
    }
    expect(EXPECTED_COUNTS).toHaveProperty("General", 1);
  });

  it("covers every category declared by the spec", () => {
    expect([...POETRY_CATEGORIES].sort()).toEqual(
      [
        "Love",
        "Life",
        "Friendship",
        "Motivation",
        "Sadness",
        "Nature",
        "Social",
        "Spiritual",
        "General",
      ].sort(),
    );
  });

  it("gives every background a unique id and a code-drawn scene", () => {
    const ids = POETRY_BACKGROUNDS.map((b) => b.id);
    expect(new Set(ids).size).toBe(25);
    for (const b of POETRY_BACKGROUNDS) {
      expect(b.image).toMatch(/^url\("data:image\/svg\+xml,/);
      expect(b.color).toMatch(/^#[0-9a-f]{6}$/);
      expect(b.name.length).toBeGreaterThan(3);
    }
  });

  it("never embeds text, logos or watermarks in a scene", () => {
    for (const b of POETRY_BACKGROUNDS) {
      expect(b.image).not.toContain("<text");
      expect(b.image.toLowerCase()).not.toContain("watermark");
    }
  });

  it("uses a heavier readability wash on brighter backgrounds", () => {
    const bright = overlayOpacity("bright");
    const mid = overlayOpacity("mid");
    const dark = overlayOpacity("dark");
    expect(bright).toBeGreaterThan(mid);
    expect(mid).toBeGreaterThan(dark);
    expect(bright).toBeLessThanOrEqual(0.75);
    expect(dark).toBeGreaterThanOrEqual(0.3);
  });

  it("resolves only known ids and ignores missing ones", () => {
    expect(findPoetryBackground("love-rose-bokeh")?.category).toBe("Love");
    expect(findPoetryBackground("not-a-background")).toBeNull();
    expect(findPoetryBackground(null)).toBeNull();
    expect(findPoetryBackground(undefined)).toBeNull();
  });

  it("leaves existing poems without a background on the standard card", () => {
    expect(resolvePoetryBackground({ backgroundId: null })).toBeNull();
    expect(resolvePoetryBackground({})).toBeNull();
    expect(resolvePoetryBackground(null)).toBeNull();
    expect(resolvePoetryBackground({ backgroundId: "spiritual-lotus-gold" })?.category).toBe(
      "Spiritual",
    );
  });

  it("accepts a known background id in the action contract", () => {
    const attempt = actionSchema.safeParse({
      action: "create",
      kind: "poem",
      title: "Night",
      body: "The lamp keeps a small promise.",
      requestId: "2f2a1c9e-6b7d-4a10-9a3f-5d2c8e4b7a11",
      backgroundId: "love-rose-bokeh",
    });
    expect(attempt.success).toBe(true);
  });
});

describe("poetry background gallery", () => {
  it("shows all 25 thumbnails under All and filters by category", () => {
    const onChange = vi.fn();
    render(<PoetryBackgroundGallery value={null} onChange={onChange} />);

    const grid = screen.getByRole("list");
    expect(within(grid).getAllByRole("button")).toHaveLength(25);

    fireEvent.click(screen.getByRole("button", { name: "Sadness" }));
    expect(within(grid).getAllByRole("button")).toHaveLength(3);
    expect(within(grid).getAllByRole("button", { name: /Rainy window/ })).toHaveLength(1);

    fireEvent.click(screen.getByRole("button", { name: "All" }));
    expect(within(grid).getAllByRole("button")).toHaveLength(25);
  });

  it("reports the picked background id and the no-background choice", () => {
    const onChange = vi.fn();
    render(<PoetryBackgroundGallery value={null} onChange={onChange} />);

    fireEvent.click(screen.getByRole("button", { name: /Moonlit lake and starry sky — Life/ }));
    expect(onChange).toHaveBeenLastCalledWith("life-moonlit-lake");

    fireEvent.click(screen.getByRole("button", { name: /No background/ }));
    expect(onChange).toHaveBeenLastCalledWith(null);
  });

  it("marks the selected background and leaves the others unselected", () => {
    render(<PoetryBackgroundGallery value="spiritual-lotus-gold" onChange={() => {}} />);
    expect(
      screen.getByRole("button", { name: /Elegant lotus with golden light — Spiritual/ }),
    ).toHaveAttribute("aria-pressed", "true");
    expect(
      screen.getByRole("button", { name: /Moonlit lake and starry sky — Life/ }),
    ).toHaveAttribute("aria-pressed", "false");
  });
});
