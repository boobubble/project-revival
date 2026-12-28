// @vitest-environment node
// Real auth middleware, server handlers, configuration helpers and provider discovery;
// only framework transport and external Supabase/HTTP boundaries are isolated.
import { afterEach, beforeEach, expect, it, vi } from "vitest";
type Context = { supabase: unknown; userId: string };
type Middleware = (input: {
  next: (input: { context: Context }) => Promise<unknown>;
}) => Promise<unknown>;
const m = vi.hoisted(() => ({
  request: new Request("http://localhost/test"),
  claims: vi.fn(),
  callerRpc: vi.fn(),
  adminRpc: vi.fn(),
  table: vi.fn(),
  fetch: vi.fn(),
  header: vi.fn(),
}));
vi.mock("@tanstack/react-start", () => ({
  createMiddleware: () => ({ server: (handler: Middleware) => handler }),
  createServerFn: () => {
    let middleware: Middleware[] = [];
    let validate = (v: unknown): unknown => v;
    const builder = {
      middleware: (items: Middleware[]) => {
        middleware = items;
        return builder;
      },
      inputValidator: (fn: (v: unknown) => unknown) => {
        validate = fn;
        return builder;
      },
      handler:
        (handler: (input: { context: Context; data: unknown }) => Promise<unknown>) =>
        async (input: { data: unknown }) => {
          const auth = middleware[0];
          if (!auth || middleware.length !== 1)
            throw new Error("Expected actual authentication middleware");
          return auth({
            next: async ({ context }) => handler({ context, data: validate(input.data) }),
          });
        },
    };
    return builder;
  },
}));
vi.mock("@tanstack/react-start/server", () => ({
  getRequest: () => m.request,
  setResponseHeader: m.header,
}));
vi.mock("@supabase/supabase-js", () => ({
  createClient: (_url: string, key: string) =>
    key === "isolated-service-key"
      ? { from: m.table, rpc: m.adminRpc }
      : { auth: { getClaims: m.claims }, rpc: m.callerRpc },
}));
import { getArticleProviders, saveArticleProviderModels } from "@/lib/seo-studio/article.functions";
type Settings = { models: string[]; defaultModel: string; version: number };
type Status = {
  provider: string;
  configuredModels: string[];
  models: string[];
  defaultModel: string;
  version: number;
  status: string;
};
const save = saveArticleProviderModels as unknown as (input: {
  data: unknown;
}) => Promise<{ saved: boolean }>;
const load = getArticleProviders as unknown as (input: {
  data: { test: boolean };
}) => Promise<Status[]>;
const ACTOR = "11111111-1111-4111-8111-111111111111";
let rows: Map<string, Settings>;
beforeEach(() => {
  vi.clearAllMocks();
  rows = new Map();
  m.request = new Request("http://localhost/test", {
    headers: { authorization: "Bearer isolated.mock.token" },
  });
  m.claims.mockResolvedValue({ data: { claims: { sub: ACTOR } }, error: null });
  m.callerRpc.mockResolvedValue({ data: true, error: null });
  vi.stubEnv("SUPABASE_URL", "https://isolated.invalid");
  vi.stubEnv("SUPABASE_PUBLISHABLE_KEY", "isolated-publishable-key");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "isolated-service-key");
  vi.stubEnv("OPENAI_API_KEY", "isolated-openai-key");
  vi.stubEnv("ANTHROPIC_API_KEY", "isolated-anthropic-key");
  vi.stubEnv("YAARZO_OPENAI_MODELS", "");
  vi.stubEnv("YAARZO_ANTHROPIC_MODELS", "");
  vi.stubGlobal("fetch", m.fetch);
  m.table.mockImplementation((table: string) => {
    if (table !== "system_integrations") throw new Error("Unexpected privileged table access");
    let identifier = "";
    const query = {
      select: () => query,
      eq: (field: string, value: string) => {
        expect(field).toBe("identifier");
        identifier = value;
        return query;
      },
      maybeSingle: async () => {
        const row = rows.get(identifier);
        return {
          data: row
            ? {
                public_configuration: { models: row.models, defaultModel: row.defaultModel },
                version: row.version,
              }
            : null,
          error: null,
        };
      },
    };
    return query;
  });
  m.adminRpc.mockImplementation(
    async (
      name: string,
      input: {
        _actor: string;
        _action: string;
        _identifier: string;
        _expected: number;
        _secret: unknown;
        _public: { models: string[]; defaultModel: string };
      },
    ) => {
      expect(name).toBe("system_commit_configuration");
      expect(input._actor).toBe(ACTOR);
      expect(input._action).toBe("save_integration");
      expect(input._secret).toBeNull();
      const version = rows.get(input._identifier)?.version ?? 0;
      if (version !== input._expected)
        return { data: null, error: { message: "Configuration changed" } };
      rows.set(input._identifier, { ...input._public, version: version + 1 });
      return { data: { saved: true }, error: null };
    },
  );
  m.fetch.mockImplementation(
    async (url: string) =>
      new Response(
        JSON.stringify({
          data: [
            { id: url.includes("anthropic") ? "approved-anthropic" : "approved-openai" },
            { id: "not-administrator-approved" },
          ],
        }),
      ),
  );
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});
it.each(["openai", "anthropic"] as const)(
  "authenticates %s settings save, fresh reload and safe model discovery",
  async (provider) => {
    const settings = {
      provider,
      models: [`approved-${provider}`, "approved-but-unavailable"],
      defaultModel: `approved-${provider}`,
      expectedVersion: 0,
      confirm: true,
    };
    expect(await save({ data: settings })).toEqual({ saved: true });
    const reloaded = (await load({ data: { test: false } })).find((s) => s.provider === provider);
    expect(reloaded).toMatchObject({
      configuredModels: settings.models,
      defaultModel: settings.defaultModel,
      version: 1,
      status: "Not Tested",
    });
    expect(m.fetch).not.toHaveBeenCalled();
    const tested = (await load({ data: { test: true } })).find((s) => s.provider === provider);
    expect(tested).toMatchObject({
      models: [`approved-${provider}`],
      defaultModel: settings.defaultModel,
      version: 1,
      status: "Connected",
    });
    expect(m.fetch).toHaveBeenCalledExactlyOnceWith(
      `https://api.${provider}.com/v1/models?limit=1000`,
      expect.objectContaining({ method: "GET" }),
    );
    expect(m.header).toHaveBeenCalledWith("Cache-Control", "private, no-store");
    expect(m.callerRpc).toHaveBeenCalledWith("system_is_config_admin");
    expect(m.claims).toHaveBeenCalled();
    await expect(save({ data: settings })).rejects.toThrow("Configuration changed");
    expect(rows.get(`seo_article_${provider}`)?.version).toBe(1);
    expect(rows.has(`seo_article_${provider === "openai" ? "anthropic" : "openai"}`)).toBe(false);
  },
);
it("denies signed-out save and reload before any privileged access", async () => {
  m.request = new Request("http://localhost/test");
  await expect(save({ data: {} })).rejects.toThrow("Unauthorized");
  await expect(load({ data: { test: false } })).rejects.toThrow("Unauthorized");
  expect(m.table).not.toHaveBeenCalled();
  expect(m.adminRpc).not.toHaveBeenCalled();
  expect(m.fetch).not.toHaveBeenCalled();
});
it("denies invalid claims before configuration access", async () => {
  m.claims.mockResolvedValue({ data: null, error: { message: "Invalid claims" } });
  await expect(load({ data: { test: false } })).rejects.toThrow("Invalid token");
  expect(m.callerRpc).not.toHaveBeenCalled();
  expect(m.table).not.toHaveBeenCalled();
});
it("denies authenticated non-configuration-admin save and reload", async () => {
  m.callerRpc.mockResolvedValue({ data: false, error: null });
  await expect(
    save({
      data: {
        provider: "openai",
        models: ["approved-openai"],
        defaultModel: "approved-openai",
        expectedVersion: 0,
        confirm: true,
      },
    }),
  ).rejects.toThrow("super-administrator");
  await expect(load({ data: { test: false } })).rejects.toThrow();
  expect(m.table).not.toHaveBeenCalled();
  expect(m.adminRpc).not.toHaveBeenCalled();
  expect(m.fetch).not.toHaveBeenCalled();
});
it("validates replacement consent before saving authenticated settings", async () => {
  await expect(
    save({
      data: {
        provider: "anthropic",
        models: ["approved-anthropic"],
        defaultModel: "approved-anthropic",
        expectedVersion: 0,
        confirm: false,
      },
    }),
  ).rejects.toThrow();
  expect(m.adminRpc).not.toHaveBeenCalled();
});
