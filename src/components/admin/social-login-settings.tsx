import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Copy, ExternalLink, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useSocialIdentity } from "@/lib/social/identity";
import { getAdminSocialLogin } from "@/lib/social-login.functions";
import { providerDefinitions, type ProviderAvailability } from "@/lib/social-login";

export function SocialLoginSettings() {
  const { id, revision } = useSocialIdentity();
  const load = useServerFn(getAdminSocialLogin);
  const query = useQuery({
    queryKey: ["admin", "social-login", id, revision],
    queryFn: () => load(),
    enabled: !!id,
    retry: false,
  });
  return (
    <section className="space-y-5">
      <header>
        <p className="text-xs uppercase text-muted-foreground">Settings → Authentication</p>
        <h1 className="mt-1 text-2xl font-extrabold">Social Login Providers</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          One Yaarzo identity. Your existing email login and guest access stay unchanged.
        </p>
      </header>
      {id === undefined || (!!id && query.isPending) ? (
        <p role="status">Checking administrator access…</p>
      ) : !id ? (
        <div className="premium-panel rounded-xl border p-6">
          <ShieldCheck />
          <h2 className="mt-3 font-bold">Administrator sign-in required</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            Only authorized administrators can view provider settings.
          </p>
          <Button asChild className="mt-4">
            <Link to="/account" search={{ mode: "signin" }}>
              Open my account
            </Link>
          </Button>
        </div>
      ) : query.isError || !query.data ? (
        <p role="alert">
          Administrator access could not be verified. Provider settings are unavailable.
        </p>
      ) : (
        <ProviderCards
          key={`${id}:${revision}`}
          state={query.data}
          checking={query.isFetching}
          refresh={() => void query.refetch()}
        />
      )}
    </section>
  );
}
export function ProviderCards({
  state,
  checking,
  refresh,
}: {
  state: ProviderAvailability;
  checking: boolean;
  refresh: () => void;
}) {
  const [note, setNote] = useState<string | null>(null);
  const [accountReturnUrl, setAccountReturnUrl] = useState<string | null>(null);
  useEffect(() => {
    setAccountReturnUrl(`${window.location.origin}/account`);
  }, []);
  return (
    <>
      <div className="rounded-xl border border-primary/30 bg-primary/10 p-4 text-sm leading-6">
        <p className="font-semibold">Credentials and activation are managed in Supabase Auth.</p>
        <p>
          No approved management connection is available for changing production providers from
          Yaarzo. Enter secrets only in Supabase’s provider settings, not here. No credentials are
          stored or returned by this screen.
        </p>
        <p>
          Enable or disable the provider there, then recheck below. Public account forms use the
          actual Auth availability, not a local toggle. Existing sessions are not signed out.
        </p>
        <a
          className="mt-2 inline-flex items-center gap-2 font-semibold underline"
          href="https://supabase.com/dashboard"
          target="_blank"
          rel="noreferrer"
        >
          Open Supabase provider settings <ExternalLink className="size-4" />
        </a>
      </div>
      {!state.checked && (
        <p role="alert" className="text-alert">
          Provider availability could not be verified. No provider is treated as enabled.
        </p>
      )}
      {note && (
        <p role="status" className="text-sm">
          {note}
        </p>
      )}
      <div className="grid min-w-0 gap-5 xl:grid-cols-2">
        {state.providers.map((provider) => {
          const definition = providerDefinitions[provider.id];
          return (
            <article
              key={provider.id}
              className="premium-panel min-w-0 rounded-xl border border-border bg-card p-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-lg font-bold">{definition.name}</h2>
                <span className="rounded-full border border-border px-3 py-1 text-xs">
                  {!state.checked
                    ? "Configuration Error"
                    : provider.enabled
                      ? "Enabled · flow unverified"
                      : "Disabled"}
                </span>
              </div>
              <p className="my-3 text-xs text-muted-foreground">
                Credential completeness cannot be inspected through public Auth settings. “Enabled”
                is not proof of a completed OAuth flow.
              </p>
              <div className="space-y-3">
                {definition.fields.map((field) => {
                  const secret = /Secret|Private Key/.test(field);
                  const fieldId = `${provider.id}-${field.replaceAll(" ", "-")}`;
                  return (
                    <div key={field}>
                      <Label htmlFor={fieldId}>{field}</Label>
                      <Input
                        id={fieldId}
                        type={secret ? "password" : "text"}
                        disabled
                        autoComplete="off"
                        placeholder="Managed in Supabase — not read by Yaarzo"
                        className="mt-1"
                      />
                    </div>
                  );
                })}
              </div>
              <Label className="mt-4 block" htmlFor={`${provider.id}-callback`}>
                Authorized OAuth callback / redirect URI
              </Label>
              <div className="mt-1 flex min-w-0 gap-2">
                <Input
                  id={`${provider.id}-callback`}
                  readOnly
                  value={state.callbackUrl ?? "Unavailable — recheck Auth settings"}
                  className="min-w-0 font-mono text-xs"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  disabled={!state.callbackUrl}
                  aria-label={`Copy ${definition.name} callback URL`}
                  onClick={() => {
                    if (state.callbackUrl)
                      void navigator.clipboard
                        .writeText(state.callbackUrl)
                        .then(() => setNote(`${definition.name} callback copied.`))
                        .catch(() =>
                          setNote(
                            "Copy is unavailable. Select and copy the callback field manually.",
                          ),
                        );
                  }}
                >
                  <Copy />
                </Button>
              </div>
              <p className="my-4 text-sm leading-6 text-muted-foreground">{definition.guidance}</p>
              <Label className="flex items-center gap-2 text-sm">
                <input type="checkbox" role="switch" checked={provider.enabled} disabled />
                Enable {definition.name} Login (managed externally)
              </Label>
              <div className="mt-4 flex flex-wrap gap-2">
                <Button
                  type="button"
                  disabled
                  title="Requires separately approved secure provider management"
                >
                  Save Configuration
                </Button>
                <Button type="button" variant="outline" disabled={checking} onClick={refresh}>
                  Test Configuration / Recheck
                </Button>
              </div>
              <p className="mt-2 text-xs text-muted-foreground">
                Recheck reads real enabled flags only; it does not test credentials or change
                configuration. Confirm disabling in Supabase before applying the change.
              </p>
            </article>
          );
        })}
      </div>
      <div className="rounded-xl border border-border p-4 text-sm leading-6">
        <h2 className="font-semibold">Finish provider setup</h2>
        <p>
          Add each Yaarzo site's /account URL to Supabase Authentication → URL Configuration →
          Redirect URLs. OAuth returns to that public page, verifies the session and opens Chatrooms.
          Test new and returning accounts in a standalone browser tab. Cancellation or denied access
          does not create an app session.
        </p>
        <p className="break-all">
          Current site return URL: {accountReturnUrl ?? "Loading current site address…"}
        </p>
      </div>
    </>
  );
}
