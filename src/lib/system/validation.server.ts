import {
  credentialSchema,
  DEFAULT_SUPABASE_URL,
  projectReference,
  requiredTables,
  type Check,
  type ConnectionReport,
  type Credentials,
  type EndpointSettings,
} from "./contracts";
export type Fetcher = typeof fetch;
async function request(url: string, key: string, path: string, fetcher: Fetcher, method = "GET") {
  return fetcher(new URL(path, url), {
    method,
    headers: { apikey: key, ...(!key.startsWith("sb_") ? { Authorization: `Bearer ${key}` } : {}) },
    redirect: "error",
    signal: AbortSignal.timeout(8000),
    cache: "no-store",
  });
}
export async function validateSupabase(
  input: Credentials,
  fetcher: Fetcher = fetch,
): Promise<ConnectionReport> {
  const value = credentialSchema.parse(input);
  const checks: Check[] = [];
  const missingTables: string[] = [];
  const projectId = projectReference(value.url) ?? "";
  const add = (name: string, status: Check["status"], detail: string) =>
    checks.push({ name, status, detail });
  let populated: boolean | null = null;
  let schemaVerified = false;
  try {
    const r = await request(value.url, value.publishableKey, "/auth/v1/settings", fetcher);
    add(
      "Authentication & publishable key",
      r.ok ? "success" : "failure",
      r.ok
        ? "Auth settings accepted the publishable key."
        : "Auth rejected the publishable key or is unavailable.",
    );
  } catch {
    add(
      "Authentication & publishable key",
      "failure",
      "Connection failed or timed out; saved credentials remain unchanged.",
    );
  }
  const serviceKey = value.serviceKey;
  if (!serviceKey)
    add(
      "Service-role credential",
      "failure",
      "Provide a replacement credential or configure the existing server credential.",
    );
  else {
    try {
      const r = await request(
        value.url,
        serviceKey,
        "/auth/v1/admin/users?page=1&per_page=1",
        fetcher,
      );
      add(
        "Service-role credential",
        r.ok ? "success" : "failure",
        r.ok
          ? "Privileged Auth endpoint accepted the server credential; no user data was retained."
          : "Privileged Auth check failed.",
      );
      await r.body?.cancel();
    } catch {
      add(
        "Service-role credential",
        "failure",
        "Privileged credential validation failed or timed out.",
      );
    }
    let tableSuccess = 0;
    // Sequential checks avoid outbound concurrency limits; rows are never read.
    for (const table of requiredTables) {
      try {
        const r = await fetcher(new URL(`/rest/v1/${table}?select=*&limit=0`, value.url), {
          method: "HEAD",
          headers: {
            apikey: serviceKey,
            Prefer: "count=exact",
            ...(!serviceKey.startsWith("sb_") ? { Authorization: `Bearer ${serviceKey}` } : {}),
          },
          redirect: "error",
          signal: AbortSignal.timeout(8000),
        });
        if (r.ok) {
          tableSuccess++;
          if (table === "profiles") {
            const count = r.headers.get("content-range")?.split("/")[1];
            populated = count && /^\d+$/.test(count) ? Number(count) > 0 : null;
          }
        } else missingTables.push(table);
      } catch {
        missingTables.push(table);
      }
    }
    add(
      "REST & required tables",
      missingTables.length ? "failure" : "success",
      missingTables.length
        ? `Missing or inaccessible: ${missingTables.join(", ")}.`
        : `All ${tableSuccess} required tables are reachable via the database API.`,
    );
    try {
      const r = await fetcher(new URL("/rest/v1/rpc/system_schema_readiness", value.url), {
        method: "POST",
        headers: {
          apikey: serviceKey,
          "Content-Type": "application/json",
          ...(!serviceKey.startsWith("sb_") ? { Authorization: `Bearer ${serviceKey}` } : {}),
        },
        body: "{}",
        redirect: "error",
        signal: AbortSignal.timeout(8000),
      });
      if (r.ok) {
        const data = (await r.json()) as {
          tables?: { name: string; rls: boolean; indexes: number; policies: number }[];
          functions?: string[];
          triggers?: string[];
        };
        const tables = data.tables ?? [];
        const failures = requiredTables.filter(
          (name) =>
            !tables.some(
              (t) =>
                t.name === name &&
                t.rls &&
                t.indexes > 0 &&
                (name === "system_secret_store" || t.policies > 0),
            ),
        );
        const functions = [
          "current_user_has_role",
          "system_commit_configuration",
          "system_public_runtime",
        ];
        const fnMissing = functions.filter((n) => !data.functions?.includes(n));
        const triggerReady = [
          "system_integrations_touch",
          "system_runtime_settings_touch",
          "system_secret_store_touch",
        ].every((n) => data.triggers?.includes(n));
        schemaVerified = !failures.length && !fnMissing.length && triggerReady;
        add(
          "RLS, indexes, functions & triggers",
          schemaVerified ? "success" : "failure",
          schemaVerified
            ? "Required RLS, policies, indexes and configuration contracts were found."
            : `Schema gaps: ${[...failures, ...fnMissing, ...(!triggerReady ? ["configuration update triggers"] : [])].join(", ")}.`,
        );
      } else
        add(
          "RLS, indexes, functions & triggers",
          "warning",
          "Schema inspector is not installed. Apply the versioned setup migrations using the project's authorized migration tools, then test again.",
        );
    } catch {
      add(
        "RLS, indexes, functions & triggers",
        "failure",
        "Schema inspection failed or timed out.",
      );
    }
  }
  return {
    projectId,
    checks,
    ready: checks.every((c) => c.status === "success") && schemaVerified,
    populated,
    missingTables,
    testedAt: new Date().toISOString(),
    schemaVerified,
  };
}
export function approvedEndpoint(value: string, allowed: string[], protocols = ["https:"]) {
  const u = new URL(value);
  if (
    !protocols.includes(u.protocol) ||
    u.username ||
    u.password ||
    u.port ||
    !allowed.includes(u.hostname.toLowerCase())
  )
    throw new Error(
      "Endpoint host is not approved. Add the trusted host to YAARZO_INTEGRATION_ALLOWED_HOSTS in hosting settings.",
    );
  return u;
}
export function allowedHosts() {
  const configured = (process.env["YAARZO_INTEGRATION_ALLOWED_HOSTS"] ?? "")
    .split(",")
    .map((v) => v.trim().toLowerCase())
    .filter((v) => /^[a-z0-9.-]+$/.test(v));
  const multiplayer = import.meta.env["VITE_YAARZO_MULTIPLAYER_URL"] as string | undefined;
  return [
    ...(import.meta.env["VITE_YAARZO_INSTALLATION_MODE"] === "independent"
      ? []
      : ["ws.yaarzo.com"]),
    ...(import.meta.env["VITE_YAARZO_CHAT_GATEWAY_URL"]
      ? [new URL(import.meta.env["VITE_YAARZO_CHAT_GATEWAY_URL"] as string).hostname]
      : []),
    new URL(DEFAULT_SUPABASE_URL).hostname,
    ...configured,
    ...(multiplayer ? [new URL(multiplayer).hostname] : []),
  ];
}
export async function validateEndpoint(
  value: EndpointSettings,
  fetcher: Fetcher = fetch,
): Promise<Check[]> {
  const url = approvedEndpoint(
    value.url,
    allowedHosts(),
    value.identifier === "websocket" ? ["wss:"] : ["https:"],
  );
  if (!value.healthUrl)
    return [
      {
        name: "Gateway health",
        status: "failure",
        detail: "A trusted HTTPS health endpoint is required before enabling this integration.",
      },
    ];
  const health = approvedEndpoint(value.healthUrl, allowedHosts());
  if (health.hostname !== url.hostname)
    throw new Error("The health endpoint must use the integration's trusted host.");
  try {
    const r = await fetcher(health, {
      redirect: "error",
      signal: AbortSignal.timeout(value.timeoutMs),
      cache: "no-store",
    });
    await r.body?.cancel();
    return [
      {
        name: "Gateway health",
        status: r.ok ? "success" : "failure",
        detail: r.ok
          ? "HTTPS health endpoint responded successfully. Socket authentication is not verified by this check."
          : "The health endpoint returned an error.",
      },
      {
        name: "Socket authentication",
        status: "warning",
        detail:
          "Verify a signed-in socket session with the external gateway before enabling chat delivery.",
      },
    ];
  } catch {
    return [
      {
        name: "Gateway health",
        status: "failure",
        detail: "Health request failed or timed out; no endpoint was changed.",
      },
    ];
  }
}
