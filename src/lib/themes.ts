import { z } from "zod";
export const themeSchema = z.enum(["light", "dark"]);
export type Theme = z.infer<typeof themeSchema>;
export type ThemeArea = "public" | "application";
export const themeDefaultsSchema = z
  .object({ public: themeSchema, application: themeSchema })
  .strict();
export type ThemeDefaults = z.infer<typeof themeDefaultsSchema>;
export const darkDefaults: ThemeDefaults = { public: "dark", application: "dark" };
export const themeConfigKeys = {
  public: "yaarzo_public_theme_light",
  application: "yaarzo_application_theme_light",
} as const;
export function validTheme(value: unknown): Theme | null {
  const result = themeSchema.safeParse(value);
  return result.success ? result.data : null;
}
export function resolveTheme(personal: unknown, admin: unknown): Theme {
  return validTheme(personal) ?? validTheme(admin) ?? "dark";
}
export function themeArea(path: string): ThemeArea {
  return path === "/" || path === "/account" || path === "/reset-password"
    ? "public"
    : "application";
}
export function defaultsFromRows(rows: { key: string; value: boolean }[]): ThemeDefaults {
  return {
    public: rows.some((r) => r.key === themeConfigKeys.public && r.value) ? "light" : "dark",
    application: rows.some((r) => r.key === themeConfigKeys.application && r.value)
      ? "light"
      : "dark",
  };
}
export function mergePreferences(
  existing: unknown,
  patch: Record<string, unknown>,
): Record<string, unknown> {
  const base = existing && typeof existing === "object" && !Array.isArray(existing) ? existing : {};
  return { ...base, ...patch };
}
