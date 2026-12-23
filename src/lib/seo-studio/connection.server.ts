import { z } from "zod";
import { requireSeoAdmin, type SeoClient } from "@/lib/seo/seo.server";
export async function studioConnection(client: SeoClient) {
  await requireSeoAdmin(client);
  const issuer = `${import.meta.env["VITE_SUPABASE_URL"]}/auth/v1`;
  let oauthReady = false;
  try {
    const response = await fetch(`${issuer}/.well-known/oauth-authorization-server`);
    if (response.ok) {
      const discovery = z.object({ issuer: z.string().url() }).safeParse(await response.json());
      oauthReady = discovery.success && discovery.data.issuer === issuer;
    }
  } catch {
    /* Fail closed; configuration is not a connection. */
  }
  return {
    configured: !!process.env["LOVABLE_API_KEY"],
    oauthReady,
    authenticated: false,
    operational: false,
    status: "Not Connected" as const,
    endpoint: "/mcp",
    model: "openai/gpt-6.1-sol",
    detail: oauthReady
      ? "OAuth discovery is ready. Connect this app in ChatGPT and call connection_status to verify the authenticated session."
      : "OAuth discovery is disabled or unavailable. Republish with the existing Supabase connection, then connect /mcp in ChatGPT. No ChatGPT session has been verified here.",
    apiDetail:
      "OpenAI Responses web search is the in-app research fallback, not a ChatGPT subscription or a verified ChatGPT connection. Runs require owner-enabled execution and an administrator action.",
  };
}
