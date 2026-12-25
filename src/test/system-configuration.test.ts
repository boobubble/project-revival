import { webcrypto } from "node:crypto";
import { describe, expect, it, vi, afterEach, beforeAll } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import {
  credentialSchema,
  projectReference,
  PROTECTED_PROJECT,
  requiredTables,
  protectsProduction,
  secretSchema,
  runtimeSchema,
  mayLockInstallation,
  endpointSchema,
} from "@/lib/system/contracts";
import {
  encryptSecret,
  decryptSecret,
  maskSecret,
  encryptionReady,
} from "@/lib/system/crypto.server";
import {
  validateSupabase,
  validateEndpoint,
  approvedEndpoint,
} from "@/lib/system/validation.server";
const mock = vi.hoisted(() => ({ rpc: vi.fn(), from: vi.fn() }));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: mock }));
import {
  requireConfigurationAdmin,
  commit,
  publicRuntime,
} from "@/lib/system/configuration.server";
const input = credentialSchema.parse({
  url: `https://${PROTECTED_PROJECT}.supabase.co`,
  publishableKey: "sb_publishable_test-public-value",
  serviceKey: "sb_secret_test-private-value",
});
const master = "a1".repeat(32);
beforeAll(() => vi.stubGlobal("crypto", webcrypto));
afterEach(() => vi.restoreAllMocks());
describe("project protection & credentials", () => {
  it("detects the real Yaarzo project reference", () =>
    expect(projectReference(input.url)).toBe(PROTECTED_PROJECT));
  it.each([
    "http://localhost",
    "https://127.0.0.1",
    "https://evil.test",
    "https://user:secret@eryvhdthinvdhsbmvwyj.supabase.co",
    "https://eryvhdthinvdhsbmvwyj.supabase.co.evil.test",
  ])("rejects unsafe project URL %s", (v) => expect(projectReference(v)).toBeNull());
  it("protects live data from disconnect or replacement", () => {
    expect(protectsProduction(input.url, "disconnect")).toBe(false);
    expect(protectsProduction(input.url, "connect")).toBe(true);
    expect(protectsProduction("https://aaaaaaaaaaaaaaaaaaaa.supabase.co", "connect")).toBe(false);
  });
  it("does not allow private bootstrap keys in application secret form", () =>
    expect(
      secretSchema.safeParse({ name: "APP_CONFIG_ENCRYPTION_KEY", value: master }).success,
    ).toBe(false));
});
describe("authenticated encryption and exposure", () => {
  it("round-trips AES-GCM without storing plaintext", async () => {
    const r = await encryptSecret("CHAT_GATEWAY_TICKET_SECRET", "private-value-for-test", master);
    expect(r.ciphertext).not.toContain("private-value-for-test");
    expect(await decryptSecret(r, master)).toBe("private-value-for-test");
  });
  it("uses a unique IV for every replacement", async () => {
    const a = await encryptSecret("CRON_SECRET", "same-private-value", master),
      b = await encryptSecret("CRON_SECRET", "same-private-value", master);
    expect(a.iv).not.toBe(b.iv);
    expect(a.ciphertext).not.toBe(b.ciphertext);
  });
  it("rejects tampered ciphertext and renamed secret records", async () => {
    const r = await encryptSecret("CRON_SECRET", "private-test-value", master);
    await expect(decryptSecret({ ...r, name: "OTHER_SECRET" }, master)).rejects.toThrow();
    await expect(decryptSecret({ ...r, ciphertext: "AAAA" }, master)).rejects.toThrow();
  });
  it("requires the external 256-bit bootstrap key", async () => {
    expect(encryptionReady(undefined)).toBe(false);
    expect(encryptionReady("weak")).toBe(false);
    await expect(encryptSecret("CRON_SECRET", "test", "")).rejects.toThrow("hosting");
  });
  it("accepts lossless canonical Base64 of the existing key without rotation", async () => {
    const encoded = btoa(
      String.fromCharCode(...Uint8Array.from(master.match(/.{2}/g) ?? [], (x) => parseInt(x, 16))),
    );
    expect(encryptionReady(encoded)).toBe(true);
    const record = await encryptSecret("CRON_SECRET", "existing-key-roundtrip", encoded);
    expect(await decryptSecret(record, master)).toBe("existing-key-roundtrip");
    const hexRecord = await encryptSecret("CRON_SECRET", "same-key-reverse", master);
    expect(await decryptSecret(hexRecord, encoded)).toBe("same-key-reverse");
  });
  it("rejects passwords, whitespace, noncanonical Base64 and wrong key lengths", () => {
    for (const value of [
      " " + master,
      master + " ",
      btoa("short"),
      "A".repeat(42) + "B=",
      "not-a-key",
    ])
      expect(encryptionReady(value)).toBe(false);
    expect(encryptionReady("A".repeat(43) + "=")).toBe(true);
  });
  it("masks secrets without revealing length or fragments", () =>
    expect(maskSecret()).toBe("•••••••• (saved)"));
  it("strips unapproved fields from public runtime", () => {
    const r = runtimeSchema.parse({
      websocket: null,
      multiplayer: null,
      application: { name: "Yaarzo", domain: null, serviceKey: "private" },
      secret: "private",
    });
    expect(JSON.stringify(r)).not.toContain("private");
  });
});
function healthyFetch(): typeof fetch {
  return vi.fn(async (resource: RequestInfo | URL, init?: RequestInit) => {
    const url = String(resource);
    if (init?.method === "HEAD")
      return new Response(null, { status: 200, headers: { "content-range": "*/3" } });
    if (url.endsWith("system_schema_readiness"))
      return Response.json({
        tables: requiredTables.map((name) => ({ name, rls: true, indexes: 1, policies: 1 })),
        functions: [
          "current_user_has_role",
          "system_commit_configuration",
          "system_public_runtime",
        ],
        triggers: [
          "system_integrations_touch",
          "system_runtime_settings_touch",
          "system_secret_store_touch",
        ],
      });
    return Response.json({});
  }) as typeof fetch;
}
describe("real validation contracts", () => {
  it("requires Auth, service credentials, REST schema and permissions, not just URL status", async () => {
    const r = await validateSupabase(input, healthyFetch());
    expect(r.ready).toBe(true);
    expect(r.populated).toBe(true);
    expect(r.schemaVerified).toBe(true);
    expect(r.checks.length).toBe(4);
  });
  it("does not treat a public key as a privileged credential", async () => {
    const f = healthyFetch();
    const custom: typeof fetch = (resource, init) =>
      String(resource).includes("admin/users")
        ? Promise.resolve(new Response(null, { status: 401 }))
        : f(resource, init);
    const r = await validateSupabase(input, custom);
    expect(r.ready).toBe(false);
    expect(r.checks.find((c) => c.name === "Service-role credential")?.status).toBe("failure");
  });
  it("marks missing tables and migration readiness accurately", async () => {
    const f = healthyFetch();
    const custom: typeof fetch = (resource, init) =>
      String(resource).includes("/chat_messages?")
        ? Promise.resolve(new Response(null, { status: 404 }))
        : f(resource, init);
    const r = await validateSupabase(input, custom);
    expect(r.ready).toBe(false);
    expect(r.missingTables).toContain("chat_messages");
  });
  it("recovers from timeout without accepting invalid setup", async () => {
    const r = await validateSupabase(
      { ...input, serviceKey: "" },
      vi.fn().mockRejectedValue(new Error("timeout")),
    );
    expect(r.ready).toBe(false);
    expect(r.checks[0]?.status).toBe("failure");
  });
  it("blocks SSRF and untrusted endpoint hosts", () => {
    expect(() => approvedEndpoint("https://127.0.0.1", ["ws.yaarzo.com"])).toThrow();
    expect(() => approvedEndpoint("https://ws.yaarzo.com@evil.test", ["ws.yaarzo.com"])).toThrow();
  });
  it("reports socket authentication as unverified even if health succeeds", async () => {
    const data = endpointSchema.parse({
      identifier: "websocket",
      url: "wss://ws.yaarzo.com/secure-test",
      healthUrl: "https://ws.yaarzo.com/health",
      enabled: true,
    });
    const r = await validateEndpoint(data, healthyFetch());
    expect(r[0]?.status).toBe("success");
    expect(r[1]?.status).toBe("warning");
  });
  it("does not enable multiplayer without its health endpoint", async () => {
    vi.stubEnv("YAARZO_INTEGRATION_ALLOWED_HOSTS", "games.example.com");
    const data = endpointSchema.parse({
      identifier: "multiplayer",
      url: "https://games.example.com",
      enabled: true,
    });
    const r = await validateEndpoint(data, healthyFetch());
    expect(r[0]?.status).toBe("failure");
    vi.unstubAllEnvs();
  });
});
describe("server authorization, audit and installer", () => {
  it("checks the signed-in user's configuration-admin RPC and fails closed", async () => {
    const client = {
      rpc: vi.fn().mockResolvedValue({ data: false, error: null }),
    } as unknown as SupabaseClient<Database>;
    await expect(requireConfigurationAdmin(client)).rejects.toThrow("super-administrator");
    expect(client.rpc).toHaveBeenCalledWith("system_is_config_admin");
  });
  it("records actor and changed field names using transactional RPC, no plaintext", async () => {
    mock.rpc.mockResolvedValue({ data: { ok: true }, error: null });
    await commit(
      "11111111-1111-4111-8111-111111111111",
      "save_secret",
      "CRON_SECRET",
      {},
      0,
      "pending",
      { name: "CRON_SECRET", ciphertext: "encrypted", iv: "nonce" },
    );
    expect(mock.rpc.mock.calls.at(-1)?.[0]).toBe("system_commit_configuration");
    expect(mock.rpc.mock.calls.at(-1)?.[1]["_secret"]).not.toHaveProperty("plaintext");
  });
  it("returns only safe defaults when runtime storage fails", async () => {
    mock.rpc.mockResolvedValue({ data: null, error: { message: "unavailable" } });
    expect(await publicRuntime()).toEqual({
      websocket: null,
      multiplayer: null,
      application: null,
    });
  });
  it("does not lock incomplete installations", () => {
    expect(mayLockInstallation({ ready: true, encryption: false, domain: true, step: 10 })).toBe(
      false,
    );
    expect(mayLockInstallation({ ready: false, encryption: true, domain: true, step: 10 })).toBe(
      false,
    );
    expect(mayLockInstallation({ ready: true, encryption: true, domain: true, step: 10 })).toBe(
      true,
    );
  });
});
