import { describe, expect, it, vi, afterEach } from "vitest";
import {
  deploymentMode,
  resolveDeployment,
  connectionAllowed,
  shouldOpenInstaller,
} from "@/lib/system/deployment";
import { advanceInstallationSchema, stepCanAdvance, wizardStep } from "@/lib/system/installation";
import { applicationTables, installationBaselineAvailable } from "@/lib/system/schema-manifest";
import { PROTECTED_PROJECT, type ConfigurationState, type Check } from "@/lib/system/contracts";
const customer = "https://aaaaaaaaaaaaaaaaaaaa.supabase.co";
const live = `https://${PROTECTED_PROJECT}.supabase.co`;
afterEach(() => vi.unstubAllEnvs());
describe("independent installations and LIVE protection", () => {
  it("keeps default production bound to LIVE, ignoring customer URL input", () =>
    expect(resolveDeployment({ url: customer }).url).toBe(live));
  it("requires explicit independent mode", () => expect(() => deploymentMode("new")).toThrow());
  it("never falls back to LIVE when customer configuration is missing", () => {
    const value = resolveDeployment({ mode: "independent" });
    expect(value.configured).toBe(false);
    expect(value.url).toBe("");
    expect(value.publishableKey).toBe("");
  });
  it("refuses independent mode pointing to LIVE", () =>
    expect(() => resolveDeployment({ mode: "independent", url: live })).toThrow("LIVE"));
  it("uses the independent customer's own connection", () => {
    const value = resolveDeployment({
      mode: "independent",
      url: customer,
      publishableKey: "customer-public-key",
    });
    expect(value.url).toBe(customer);
    expect(value.configured).toBe(true);
  });
  it("does not allow production replacement", () =>
    expect(connectionAllowed("production", live, customer)).toBe(false));
  it("does not let a customer installation change the LIVE connection", () =>
    expect(connectionAllowed("independent", customer, live)).toBe(false));
  it("does not let an independent installation silently switch projects", () =>
    expect(
      connectionAllowed("independent", customer, "https://bbbbbbbbbbbbbbbbbbbb.supabase.co"),
    ).toBe(false));
  it("allows only the already-bound independent project", () =>
    expect(connectionAllowed("independent", customer, customer)).toBe(true));
  it("routes uninstalled independent public pages to setup", () =>
    expect(shouldOpenInstaller("independent", false, "/chatrooms")).toBe(true));
  it.each(["/install", "/account", "/auth", "/api/public/runtime", "/_serverFn/abc"])(
    "does not redirect essential setup path %s",
    (path) => expect(shouldOpenInstaller("independent", false, path)).toBe(false),
  );
  it("never redirects LIVE visitors into first-run setup", () =>
    expect(shouldOpenInstaller("production", false, "/")).toBe(false));
  it("does not redirect installed customers into setup", () =>
    expect(shouldOpenInstaller("independent", true, "/")).toBe(false));
});
describe("validated installation progress", () => {
  it("does not certify the missing installation baseline", () =>
    expect(installationBaselineAvailable).toBe(false));
  it("covers all 54 live application tables, not just configuration tables", () => {
    expect(applicationTables.length).toBe(54);
    for (const name of [
      "social_notifications",
      "chat_attachments",
      "yaarzo_game_commands",
      "system_config_admins",
      "user_roles",
    ])
      expect(applicationTables).toContain(name);
  });
  it("restarts validation for unvalidated legacy labels", () =>
    expect(
      wizardStep({
        settings: [{ key: "installer", value: { step: 8 }, version: 1 }],
      }),
    ).toBe(1));
  it("resumes saved wizard version two", () =>
    expect(
      wizardStep({
        settings: [{ key: "installer", value: { step: 4, wizardVersion: 2 }, version: 5 }],
      }),
    ).toBe(4));
  it("cannot advance missing database installation package", () => {
    const checks: Check[] = [
      { name: "Application schema", status: "success", detail: "" },
      { name: "Installation package", status: "failure", detail: "" },
    ];
    expect(stepCanAdvance(3, checks)).toBe(false);
  });
  it("cannot mark partial checks as final verification", () =>
    expect(stepCanAdvance(7, [{ name: "Secret protection", status: "success", detail: "" }])).toBe(
      false,
    ));
  it("does not mistake warnings for successful checks", () =>
    expect(stepCanAdvance(4, [{ name: "Secret protection", status: "warning", detail: "" }])).toBe(
      false,
    ));
  it("allows progress only after that step's required checks pass", () =>
    expect(
      stepCanAdvance(2, [
        { name: "Authentication & publishable key", status: "success", detail: "" },
        { name: "Service-role credential", status: "success", detail: "" },
      ]),
    ).toBe(true));
  it("rejects out-of-range steps and missing version", () => {
    expect(
      advanceInstallationSchema.safeParse({ step: 8, action: "lock", expectedVersion: 0 }).success,
    ).toBe(false);
    expect(advanceInstallationSchema.safeParse({ step: 1, action: "advance" }).success).toBe(false);
  });
});
