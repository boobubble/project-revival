import { useState } from "react";
import { CustomerInstallationSetup } from "./customer-installation-setup";
import { Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Activity,
  ArrowRight,
  CheckCircle2,
  Circle,
  LockKeyhole,
  RefreshCw,
  ShieldCheck,
  TriangleAlert,
  WandSparkles,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useSocialIdentity } from "@/lib/social/identity";
import {
  getSystemConfiguration,
  saveSystemConnection,
  saveSystemRuntime,
  updateSystemInstaller,
} from "@/lib/system/configuration.functions";
import {
  inspectSystemInstallation,
  advanceSystemInstallation,
} from "@/lib/system/installation.functions";
import {
  installationSteps,
  stepCanAdvance,
  type InstallationStatus,
} from "@/lib/system/installation";
import type { ConfigurationState } from "@/lib/system/contracts";
export function InstallationWizard({
  state,
  status,
}: {
  state?: ConfigurationState;
  status?: InstallationStatus;
}) {
  const { id, revision } = useSocialIdentity(status?.configured !== false);
  const load = useServerFn(getSystemConfiguration);
  const inspect = useServerFn(inspectSystemInstallation);
  const queryClient = useQueryClient();
  const configuration = useQuery({
    queryKey: ["system-configuration", id, revision],
    queryFn: () => load(),
    enabled: !!id && !state && status?.configured !== false && status?.mode !== "independent",
    retry: false,
  });
  const config = state ?? configuration.data;
  const report = useQuery({
    queryKey: ["installation-report", id, revision],
    queryFn: () => inspect(),
    enabled: !!id && !!config,
    retry: false,
  });
  const navigate = useNavigate();
  const advance = useServerFn(advanceSystemInstallation);
  const unlock = useServerFn(updateSystemInstaller);
  const refresh = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["system-configuration"] }),
      queryClient.invalidateQueries({ queryKey: ["installation-report"] }),
    ]);
  };
  const progress = useMutation({
    mutationFn: advance,
    onSuccess: async (_, variables) => {
      await refresh();
      if (variables.data.action === "lock") await navigate({ to: "/admin" });
    },
  });
  const reopen = useMutation({ mutationFn: unlock, onSuccess: refresh });
  const data = report.data;
  const step = data?.step ?? 1;
  const locked = data?.locked ?? false;
  const error = progress.error ?? reopen.error ?? report.error ?? configuration.error;
  return (
    <section className="mx-auto w-full max-w-5xl space-y-6">
      <header className="premium-panel rounded-2xl border border-primary/25 p-6 sm:p-8">
        <div className="mb-5 flex items-center gap-3">
          <span className="brand-mark flex size-11 items-center justify-center rounded-xl">
            <WandSparkles className="size-6" />
          </span>
          <span className="text-xs font-semibold uppercase tracking-widest text-primary">
            Yaarzo · Guided setup
          </span>
        </div>
        <h1 className="font-display text-3xl font-bold sm:text-4xl">Let’s get Yaarzo ready.</h1>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-muted-foreground">
          One guided experience for your connection, security and application settings. Your
          progress is saved after each verified step. Existing data is never reset.
        </p>
        <p className="mt-4 flex items-center gap-2 text-xs text-primary">
          <ShieldCheck className="size-4 shrink-0" />
          {data?.mode === "independent" || status?.mode === "independent"
            ? "Independent customer installation · LIVE is never used as a fallback"
            : "Existing Yaarzo LIVE · protected connection, no database installation"}
        </p>
      </header>
      {status?.mode === "independent" && !state && <CustomerInstallationSetup status={status} />}
      <div className="grid gap-5 md:grid-cols-[250px_minmax(0,1fr)]">
        <nav aria-label="Installation progress" className="premium-panel rounded-2xl border p-4">
          <ol className="space-y-2">
            {installationSteps.map((name, i) => (
              <li
                key={name}
                aria-current={step === i + 1 ? "step" : undefined}
                className={`flex items-start gap-3 rounded-xl border p-3 text-sm ${step === i + 1 ? "border-primary/40 bg-primary/10" : "border-transparent text-muted-foreground"}`}
              >
                {i + 1 < step ? (
                  <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" />
                ) : (
                  <Circle className="mt-0.5 size-4 shrink-0" />
                )}
                <span>
                  <span className="mb-1 block text-[10px] uppercase tracking-wider">
                    Step {i + 1}
                  </span>
                  {name}
                </span>
              </li>
            ))}
          </ol>
          <p className="mt-5 border-t pt-4 text-xs leading-5 text-muted-foreground">
            Only your verified configuration administrator can change installation settings.
          </p>
        </nav>
        <div className="premium-panel min-w-0 space-y-5 rounded-2xl border p-5 sm:p-7">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs text-primary">Step {step} of 7</p>
              <h2 className="mt-2 font-display text-xl font-bold">{installationSteps[step - 1]}</h2>
            </div>
            <Activity className="size-5 shrink-0 text-primary" />
          </div>
          {status?.configured === false ? (
            <div role="alert" className="space-y-3 rounded-xl border border-amber/30 p-4">
              <h3 className="font-semibold">Hosting setup needs attention</h3>
              <p className="text-sm text-muted-foreground">
                Ask your hosting operator to add this installation’s own Supabase connection and
                private encryption key, then reload this page. No LIVE connection has been used.
              </p>
              <details className="text-xs">
                <summary className="cursor-pointer">Technical details</summary>
                <p className="mt-3">
                  Independent mode requires matching customer public build settings and private
                  hosting credentials. Managed hosting cannot persist private keys on its temporary
                  filesystem. The complete schema package and a trusted first administrator must be
                  provisioned before protected setup can run.
                </p>
              </details>
            </div>
          ) : !id && id !== undefined ? (
            <div className="space-y-4">
              <LockKeyhole className="size-8 text-primary" />
              <h3 className="font-semibold">Administrator sign-in required</h3>
              <p className="text-sm leading-6 text-muted-foreground">
                Sign in with the administrator assigned to this installation. Guests cannot connect
                projects, run setup or create an administrator.
              </p>
              <Button asChild>
                <Link to="/account" search={{ mode: "signin" }}>
                  Open my account
                </Link>
              </Button>
            </div>
          ) : id === undefined || !config || report.isPending ? (
            <p role="status" className="text-sm text-muted-foreground">
              {error ? "Installation checks could not run." : "Checking your installation access…"}
            </p>
          ) : locked ? (
            <div className="space-y-4">
              <CheckCircle2 className="size-9 text-success" />
              <h3 className="font-semibold">Installation is locked</h3>
              <p className="text-sm text-muted-foreground">
                Reconfiguration requires your verified administrator account. Unlocking does not
                reset application data or change hosting credentials.
              </p>
              <Button
                variant="outline"
                disabled={reopen.isPending}
                onClick={() =>
                  reopen.mutate({
                    data: {
                      step: 1,
                      action: "unlock",
                      mode: data?.mode === "independent" ? "new" : "existing",
                      expectedVersion: data?.version ?? 0,
                    },
                  })
                }
              >
                Secure reconfiguration
              </Button>
            </div>
          ) : (
            <>
              {step === 1 && (
                <p className="text-sm leading-6 text-muted-foreground">
                  We check the capabilities available to this application. On managed hosting,
                  private connection and encryption settings must be added through your hosting
                  service, not saved to temporary files.
                </p>
              )}
              {step === 2 && <ConnectionStep state={config} refresh={refresh} />}
              {step === 3 && (
                <div className="space-y-3">
                  <p className="text-sm text-muted-foreground">
                    We inspect every application table and callable function, including chat,
                    friendships, posts, games and administration.
                  </p>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="rounded-xl border bg-primary/5 p-4">
                      <p className="text-2xl font-bold text-primary">{data?.schema.tables}</p>
                      <p className="text-xs text-muted-foreground">Application tables</p>
                    </div>
                    <div className="rounded-xl border bg-primary/5 p-4">
                      <p className="text-2xl font-bold text-primary">{data?.schema.functions}</p>
                      <p className="text-xs text-muted-foreground">Callable functions</p>
                    </div>
                  </div>
                  <p className="rounded-xl border border-amber/30 p-4 text-sm">
                    A verified schema draft and checksummed migration engine are available.
                    Unresolved definitions, missing application RPCs and fresh security verification
                    still block database execution. No partial or invented schema will be applied.
                  </p>
                </div>
              )}
              {step === 4 && (
                <p className="text-sm leading-6 text-muted-foreground">
                  Your encryption key stays outside your application database and never appears
                  here. On managed hosting, ask your operator to add the private hosting key.
                  Persistent servers can use the supplied private key helper; existing keys must not
                  be overwritten.
                </p>
              )}
              {step === 5 && (
                <p className="text-sm leading-6 text-muted-foreground">
                  Your signed-in account must have both application administrator permissions and
                  protected configuration access. For a fresh installation, the first administrator
                  must be created by the trusted deployment operator; there is no public
                  administrator-creation endpoint.
                </p>
              )}
              {step >= 6 && <RuntimeStep state={config} refresh={refresh} />}
              <ul className="divide-y rounded-xl border">
                {data?.checks
                  .filter(
                    (c) =>
                      step >= 6 ||
                      (step === 1 &&
                        ["Server requirements", "Secure connection", "Hosting connection"].includes(
                          c.name,
                        )) ||
                      (step === 2 && c.name.includes("credential")) ||
                      (step === 2 && c.name.includes("publishable")) ||
                      (step === 3 &&
                        ["Application schema", "Installation package"].includes(c.name)) ||
                      (step === 4 && c.name === "Secret protection") ||
                      (step === 5 && c.name === "Administrator permissions"),
                  )
                  .map((c) => (
                    <li key={c.name} className="flex items-start gap-3 p-3">
                      {c.status === "success" ? (
                        <CheckCircle2 className="mt-1 size-4 shrink-0 text-success" />
                      ) : (
                        <TriangleAlert className="mt-1 size-4 shrink-0 text-amber" />
                      )}
                      <div className="min-w-0">
                        <p className="text-sm font-semibold">
                          {c.name}{" "}
                          <span className="ml-1 text-[10px] font-normal text-muted-foreground">
                            {c.status === "success"
                              ? "Ready"
                              : c.status === "failure"
                                ? "Needs attention"
                                : "Not yet verified"}
                          </span>
                        </p>
                        <p className="mt-1 break-words text-xs leading-5 text-muted-foreground">
                          {c.detail}
                        </p>
                      </div>
                    </li>
                  ))}
              </ul>
              <details className="rounded-xl border p-3 text-xs text-muted-foreground">
                <summary className="cursor-pointer font-semibold">Technical details</summary>
                <div className="mt-3 space-y-2">
                  <p>
                    Managed/serverless hosting has no durable private filesystem. VPS or Docker
                    deployment requires a protected persistent volume and restart testing. Native
                    chat and multiplayer services run separately.
                  </p>
                  <p>
                    Inventory checks do not certify a complete baseline. Missing definitions,
                    grants, indexes, triggers, storage rules or unverified external integrations
                    block fresh-install completion.
                  </p>
                  {!!data?.schema.missing.length && (
                    <p className="break-words">Missing objects: {data.schema.missing.join(", ")}</p>
                  )}
                </div>
              </details>
              <div className="flex flex-wrap gap-3">
                <Button
                  variant="outline"
                  disabled={report.isFetching || progress.isPending}
                  onClick={() => void report.refetch()}
                >
                  <RefreshCw className={`size-4 ${report.isFetching ? "animate-spin" : ""}`} />
                  Run checks again
                </Button>
                <Button
                  disabled={!data || !stepCanAdvance(step, data.checks) || progress.isPending}
                  onClick={() => {
                    if (data)
                      progress.mutate({
                        data: {
                          step,
                          action: step === 7 ? "lock" : "advance",
                          expectedVersion: data.version,
                        },
                      });
                  }}
                >
                  {progress.isPending
                    ? "Verifying…"
                    : step === 7
                      ? "Verify and finish"
                      : "Save and continue"}
                  <ArrowRight className="size-4" />
                </Button>
              </div>
            </>
          )}
          {error && (
            <p role="alert" className="rounded-xl border border-alert/30 p-3 text-sm text-alert">
              {error.message}
            </p>
          )}
          {progress.data && (
            <p role="status" className="text-sm text-success">
              {progress.data.message}
            </p>
          )}
          <Button asChild variant="ghost">
            <Link to="/admin/integrations">Open system settings</Link>
          </Button>
        </div>
      </div>
    </section>
  );
}
function ConnectionStep({
  state,
  refresh,
}: {
  state: ConfigurationState;
  refresh: () => Promise<void>;
}) {
  const saved = state.integrations.find((s) => s.identifier === "supabase");
  const [url, setUrl] = useState(state.bootstrap.publicUrl);
  const [publishableKey, setKey] = useState(state.bootstrap.publishableKey);
  const [serviceKey, setSecret] = useState("");
  const fn = useServerFn(saveSystemConnection);
  const save = useMutation({ mutationFn: fn, onSuccess: refresh, onSettled: () => setSecret("") });
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate({
          data: {
            url,
            publishableKey,
            serviceKey,
            mode: "existing",
            pending: false,
            expectedVersion: saved?.version ?? 0,
          },
        });
      }}
    >
      <p className="text-sm text-muted-foreground">
        Your private key is checked on the server and never returned. Existing LIVE cannot be
        replaced. Independent deployments must first bind their own connection in hosting settings.
      </p>
      <div className="space-y-2">
        <Label htmlFor="installation-url">Supabase Project URL</Label>
        <Input
          id="installation-url"
          type="url"
          required
          value={url}
          onChange={(e) => setUrl(e.target.value)}
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor="installation-public-key">Publishable Key</Label>
        <Input
          id="installation-public-key"
          required
          value={publishableKey}
          onChange={(e) => setKey(e.target.value)}
          autoComplete="off"
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor="installation-service-key">Service Role Key</Label>
        <Input
          id="installation-service-key"
          type="password"
          value={serviceKey}
          onChange={(e) => setSecret(e.target.value)}
          autoComplete="new-password"
          placeholder="Leave blank to use the existing private hosting key"
        />
      </div>
      <Button type="submit" disabled={save.isPending}>
        {save.isPending ? "Validating connection…" : "Validate and save connection"}
      </Button>
      {save.error && (
        <p role="alert" className="text-sm text-alert">
          {save.error.message}
        </p>
      )}
      {save.data && (
        <p role="status" className="text-sm text-success">
          {save.data.message}
        </p>
      )}
    </form>
  );
}
function RuntimeStep({
  state,
  refresh,
}: {
  state: ConfigurationState;
  refresh: () => Promise<void>;
}) {
  const saved = state.settings.find((s) => s.key === "application");
  const [name, setName] = useState(String(saved?.value["name"] ?? "Yaarzo"));
  const [domain, setDomain] = useState(String(saved?.value["domain"] ?? ""));
  const fn = useServerFn(saveSystemRuntime);
  const save = useMutation({ mutationFn: fn, onSuccess: refresh });
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate({ data: { name, domain, expectedVersion: saved?.version ?? 0 } });
      }}
    >
      <div className="space-y-2">
        <Label htmlFor="installation-app-name">Application name</Label>
        <Input
          id="installation-app-name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor="installation-domain">Application HTTPS address</Label>
        <Input
          id="installation-domain"
          type="url"
          value={domain}
          onChange={(e) => setDomain(e.target.value)}
          required
        />
      </div>
      <Button type="submit" variant="outline" disabled={save.isPending}>
        Save application settings
      </Button>
      {save.error && (
        <p role="alert" className="text-sm text-alert">
          {save.error.message}
        </p>
      )}
    </form>
  );
}
