import { describe, expect, it } from "vitest";
import {
  defaultsFromRows,
  mergePreferences,
  resolveTheme,
  themeArea,
  themeDefaultsSchema,
} from "@/lib/themes";
describe("theme priority and isolation", () => {
  it("keeps explicit preferences when an admin changes defaults", () => {
    expect(resolveTheme("dark", "light")).toBe("dark");
    expect(resolveTheme("light", "dark")).toBe("light");
  });
  it("uses the admin default when no personal preference exists", () =>
    expect(resolveTheme(null, "light")).toBe("light"));
  it("falls back to dark for missing or invalid configuration", () =>
    expect(resolveTheme("invalid", null)).toBe("dark"));
  it("keeps public and application defaults independent", () =>
    expect(defaultsFromRows([{ key: "yaarzo_public_theme_light", value: true }])).toEqual({
      public: "light",
      application: "dark",
    }));
  it("keeps account/landing public and Chatrooms/social application scoped", () => {
    expect(themeArea("/")).toBe("public");
    expect(themeArea("/account")).toBe("public");
    expect(themeArea("/chatroom")).toBe("application");
    expect(themeArea("/social/feed")).toBe("application");
  });
  it("preserves unrelated settings and saved theme when notification preferences change", () => {
    expect(
      mergePreferences({ yaarzo_theme_application: "light", messages: false }, { messages: true }),
    ).toEqual({ yaarzo_theme_application: "light", messages: true });
    expect(mergePreferences({ messages: false }, { yaarzo_theme_application: "dark" })).toEqual({
      messages: false,
      yaarzo_theme_application: "dark",
    });
  });
  it("rejects invalid admin defaults and unrelated fields", () => {
    expect(themeDefaultsSchema.safeParse({ public: "neon", application: "dark" }).success).toBe(
      false,
    );
    expect(
      themeDefaultsSchema.safeParse({ public: "light", application: "dark", other: true }).success,
    ).toBe(false);
  });
});
