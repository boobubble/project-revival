import { useServerFn } from "@tanstack/react-start";
import { signInUsername } from "@/lib/auth/identity.functions";
import { signInWithIdentifier } from "@/lib/auth/account-actions";
import { createFileRoute } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { consentRedirect } from "@/lib/mcp/consent";
export const Route = createFileRoute("/.lovable/oauth/consent")({
  ssr: false,
  validateSearch: (s: Record<string, unknown>): { authorization_id?: string } =>
    typeof s["authorization_id"] === "string" ? { authorization_id: s["authorization_id"] } : {},
  head: () => ({
    meta: [
      { title: "Connect ChatGPT — Yaarzo" },
      {
        name: "description",
        content: "Authorize an assistant to use your Yaarzo SEO Department permissions.",
      },
      { name: "robots", content: "noindex,nofollow" },
      { property: "og:title", content: "Yaarzo connection authorization" },
      { property: "og:description", content: "Review an assistant connection request." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Consent,
});
function Consent() {
  const usernameLogin = useServerFn(signInUsername);
  const { authorization_id } = Route.useSearch();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const query = useQuery({
    queryKey: ["oauth-consent", authorization_id],
    retry: false,
    queryFn: async () => {
      if (!authorization_id || authorization_id.length > 512)
        throw new Error("Missing or invalid authorization request.");
      const { data: session } = await supabase.auth.getSession();
      if (!session.session) return { signedIn: false as const, details: null };
      const { data, error } = await supabase.auth.oauth.getAuthorizationDetails(authorization_id);
      if (error || !data)
        throw new Error(
          "Authorization is unavailable or expired. Start the connection again in ChatGPT.",
        );
      if ("redirect_url" in data) {
        window.location.assign(consentRedirect(data.redirect_url));
        return { signedIn: true as const, details: null };
      }
      return { signedIn: true as const, details: data };
    },
  });
  async function login(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const error = await signInWithIdentifier(email, password, usernameLogin);
      if (error) throw new Error("Email or password is incorrect, or sign-in is unavailable.");
      setPassword("");
      await query.refetch();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Sign-in failed.");
    } finally {
      setBusy(false);
    }
  }
  async function decide(approve: boolean) {
    if (!authorization_id || !query.data?.details || busy) return;
    setBusy(true);
    setError("");
    try {
      const { data, error } = approve
        ? await supabase.auth.oauth.approveAuthorization(authorization_id)
        : await supabase.auth.oauth.denyAuthorization(authorization_id);
      if (error || !data) throw new Error("The decision could not be saved. Please try again.");
      window.location.assign(consentRedirect(data.redirect_url, query.data.details.redirect_uri));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Authorization failed.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="mx-auto my-12 max-w-lg space-y-5 rounded-xl border bg-card p-6">
      <h1 className="font-display text-2xl font-bold">Connect an assistant to Yaarzo</h1>
      <p className="text-sm text-muted-foreground">
        Only platform administrators can use SEO tools. This connection may read private Site Plans
        and save research or drafts with your permissions. It cannot automatically approve or
        publish content.
      </p>
      {query.isPending && <p role="status">Checking authorization request…</p>}
      {query.isError && <p role="alert">{query.error.message}</p>}
      {error && <p role="alert">{error}</p>}
      {query.data && !query.data.signedIn && (
        <form onSubmit={login} className="space-y-4">
          <p>
            Sign in with your existing administrator account. This authorization request stays on
            this page.
          </p>
          <Label htmlFor="consent-email">Email or Username</Label>
          <Input
            id="consent-email"
            type="text"
            maxLength={254}
            autoComplete="username"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
          <Label htmlFor="consent-password">Password</Label>
          <Input
            id="consent-password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
          <Button disabled={busy} type="submit">
            Sign in to authorize
          </Button>
        </form>
      )}
      {query.data?.details && (
        <section className="space-y-4">
          <h2 className="text-xl font-bold">Authorize {query.data.details.client.name}</h2>
          <p className="text-sm">
            Review this client before granting access. Deny if you did not start this request.
          </p>
          <div className="flex gap-3">
            <Button disabled={busy} onClick={() => decide(true)}>
              Approve connection
            </Button>
            <Button variant="outline" disabled={busy} onClick={() => decide(false)}>
              Deny connection
            </Button>
          </div>
        </section>
      )}
    </main>
  );
}
