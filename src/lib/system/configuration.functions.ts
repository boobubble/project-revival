import { createServerFn } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  credentialSchema,
  endpointSchema,
  secretSchema,
  applicationSchema,
  installerSchema,
} from "./contracts";
import {
  requireConfigurationAdmin,
  loadConfiguration,
  testCredentials,
  saveConnection,
  saveEndpoint,
  encryptSecret,
  commit,
  install,
  validateEndpoint,
  testSavedConnection,
  auditFailure,
} from "./configuration.server";
const privateResponse = () => setResponseHeader("Cache-Control", "private, no-store");
export const getSystemConfiguration = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    privateResponse();
    await requireConfigurationAdmin(context.supabase);
    return loadConfiguration();
  });
export const testSystemConnection = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(credentialSchema)
  .handler(async ({ context, data }) => {
    privateResponse();
    await requireConfigurationAdmin(context.supabase);
    const report = await testCredentials(data);
    await commit(
      context.userId,
      "test",
      "supabase_candidate",
      {},
      0,
      report.ready ? "connected" : "warning",
    );
    return report;
  });
export const saveSystemConnection = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(credentialSchema)
  .handler(async ({ context, data }) => {
    privateResponse();
    await requireConfigurationAdmin(context.supabase);
    return saveConnection(context.userId, data);
  });
export const testSystemEndpoint = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(endpointSchema)
  .handler(async ({ context, data }) => {
    privateResponse();
    await requireConfigurationAdmin(context.supabase);
    const checks = await validateEndpoint(data);
    await commit(
      context.userId,
      "test",
      `${data.identifier}_candidate`,
      {},
      0,
      checks.some((c) => c.status === "failure") ? "error" : "warning",
    );
    return checks;
  });
export const saveSystemEndpoint = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(endpointSchema)
  .handler(async ({ context, data }) => {
    privateResponse();
    await requireConfigurationAdmin(context.supabase);
    return saveEndpoint(context.userId, data);
  });
export const replaceSystemSecret = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(secretSchema)
  .handler(async ({ context, data }) => {
    privateResponse();
    await requireConfigurationAdmin(context.supabase);
    try {
      const secret = await encryptSecret(data.name, data.value);
      await commit(context.userId, "save_secret", data.name, {}, 0, "pending", secret);
      return { message: "Secret encrypted and saved. No plaintext value will be returned." };
    } catch {
      await auditFailure(context.userId, "save_secret", data.name, [data.name]);
      throw new Error("Secret was not saved. Check the hosting encryption key and retry.");
    }
  });
export const saveSystemRuntime = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(applicationSchema)
  .handler(async ({ context, data }) => {
    privateResponse();
    await requireConfigurationAdmin(context.supabase);
    await commit(
      context.userId,
      "save_runtime",
      "application",
      { name: data.name, domain: data.domain },
      data.expectedVersion,
    );
    return {
      message:
        "Public runtime settings saved. Hosting domains, environment variables and build-time values were not changed.",
    };
  });
export const updateSystemInstaller = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(installerSchema)
  .handler(async ({ context, data }) => {
    privateResponse();
    await requireConfigurationAdmin(context.supabase);
    return install(context.userId, data);
  });
export const getSystemHealth = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    privateResponse();
    await requireConfigurationAdmin(context.supabase);
    const state = await loadConfiguration();
    const connection = await testSavedConnection();
    return {
      connection,
      encryptionReady: state.encryptionReady,
      bootstrap: state.bootstrap,
      integrations: state.integrations,
    };
  });
export const disconnectSystemConnection = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ confirm: z.literal("DISCONNECT") }))
  .handler(async ({ context }) => {
    privateResponse();
    await requireConfigurationAdmin(context.supabase);
    await auditFailure(context.userId, "disconnect_blocked", "supabase", ["enabled"]);
    return {
      message:
        "Disconnect blocked: this is the protected live Yaarzo project. No credentials, sessions or data were changed.",
    };
  });
