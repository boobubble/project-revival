import "./lib/error-capture";
import { resolveDeployment } from "./lib/system/deployment";

import { consumeLastCapturedError } from "./lib/error-capture";
import { renderErrorPage } from "./lib/error-page";

type ServerEntry = {
  fetch: (request: Request, env: unknown, ctx: unknown) => Promise<Response> | Response;
};

let serverEntryPromise: Promise<ServerEntry> | undefined;

async function getServerEntry(): Promise<ServerEntry> {
  if (!serverEntryPromise) {
    serverEntryPromise = import("@tanstack/react-start/server-entry").then(
      (m) => (m.default ?? m) as ServerEntry,
    );
  }
  return serverEntryPromise;
}

// h3 swallows in-handler throws into a normal 500 Response with body
// {"unhandled":true,"message":"HTTPError"} — try/catch alone never fires for those.
async function normalizeCatastrophicSsrResponse(response: Response): Promise<Response> {
  if (response.status < 500) return response;
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) return response;

  const body = await response.clone().text();
  if (!isH3SwallowedErrorBody(body)) return response;

  console.error(consumeLastCapturedError() ?? new Error(`h3 swallowed SSR error: ${body}`));
  return new Response(renderErrorPage(), {
    status: 500,
    headers: { "content-type": "text/html; charset=utf-8" },
  });
}

function isH3SwallowedErrorBody(body: string): boolean {
  try {
    const payload = JSON.parse(body) as { unhandled?: unknown; message?: unknown };
    return payload.unhandled === true && payload.message === "HTTPError";
  } catch {
    return false;
  }
}

// Hosting compresses every response at the edge. Never compress a body (gzip, brotli,
// CompressionStream) or set content-encoding here or in a server route: the body gets encoded
// twice and renders garbled.
export default {
  async fetch(request: Request, env: unknown, ctx: unknown) {
    try {
      const buildMode = import.meta.env["VITE_YAARZO_INSTALLATION_MODE"] as string | undefined;
      const mode = process.env["YAARZO_INSTALLATION_MODE"] ?? buildMode;
      if (mode === "independent" && buildMode !== "independent")
        throw new Error("Independent hosting requires an independent application build.");
      const deployment = resolveDeployment({
        mode,
        url:
          process.env["YAARZO_CUSTOMER_SUPABASE_URL"] ??
          import.meta.env["VITE_YAARZO_CUSTOMER_SUPABASE_URL"],
        publishableKey:
          process.env["YAARZO_CUSTOMER_PUBLISHABLE_KEY"] ??
          import.meta.env["VITE_YAARZO_CUSTOMER_PUBLISHABLE_KEY"],
        serviceKey:
          mode === "independent"
            ? process.env["YAARZO_CUSTOMER_SERVICE_ROLE_KEY"]
            : (process.env["YAARZO_SUPABASE_SERVICE_ROLE_KEY"] ??
              process.env["SUPABASE_SERVICE_ROLE_KEY"]),
      });
      if (
        deployment.mode === "independent" &&
        deployment.url !== import.meta.env["VITE_YAARZO_CUSTOMER_SUPABASE_URL"]
      )
        throw new Error("Customer hosting and application build connections must match.");
      process.env["YAARZO_INSTALLATION_MODE"] = deployment.mode;
      process.env["SUPABASE_URL"] = deployment.url;
      process.env["SUPABASE_PUBLISHABLE_KEY"] = deployment.publishableKey;
      process.env["SUPABASE_SERVICE_ROLE_KEY"] = deployment.serviceKey;
      const handler = await getServerEntry();
      const response = await handler.fetch(request, env, ctx);
      return await normalizeCatastrophicSsrResponse(response);
    } catch (error) {
      console.error(error);
      return new Response(renderErrorPage(), {
        status: 500,
        headers: { "content-type": "text/html; charset=utf-8" },
      });
    }
  },
};
