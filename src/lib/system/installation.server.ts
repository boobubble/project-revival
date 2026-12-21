import { installationPackage } from "./installation-package";
import { getRequest } from "@tanstack/react-start/server";
import {
  applicationTables,
  applicationFunctions,
  installationBaselineAvailable,
} from "./schema-manifest";
import { encryptionReady } from "./crypto.server";
import { deploymentMode } from "./deployment";
import {
  stepCanAdvance,
  wizardStep,
  type InstallationReport,
  type InstallationStatus,
} from "./installation";
import { loadConfiguration, testSavedConnection, commit } from "./configuration.server";
import type { Check } from "./contracts";
export async function publicInstallationStatus(): Promise<InstallationStatus> {
  const mode = deploymentMode(process.env["YAARZO_INSTALLATION_MODE"]);
  // Existing production is already deployed. Never send its visitors through bootstrap.
  if (mode === "production") return { mode, installed: true, configured: true, available: true };
  const configured =
    !!process.env["SUPABASE_URL"] &&
    !!process.env["SUPABASE_PUBLISHABLE_KEY"] &&
    !!process.env["SUPABASE_SERVICE_ROLE_KEY"];
  if (!configured) return { mode, installed: false, configured: false, available: false };
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data, error } = await supabaseAdmin
      .from("system_runtime_settings")
      .select("value")
      .eq("key", "installer")
      .maybeSingle();
    const value = data?.value as Record<string, unknown> | undefined;
    return { mode, installed: !error && value?.["locked"] === true, configured, available: !error };
  } catch {
    return { mode, installed: false, configured, available: false };
  }
}
export async function inspectInstallation(): Promise<InstallationReport> {
  const mode = deploymentMode(process.env["YAARZO_INSTALLATION_MODE"]);
  const state = await loadConfiguration();
  const connection = await testSavedConnection();
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const schemaResult = await supabaseAdmin.rpc("system_schema_readiness");
  const schema = schemaResult.data as {
    tables?: { name: string; rls: boolean; indexes: number }[];
    functions?: string[];
  } | null;
  const missing = [
    ...applicationTables.filter(
      (name) => !schema?.tables?.some((t) => t.name === name && t.rls && t.indexes > 0),
    ),
    ...applicationFunctions.filter((name) => !schema?.functions?.includes(name)),
  ];
  const saved = state.settings.find((v) => v.key === "installer");
  const url = new URL(getRequest().url);
  // Never trust arbitrary forwarding headers as proof of HTTPS.
  const secure = url.protocol === "https:";
  const enabledIntegrations = state.integrations.filter(
    (i) => i.identifier !== "supabase" && i.enabled,
  );
  const checks: Check[] = [
    {
      name: "Server requirements",
      status:
        typeof crypto.subtle === "object" && typeof fetch === "function" ? "success" : "failure",
      detail:
        "Checks Web Crypto, secure randomness, HTTPS requests and application runtime capabilities. Native Node services must be hosted separately.",
    },
    {
      name: "Secure connection",
      status: secure ? "success" : "warning",
      detail: secure
        ? "This setup request uses HTTPS."
        : "Use the HTTPS address provided by your hosting service before completing setup. Local preview is not proof of production HTTPS.",
    },
    {
      name: "Hosting connection",
      status: state.bootstrap.serviceRole ? "success" : "failure",
      detail: state.bootstrap.serviceRole
        ? "Private hosting connection is available."
        : "Add the private connection key in your hosting service, then reload setup.",
    },
    ...connection.checks.filter(
      (c) => c.name === "Authentication & publishable key" || c.name === "Service-role credential",
    ),
    {
      name: "Application schema",
      status: !schemaResult.error && !missing.length ? "success" : "failure",
      detail: missing.length
        ? `${missing.length} required objects are missing or inaccessible. Existing data will not be reset.`
        : `All ${applicationTables.length} application tables and ${applicationFunctions.length} callable functions were found. This inventory does not certify column definitions, function bodies, grants or storage policies.`,
    },
    {
      name: "Installation package",
      status: mode === "production" ? "success" : "failure",
      detail:
        mode === "production"
          ? "Existing LIVE deployment: no database installation will run."
          : "The schema draft and migration engine are available, but unresolved definitions and fresh security verification block execution. Review the customer database installer.",
    },
    {
      name: "Secret protection",
      status: encryptionReady(process.env["APP_CONFIG_ENCRYPTION_KEY"]) ? "success" : "failure",
      detail: encryptionReady(process.env["APP_CONFIG_ENCRYPTION_KEY"])
        ? "A valid private hosting encryption key is available. Hosting must retain it across restarts."
        : "Add the private encryption key in your hosting service. It cannot be saved safely on this managed app's temporary filesystem.",
    },
    {
      name: "Administrator permissions",
      status: "success",
      detail:
        "Your signed-in account passed the protected configuration administrator check. No guest bootstrap is allowed.",
    },
    {
      name: "Application address",
      status: state.settings.some(
        (s) =>
          s.key === "application" &&
          typeof s.value["domain"] === "string" &&
          s.value["domain"].startsWith("https://"),
      )
        ? "success"
        : "failure",
      detail:
        "Save your HTTPS application address in application settings. This does not attach a domain to your host.",
    },
    {
      name: "Required integrations",
      status: !enabledIntegrations.length
        ? "success"
        : enabledIntegrations.every(
              (i) => i.connection_status === "connected" && i.last_tested_at !== null,
            )
          ? "warning"
          : "failure",
      detail: !enabledIntegrations.length
        ? "No external integrations are enabled. Disabled features remain disabled."
        : "External chat and multiplayer authentication require a real signed-in session on their separate services. Saved health status alone is not final verification.",
    },
  ];
  return {
    checks,
    step: wizardStep(state),
    version: saved?.version ?? 0,
    locked: saved?.value["locked"] === true,
    mode,
    schema: {
      tables: applicationTables.length,
      functions: applicationFunctions.length,
      missing,
      baselineAvailable: installationBaselineAvailable,
    },
  };
}
export async function advanceInstallation(
  actor: string,
  input: { step: number; expectedVersion: number; action: "advance" | "lock" },
) {
  const report = await inspectInstallation();
  if (report.locked)
    throw new Error("Installation is locked. Use secure reconfiguration in system settings.");
  if (input.expectedVersion !== report.version || input.step !== report.step)
    throw new Error("Setup changed in another session. Reload and retry.");
  if (!stepCanAdvance(input.step, report.checks))
    throw new Error("A required check needs attention. Nothing was changed.");
  if (input.action === "lock" && input.step !== 7)
    throw new Error("Complete all installation steps first.");
  if (input.action === "advance" && input.step === 7)
    throw new Error("Use final verification to complete setup.");
  await commit(
    actor,
    input.action === "lock" ? "install_lock" : "install_step",
    "installer",
    {
      step: input.action === "lock" ? 7 : input.step + 1,
      wizardVersion: 2,
      mode: report.mode === "production" ? "existing" : "new",
      locked: input.action === "lock",
    },
    report.version,
  );
  return {
    message:
      input.action === "lock"
        ? "Installation verified and locked."
        : "Checks passed. Your progress is saved.",
  };
}
