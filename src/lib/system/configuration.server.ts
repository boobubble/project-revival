import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/integrations/supabase/types";
import {
  DEFAULT_SUPABASE_URL,
  PROTECTED_PROJECT,
  emptyRuntime,
  runtimeSchema,
  projectReference,
  mayLockInstallation,
  type ConfigurationState,
  type Credentials,
  type EndpointSettings,
  type PublicValue,
} from "./contracts";
import { deploymentMode, connectionAllowed } from "./deployment";
import { encryptSecret, decryptSecret, encryptionReady, maskSecret } from "./crypto.server";
import { validateSupabase, validateEndpoint } from "./validation.server";
export async function requireConfigurationAdmin(client: SupabaseClient<Database>) {
  const { data, error } = await client.rpc("system_is_config_admin");
  if (error || data !== true)
    throw new Error("Configuration super-administrator access is required.");
}
async function admin() {
  return (await import("@/integrations/supabase/client.server")).supabaseAdmin;
}
function ensure(error: unknown) {
  if (error)
    throw new Error(
      "Configuration storage is unavailable. Reload and retry; no change was confirmed.",
    );
}
export async function loadConfiguration(): Promise<ConfigurationState> {
  const db = await admin();
  const [integrations, settings, secrets, audit] = await Promise.all([
    db
      .from("system_integrations")
      .select("identifier,enabled,public_configuration,connection_status,last_tested_at,version")
      .order("identifier"),
    db.from("system_runtime_settings").select("key,value,version"),
    db.from("system_secret_store").select("name,updated_at,key_version"),
    db
      .from("system_configuration_audit")
      .select("id,action,integration_identifier,changed_names,success,created_at,administrator_id")
      .order("created_at", { ascending: false })
      .limit(50),
  ]);
  for (const r of [integrations, settings, secrets, audit]) ensure(r.error);
  const inventory = [
    ["SUPABASE_URL", "server"],
    ["SUPABASE_PUBLISHABLE_KEY", "server/public"],
    ["SUPABASE_SERVICE_ROLE_KEY", "server secret"],
    ["YAARZO_SUPABASE_SERVICE_ROLE_KEY", "legacy server fallback"],
    ["SUPABASE_PROJECT_ID", "hosting metadata"],
    ["VITE_SUPABASE_PROJECT_ID", "build metadata"],
    ["VITE_SUPABASE_URL", "build/public"],
    ["VITE_SUPABASE_PUBLISHABLE_KEY", "build/public"],
    ["LOVABLE_CRON_SECRET", "hosting secret"],
    ["LOVABLE_CRON_SECRET_PREVIOUS", "not consumed by current code"],
    ["CHAT_GATEWAY_TICKET_SECRET", "server secret"],
    ["VITE_CHAT_GATEWAY_CHAT_ENABLED", "build flag / runtime override"],
    ["VITE_YAARZO_MULTIPLAYER_URL", "build / runtime override"],
    ["CHAT_ALLOWED_ORIGINS", "external chat service"],
    ["HOST", "external chat service"],
    ["PORT", "external chat service"],
    ["YAARZO_ALLOWED_ORIGINS", "external multiplayer deployment"],
    ["APP_CONFIG_ENCRYPTION_KEY", "hosting bootstrap secret"],
    ["YAARZO_INTEGRATION_ALLOWED_HOSTS", "hosting trusted-host allowlist"],
  ];
  return {
    integrations: (integrations.data ?? []).map((r) => ({
      ...r,
      public_configuration: r.public_configuration as Record<string, PublicValue>,
    })),
    settings: (settings.data ?? []).map((r) => ({
      ...r,
      value: r.value as Record<string, PublicValue>,
    })),
    secrets: (secrets.data ?? []).map((r) => ({ ...r, mask: maskSecret() })),
    audit: audit.data ?? [],
    encryptionReady: encryptionReady(process.env["APP_CONFIG_ENCRYPTION_KEY"]),
    protectedProject: PROTECTED_PROJECT,
    bootstrap: {
      serviceRole: !!process.env["SUPABASE_SERVICE_ROLE_KEY"],
      cron: !!process.env["LOVABLE_CRON_SECRET"],
      gatewaySecret: !!process.env["CHAT_GATEWAY_TICKET_SECRET"],
      publicUrl: process.env["SUPABASE_URL"] ?? DEFAULT_SUPABASE_URL,
      publishableKey: process.env["SUPABASE_PUBLISHABLE_KEY"] ?? "",
    },
    inventory: inventory.map(([name, scope]) => ({
      name: name ?? "",
      scope: scope ?? "",
      configured: !!process.env[name ?? ""],
    })),
  };
}
export async function readApplicationSecret(name: string): Promise<string | undefined> {
  const { data, error } = await (
    await admin()
  )
    .from("system_secret_store")
    .select("name,ciphertext,iv")
    .eq("name", name)
    .maybeSingle();
  ensure(error);
  return data ? decryptSecret(data) : undefined;
}
async function effectiveCredentials(input: Credentials): Promise<Credentials> {
  if (input.serviceKey) return input;
  const current = projectReference(process.env["SUPABASE_URL"] ?? DEFAULT_SUPABASE_URL);
  if (projectReference(input.url) !== current) return input;
  const saved = await readApplicationSecret("YAARZO_CONNECTION_SERVICE_KEY");
  return { ...input, serviceKey: saved ?? process.env["SUPABASE_SERVICE_ROLE_KEY"] ?? "" };
}
export async function commit(
  actor: string,
  action: string,
  identifier: string,
  values: Record<string, unknown>,
  expected = 0,
  status = "pending",
  secret: { name: string; ciphertext: string; iv: string } | null = null,
) {
  const { data, error } = await (
    await admin()
  ).rpc("system_commit_configuration", {
    _actor: actor,
    _action: action,
    _identifier: identifier,
    _public: values as Json,
    _expected: expected,
    _status: status,
    _secret: secret as Json,
  });
  if (error)
    throw new Error(
      error.message.includes("Configuration changed")
        ? "Configuration changed in another session. Reload before saving."
        : error.message.includes("Installer locked")
          ? "Installer is locked. Use secure reconfiguration first."
          : "Configuration could not be saved; no update was confirmed.",
    );
  return data;
}
export async function auditFailure(
  actor: string,
  action: string,
  identifier: string,
  names: string[],
) {
  const { error } = await (await admin()).from("system_configuration_audit").insert({
    administrator_id: actor,
    action,
    integration_identifier: identifier,
    changed_names: names,
    success: false,
  });
  ensure(error);
}
export async function testCredentials(input: Credentials) {
  return validateSupabase(await effectiveCredentials(input));
}
export async function saveConnection(actor: string, input: Credentials) {
  const effective = await effectiveCredentials(input);
  const report = await validateSupabase(effective);
  if (!report.ready && !input.pending) {
    await auditFailure(actor, "save_integration", "supabase", ["url", "publishableKey"]);
    throw new Error(
      "Connection checks did not pass. Fix the checks or explicitly save a pending setup.",
    );
  }
  if (
    !connectionAllowed(
      deploymentMode(process.env["YAARZO_INSTALLATION_MODE"]),
      process.env["SUPABASE_URL"] ?? DEFAULT_SUPABASE_URL,
      input.url,
    )
  )
    throw new Error(
      "This live Yaarzo installation is locked to its original project. A different project needs an independent deployment; the existing connection was not changed.",
    );
  const secret = input.serviceKey
    ? await encryptSecret("YAARZO_CONNECTION_SERVICE_KEY", input.serviceKey)
    : null;
  await commit(
    actor,
    "save_integration",
    "supabase",
    {
      url: input.url,
      publishableKey: input.publishableKey,
      projectId: report.projectId,
      mode: input.mode,
      enabled: report.ready,
    },
    input.expectedVersion,
    report.ready ? "connected" : "pending",
    secret,
  );
  return {
    report,
    message:
      "Configuration saved. The live project's hosting credentials and authentication client were not replaced.",
  };
}
export async function testSavedConnection() {
  const url = process.env["SUPABASE_URL"] ?? DEFAULT_SUPABASE_URL;
  const key = process.env["SUPABASE_PUBLISHABLE_KEY"] ?? "";
  return testCredentials({
    url,
    publishableKey: key,
    serviceKey: "",
    mode: "existing",
    pending: false,
    expectedVersion: 0,
  });
}
export async function saveEndpoint(actor: string, input: EndpointSettings) {
  const checks = await validateEndpoint(input);
  if (input.enabled && !checks.some((c) => c.name === "Gateway health" && c.status === "success")) {
    await auditFailure(actor, "save_integration", input.identifier, ["url", "enabled"]);
    throw new Error("Health validation failed. The active endpoint was not changed.");
  }
  if (input.chatEnabled)
    throw new Error(
      "Chat gateway delivery remains disabled until the external authenticated chat protocol is verified. Supabase chat is unchanged.",
    );
  await commit(
    actor,
    "save_integration",
    input.identifier,
    {
      url: input.url,
      enabled: input.enabled,
      chatEnabled: false,
      guests: input.guests,
      allowedOrigins: input.allowedOrigins,
      timeoutMs: input.timeoutMs,
      reconnect: input.reconnect,
      healthUrl: input.healthUrl,
    },
    input.expectedVersion,
    input.enabled ? "connected" : "disabled",
  );
  return {
    checks,
    message:
      "Runtime endpoint saved. Allowed origins and guest policy must also be configured on the external service.",
  };
}
export async function install(
  actor: string,
  input: {
    step: number;
    action: "advance" | "lock" | "unlock";
    mode: "existing" | "new";
    expectedVersion: number;
  },
) {
  const state = await loadConfiguration();
  const existing = state.settings.find((v) => v.key === "installer");
  const currentStep = Number(existing?.value["step"] ?? 1);
  if (input.action === "advance" && input.step > currentStep + 1)
    throw new Error("Complete the previous installation step first.");
  if (input.action === "lock") {
    const { inspectInstallation } = await import("./installation.server");
    const { stepCanAdvance } = await import("./installation");
    const verification = await inspectInstallation();
    if (!stepCanAdvance(7, verification.checks))
      throw new Error(
        "Final installation checks need attention. Use the guided installation wizard.",
      );
    const report = await testSavedConnection();
    const app = state.settings.find((v) => v.key === "application");
    if (
      !mayLockInstallation({
        ready: report.ready,
        encryption: state.encryptionReady,
        domain: !!app?.value["domain"],
        step: input.step,
      })
    )
      throw new Error(
        "Complete database, encryption and domain checks before locking the installation.",
      );
  }
  await commit(
    actor,
    input.action === "lock"
      ? "install_lock"
      : input.action === "unlock"
        ? "install_unlock"
        : "install_step",
    "installer",
    { step: input.step, locked: input.action === "lock", mode: input.mode },
    input.expectedVersion,
  );
  return {
    message:
      input.action === "lock"
        ? "Installation completed and locked."
        : "Installation progress saved. Existing production data is unchanged.",
  };
}
export async function publicRuntime() {
  try {
    const { data, error } = await (await admin()).rpc("system_public_runtime");
    if (error) return emptyRuntime;
    const parsed = runtimeSchema.safeParse(data);
    return parsed.success ? parsed.data : emptyRuntime;
  } catch {
    return emptyRuntime;
  }
}
export { encryptSecret, validateEndpoint };
