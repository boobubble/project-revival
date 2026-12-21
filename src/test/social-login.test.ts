import { describe, expect, it } from "vitest";
import { parseProviderAvailability, providerCanStart } from "@/lib/social-login";
const origin = "https://example.supabase.co";
describe("real OAuth availability", () => {
  it("allows only explicitly enabled providers", () => {
    const state = parseProviderAvailability(
      { external: { google: true, facebook: false } },
      origin,
    );
    expect(providerCanStart(state, "google")).toBe(true);
    expect(providerCanStart(state, "facebook")).toBe(false);
    expect(providerCanStart(state, "apple")).toBe(false);
  });
  it("fails closed for malformed availability", () => {
    const state = parseProviderAvailability({ external: { google: "true" } }, origin);
    expect(state.checked).toBe(false);
    expect(providerCanStart(state, "google")).toBe(false);
  });
  it("does not expose credential-bearing response fields", () => {
    const state = parseProviderAvailability(
      { external: { discord: true }, client_secret: "test-only-value", token: "test-token" },
      origin,
    );
    expect(JSON.stringify(state)).not.toContain("test-only-value");
    expect(JSON.stringify(state)).not.toContain("test-token");
    expect(state.callbackUrl).toBe("https://example.supabase.co/auth/v1/callback");
  });
  it("does not start even if an unverified DTO has a true flag", () => {
    expect(
      providerCanStart(
        { checked: false, callbackUrl: null, providers: [{ id: "apple", enabled: true }] },
        "apple",
      ),
    ).toBe(false);
  });
});
