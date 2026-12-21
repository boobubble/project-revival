import { useState } from "react";
import { WebSocketSetup } from "./websocket-setup";
import { CHAT_GATEWAY_ENDPOINT } from "@/lib/chat/gateway";
import { GatewayVerification } from "./gateway-verification";
import { InstallationWizard } from "./installation-wizard";
import { Link, getRouteApi } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Cable,
  Database,
  ShieldCheck,
  Activity,
  Settings,
  KeyRound,
  History,
  WandSparkles,
  CheckCircle2,
  AlertTriangle,
  LockKeyhole,
  RefreshCw,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { AdminPageHeader, AdminSection, AdminStatus } from "./admin-ui";
import { useSocialIdentity } from "@/lib/social/identity";
import {
  DEFAULT_SUPABASE_URL,
  projectReference,
  type Check,
  type ConfigurationState,
  type ConnectionReport,
  type Credentials,
  type EndpointSettings,
} from "@/lib/system/contracts";
import {
  getSystemConfiguration,
  testSystemConnection,
  saveSystemConnection,
  disconnectSystemConnection,
  testSystemEndpoint,
  saveSystemEndpoint,
  replaceSystemSecret,
  saveSystemRuntime,
  updateSystemInstaller,
  getSystemHealth,
} from "@/lib/system/configuration.functions";
const route = getRouteApi("/admin/integrations");
const sections = [
  { id: "supabase", name: "Supabase Configuration", icon: Database },
  { id: "websocket", name: "WebSocket Configuration", icon: Cable },
  { id: "multiplayer", name: "Multiplayer Configuration", icon: Cable },
  { id: "security", name: "Security & API Configuration", icon: KeyRound },
  { id: "runtime", name: "Runtime Configuration", icon: Settings },
  { id: "installer", name: "Installation Wizard", icon: WandSparkles },
  { id: "health", name: "Integration Health", icon: Activity },
  { id: "audit", name: "Configuration Audit Logs", icon: History },
];
function Feedback({ error, message }: { error?: Error | null; message?: string | undefined }) {
  return error ? (
    <p
      role="alert"
      className="rounded-lg border border-alert/30 bg-alert/10 p-3 text-sm text-alert"
    >
      {error.message}
    </p>
  ) : message ? (
    <p role="status" className="rounded-lg border border-success/30 bg-success/10 p-3 text-sm">
      {message}
    </p>
  ) : null;
}
function CheckList({ checks }: { checks: Check[] }) {
  return (
    <ul className="divide-y rounded-lg border">
      {checks.map((c) => (
        <li key={c.name} className="flex items-start gap-3 p-3">
          {c.status === "success" ? (
            <CheckCircle2 className="mt-1 size-4 shrink-0 text-success" />
          ) : (
            <AlertTriangle className="mt-1 size-4 shrink-0 text-amber" />
          )}
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold">{c.name}</p>
            <p className="mt-1 break-words text-xs text-muted-foreground">{c.detail}</p>
          </div>
          <AdminStatus
            tone={
              c.status === "success" ? "success" : c.status === "failure" ? "danger" : "warning"
            }
          >
            {c.status}
          </AdminStatus>
        </li>
      ))}
    </ul>
  );
}
function Field({
  id,
  label,
  value,
  onChange,
  type = "text",
  hint,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: string;
  hint?: string;
}) {
  return (
    <div className="min-w-0 space-y-2">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        autoComplete="off"
        spellCheck={false}
      />
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}
function Toggle({
  id,
  label,
  value,
  onChange,
}: {
  id: string;
  label: string;
  value: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <div className="flex items-center gap-2">
      <Checkbox id={id} checked={value} onCheckedChange={(v) => onChange(v === true)} />
      <Label htmlFor={id}>{label}</Label>
    </div>
  );
}
export function IntegrationsSettings() {
  const { id, revision } = useSocialIdentity();
  const load = useServerFn(getSystemConfiguration);
  const query = useQuery({
    queryKey: ["system-configuration", id, revision],
    queryFn: () => load(),
    enabled: !!id,
    retry: false,
  });
  const { tab } = route.useSearch();
  const navigate = route.useNavigate();
  const active = sections.some((s) => s.id === tab) ? (tab ?? "supabase") : "supabase";
  return (
    <section className="space-y-5">
      <AdminPageHeader
        title="Integrations & API Configuration"
        description="System Settings · One control center for trusted connections, encrypted credentials and installation."
      />
      {!id && id !== undefined ? (
        <div className="premium-panel rounded-xl border p-6">
          <ShieldCheck className="size-8 text-primary" />
          <h2 className="mt-3 font-bold">Configuration administrator sign-in required</h2>
          <p className="my-3 text-sm text-muted-foreground">
            Only the protected configuration super-admin allowlist can access these settings. No
            credentials or configuration records are exposed to guests.
          </p>
          <Button asChild>
            <Link to="/account" search={{ mode: "signin" }}>
              Open my account
            </Link>
          </Button>
        </div>
      ) : id === undefined || query.isPending ? (
        <p role="status">Checking configuration administrator access…</p>
      ) : query.isError || !query.data ? (
        <>
          <Feedback error={query.error} />
          <Button variant="outline" onClick={() => void query.refetch()}>
            Retry access check
          </Button>
        </>
      ) : (
        <>
          <div className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-primary/30 bg-primary/5 p-4">
            <div className="flex min-w-0 gap-3">
              <LockKeyhole className="size-5 shrink-0 text-primary" />
              <div>
                <p className="font-semibold">Production protection enabled</p>
                <p className="mt-1 break-all text-xs text-muted-foreground">
                  Yaarzo · {query.data.protectedProject} · existing users, chat and games are never
                  reset by setup.
                </p>
              </div>
            </div>
            <AdminStatus tone={query.data.encryptionReady ? "success" : "warning"}>
              {query.data.encryptionReady ? "Encryption ready" : "Encryption key required"}
            </AdminStatus>
          </div>
          <Tabs
            value={active}
            onValueChange={(v) => void navigate({ to: ".", search: { tab: v }, replace: true })}
          >
            <TabsList className="grid h-auto w-full grid-cols-2 gap-1 bg-card p-1 md:grid-cols-4">
              {sections.map((s) => (
                <TabsTrigger
                  key={s.id}
                  value={s.id}
                  className="justify-start gap-2 whitespace-normal px-3 py-3 text-left text-xs"
                >
                  <s.icon className="size-4 shrink-0" />
                  {s.name}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
          <div key={`${active}:${id}:${revision}`}>
            {active === "supabase" ? (
              <SupabasePanel state={query.data} />
            ) : active === "websocket" || active === "multiplayer" ? (
              <EndpointPanel
                key={`${active}:${query.data.integrations.find((v) => v.identifier === active)?.version ?? 0}`}
                identifier={active}
                state={query.data}
              />
            ) : active === "security" ? (
              <SecurityPanel state={query.data} />
            ) : active === "runtime" ? (
              <RuntimePanel state={query.data} />
            ) : active === "installer" ? (
              <InstallerPanel state={query.data} />
            ) : active === "health" ? (
              <HealthPanel state={query.data} />
            ) : (
              <AuditPanel state={query.data} />
            )}
          </div>
        </>
      )}
    </section>
  );
}
function useRefresh() {
  const cache = useQueryClient();
  return () => void cache.invalidateQueries({ queryKey: ["system-configuration"] });
}
function SupabasePanel({ state }: { state: ConfigurationState }) {
  const saved = state.integrations.find((v) => v.identifier === "supabase");
  const [input, setInput] = useState<Credentials>({
    url:
      typeof saved?.public_configuration["url"] === "string"
        ? saved.public_configuration["url"]
        : state.bootstrap.publicUrl || DEFAULT_SUPABASE_URL,
    publishableKey:
      typeof saved?.public_configuration["publishableKey"] === "string"
        ? saved.public_configuration["publishableKey"]
        : state.bootstrap.publishableKey,
    serviceKey: "",
    mode: "existing",
    pending: false,
    expectedVersion: saved?.version ?? 0,
  });
  const [step, setStep] = useState(1);
  const [report, setReport] = useState<ConnectionReport | null>(null);
  const refresh = useRefresh();
  const testFn = useServerFn(testSystemConnection),
    saveFn = useServerFn(saveSystemConnection),
    disconnectFn = useServerFn(disconnectSystemConnection);
  const test = useMutation({
    mutationFn: testFn,
    onSuccess: (r) => {
      setReport(r);
      setStep(3);
      refresh();
    },
  });
  const save = useMutation({
    mutationFn: saveFn,
    onSuccess: (r) => {
      setReport(r.report);
      setInput((v) => ({ ...v, serviceKey: "", expectedVersion: v.expectedVersion + 1 }));
      setStep(4);
      refresh();
    },
  });
  const disconnect = useMutation({ mutationFn: disconnectFn, onSuccess: refresh });
  const change = (key: "url" | "publishableKey" | "serviceKey", value: string) => {
    setInput((v) => ({ ...v, [key]: value }));
    setReport(null);
  };
  return (
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
      <AdminSection
        title="One-Click Supabase Connection"
        description="Validate first. Save only a verified connection or an explicitly pending setup."
      >
        <div className="space-y-5 p-5">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {["Credentials", "Secure storage", "Test connection", "Save configuration"].map(
              (name, i) => (
                <button
                  key={name}
                  type="button"
                  onClick={() => setStep(i + 1)}
                  className={`rounded-lg border p-3 text-left text-xs ${step === i + 1 ? "border-primary bg-primary/10" : "border-border"}`}
                >
                  <span className="block text-primary">0{i + 1}</span>
                  {name}
                </button>
              ),
            )}
          </div>
          <Label>Setup mode</Label>
          <Select
            value={input.mode}
            onValueChange={(v) =>
              setInput((s) => ({ ...s, mode: v === "new" ? "new" : "existing" }))
            }
          >
            <SelectTrigger aria-label="Setup mode">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="existing">Connect existing project</SelectItem>
              <SelectItem value="new">New independent project setup</SelectItem>
            </SelectContent>
          </Select>
          {input.mode === "new" && (
            <p className="rounded-lg border border-amber/30 p-3 text-xs text-muted-foreground">
              New projects can be inspected here, but cannot replace this protected live deployment.
              Full application schema must be installed with authorized migration tooling on the
              independent deployment.
            </p>
          )}
          <Field
            id="sb-url"
            label="Supabase Project URL"
            value={input.url}
            onChange={(v) => change("url", v)}
          />
          <p className="text-xs">
            Detected Project ID:{" "}
            <strong>{projectReference(input.url) ?? "Invalid project URL"}</strong>
          </p>
          <Field
            id="sb-public"
            label="Supabase Publishable Key"
            value={input.publishableKey}
            onChange={(v) => change("publishableKey", v)}
          />
          <Field
            id="sb-service"
            label="Service Role Key — replacement only"
            type="password"
            value={input.serviceKey}
            onChange={(v) => change("serviceKey", v)}
            hint="Leave blank to use the existing server credential for the current project. Saved private keys are never returned."
          />
          {step === 2 && (
            <p className="rounded-lg border p-3 text-sm">
              {state.encryptionReady
                ? "AES-256-GCM with a unique IV and authenticated secret name. Ready to encrypt replacements."
                : "Set APP_CONFIG_ENCRYPTION_KEY in hosting settings before saving a private replacement. The master key is never stored in the database."}
            </p>
          )}
          <Toggle
            id="pending-setup"
            label="Allow saving as pending setup if checks fail"
            value={input.pending}
            onChange={(v) => setInput((s) => ({ ...s, pending: v }))}
          />
          <div className="flex flex-wrap gap-2">
            <Button
              disabled={test.isPending || save.isPending}
              onClick={() => test.mutate({ data: input })}
            >
              <RefreshCw className="size-4" />
              {test.isPending ? "Running real checks…" : "Test Connection"}
            </Button>
            <Button
              variant="outline"
              disabled={save.isPending || test.isPending || (!report?.ready && !input.pending)}
              onClick={() => save.mutate({ data: input })}
            >
              {save.isPending ? "Validating & saving…" : "Save Configuration"}
            </Button>
            <Button
              variant="outline"
              disabled={disconnect.isPending}
              onClick={() => disconnect.mutate({ data: { confirm: "DISCONNECT" } })}
            >
              Disconnect
            </Button>
          </div>
          <Feedback
            error={test.error ?? save.error ?? disconnect.error}
            message={save.data?.message ?? disconnect.data?.message}
          />
        </div>
      </AdminSection>
      <div className="space-y-5">
        <AdminSection title="Connection status">
          <div className="space-y-3 p-5">
            <AdminStatus tone={saved?.connection_status === "connected" ? "success" : "warning"}>
              {saved?.connection_status ?? "Not tested in configuration manager"}
            </AdminStatus>
            <p className="text-sm">Configuration version: {saved?.version ?? 0}</p>
            <p className="text-xs text-muted-foreground">
              Last successful test: {saved?.last_tested_at ?? "No recorded test"}
            </p>
            <p className="text-xs text-muted-foreground">
              Hosting Supabase credential:{" "}
              {state.bootstrap.serviceRole ? "Available" : "Configuration required"}
            </p>
            <p className="text-xs text-muted-foreground">
              Test Again / Reconnect: enter replacement values and rerun validation. Live hosting
              credentials are not automatically replaced.
            </p>
          </div>
        </AdminSection>
        {report && (
          <AdminSection title="Validation & migration readiness">
            <div className="space-y-3 p-4">
              <p className="text-xs">
                {report.testedAt} ·{" "}
                {report.populated === null
                  ? "Population not confirmed"
                  : report.populated
                    ? "Existing populated project"
                    : "No profile rows detected"}
              </p>
              <CheckList checks={report.checks} />
              {!report.schemaVerified && (
                <p className="text-xs text-muted-foreground">
                  Migration execution requires authorized access to the target project's migration
                  tooling. This application does not have an SQL executor or management token and
                  will not pretend setup succeeded.
                </p>
              )}
            </div>
          </AdminSection>
        )}
      </div>
    </div>
  );
}
function EndpointPanel({
  identifier,
  state,
}: {
  identifier: "websocket" | "multiplayer";
  state: ConfigurationState;
}) {
  const saved = state.integrations.find((v) => v.identifier === identifier);
  const cfg = saved?.public_configuration ?? {};
  const [input, setInput] = useState<EndpointSettings>({
    identifier,
    url:
      typeof cfg["url"] === "string"
        ? cfg["url"]
        : identifier === "websocket"
          ? CHAT_GATEWAY_ENDPOINT
          : "",
    healthUrl: typeof cfg["healthUrl"] === "string" ? cfg["healthUrl"] : "",
    enabled: saved?.enabled ?? false,
    chatEnabled: false,
    guests: cfg["guests"] === true,
    allowedOrigins: Array.isArray(cfg["allowedOrigins"])
      ? cfg["allowedOrigins"].filter((v): v is string => typeof v === "string")
      : [],
    timeoutMs: typeof cfg["timeoutMs"] === "number" ? cfg["timeoutMs"] : 8000,
    reconnect: cfg["reconnect"] !== false,
    expectedVersion: saved?.version ?? 0,
  });
  const [checks, setChecks] = useState<Check[]>([]);
  const refresh = useRefresh();
  const testFn = useServerFn(testSystemEndpoint),
    saveFn = useServerFn(saveSystemEndpoint);
  const test = useMutation({
    mutationFn: testFn,
    onSuccess: (r) => {
      setChecks(r);
      refresh();
    },
  });
  const save = useMutation({
    mutationFn: saveFn,
    onSuccess: (r) => {
      setChecks(r.checks);
      refresh();
    },
  });
  return (
    <AdminSection
      title={
        identifier === "websocket" ? "Portable WebSocket Setup" : "Independent multiplayer service"
      }
      description="Trusted hosts only. Health checks never claim socket authentication was verified."
    >
      <div className="grid gap-5 p-5 md:grid-cols-2">
        <div className="space-y-4">
          <Field
            id="endpoint-url"
            label={identifier === "websocket" ? "WebSocket Gateway URL" : "Multiplayer Server URL"}
            value={input.url}
            onChange={(url) => setInput((s) => ({ ...s, url }))}
          />
          <Field
            id="endpoint-health"
            label="HTTPS Health Endpoint"
            value={input.healthUrl}
            onChange={(healthUrl) => setInput((s) => ({ ...s, healthUrl }))}
          />
          <Field
            id="endpoint-origins"
            label="Allowed origins — comma separated"
            value={input.allowedOrigins.join(", ")}
            onChange={(v) =>
              setInput((s) => ({
                ...s,
                allowedOrigins: v
                  .split(",")
                  .map((v) => v.trim())
                  .filter(Boolean),
              }))
            }
          />
          <Field
            id="endpoint-timeout"
            label="Connection timeout (milliseconds)"
            type="number"
            value={String(input.timeoutMs)}
            onChange={(v) => setInput((s) => ({ ...s, timeoutMs: Number(v) }))}
          />
          <Toggle
            id="endpoint-enabled"
            label="Enable authenticated connection diagnostics"
            value={input.enabled}
            onChange={(enabled) => setInput((s) => ({ ...s, enabled }))}
          />
          <Toggle
            id="endpoint-reconnect"
            label="Automatic reconnection"
            value={input.reconnect}
            onChange={(reconnect) => setInput((s) => ({ ...s, reconnect }))}
          />
          {identifier === "websocket" && (
            <>
              <Toggle
                id="endpoint-guests"
                label="Request guest support on external service"
                value={input.guests}
                onChange={(guests) => setInput((s) => ({ ...s, guests }))}
              />
              <p className="rounded-lg border border-amber/30 p-3 text-xs">
                Chat gateway delivery stays disabled until the external authenticated protocol is
                verified. Supabase persistence remains active. Guest authentication status: not
                verified.
              </p>
            </>
          )}
          <div className="flex flex-wrap gap-2">
            <Button
              disabled={test.isPending || save.isPending}
              onClick={() => test.mutate({ data: input })}
            >
              {test.isPending ? "Checking…" : "Test Connection / Health Check"}
            </Button>
            <Button
              variant="outline"
              disabled={save.isPending || test.isPending}
              onClick={() => save.mutate({ data: input })}
            >
              Save Endpoint
            </Button>
          </div>
          <Feedback error={test.error ?? save.error} message={save.data?.message} />
        </div>
        <div className="space-y-4">
          <AdminStatus>
            {identifier === "websocket" && saved?.connection_status === "connected"
              ? "HTTPS health only — chat not verified"
              : (saved?.connection_status ?? "Configuration Required")}
          </AdminStatus>
          <p className="text-xs text-muted-foreground">
            Last recorded check: {saved?.last_tested_at ?? "Not tested"}
          </p>
          <p className="text-xs text-muted-foreground">
            Only the installation’s configured gateway host, the build multiplayer host and hosts in
            YAARZO_INTEGRATION_ALLOWED_HOSTS may be tested. Allowed origins saved here do not
            reconfigure the external server.
          </p>
          {checks.length > 0 && <CheckList checks={checks} />}
          {identifier === "websocket" && (
            <>
              <WebSocketSetup
                input={input}
                onDetect={(value) => setInput((s) => ({ ...s, ...value }))}
                onChecks={setChecks}
              />
              <GatewayVerification integration={saved} checks={checks} />
            </>
          )}
        </div>
      </div>
    </AdminSection>
  );
}
function SecurityPanel({ state }: { state: ConfigurationState }) {
  const [name, setName] = useState("CHAT_GATEWAY_TICKET_SECRET"),
    [value, setValue] = useState("");
  const refresh = useRefresh();
  const fn = useServerFn(replaceSystemSecret);
  const save = useMutation({
    mutationFn: fn,
    onSuccess: () => {
      setValue("");
      refresh();
    },
  });
  return (
    <div className="space-y-5">
      <AdminSection
        title="Encrypted server-side secret manager"
        description="AES-256-GCM · unique 96-bit IV · authenticated secret name · server-only records"
      >
        <div className="space-y-4 p-5">
          <p className="text-sm">
            Master encryption key:{" "}
            {state.encryptionReady
              ? "Ready"
              : "Configuration Required — set APP_CONFIG_ENCRYPTION_KEY in hosting settings"}
          </p>
          <p className="text-xs text-muted-foreground">
            The key must be 64 hexadecimal characters (32 random bytes). Never put it in this form
            or the database. Changing it requires re-encrypting stored secrets with the old key
            first.
          </p>
          <Field id="secret-name" label="Secret name" value={name} onChange={setName} />
          <Field
            id="secret-value"
            label="New secret value — replacement only"
            type="password"
            value={value}
            onChange={setValue}
          />
          <Button
            disabled={!state.encryptionReady || save.isPending || !value}
            onClick={() => save.mutate({ data: { name, value } })}
          >
            Encrypt & Replace Secret
          </Button>
          <Feedback error={save.error} message={save.data?.message} />
          <p className="text-xs text-muted-foreground">
            Saved app secrets do not modify hosting environment variables. Gateway tickets can use
            the encrypted app secret; third-party secrets remain available only to explicitly wired
            server integrations. Cron hosting authentication stays platform-managed. CSRF protection
            and server authorization are enforced; no ad-hoc rate limiter is installed.
          </p>
        </div>
      </AdminSection>
      <AdminSection title="Saved secret metadata">
        <ul className="divide-y">
          {state.secrets.length ? (
            state.secrets.map((s) => (
              <li className="flex flex-wrap justify-between gap-2 p-4 text-sm" key={s.name}>
                <span>{s.name}</span>
                <span>{s.mask}</span>
                <span className="text-xs text-muted-foreground">
                  {s.updated_at} · {s.key_version}
                </span>
              </li>
            ))
          ) : (
            <li className="p-5 text-sm text-muted-foreground">
              No application-managed secrets saved.
            </li>
          )}
        </ul>
      </AdminSection>
    </div>
  );
}
function RuntimePanel({ state }: { state: ConfigurationState }) {
  const saved = state.settings.find((v) => v.key === "application");
  const [name, setName] = useState(String(saved?.value["name"] ?? "Yaarzo")),
    [domain, setDomain] = useState(
      String(saved?.value["domain"] ?? "https://live-in-a-click.lovable.app"),
    );
  const fn = useServerFn(saveSystemRuntime),
    refresh = useRefresh();
  const save = useMutation({ mutationFn: fn, onSuccess: refresh });
  return (
    <div className="space-y-5">
      <AdminSection title="Approved public runtime configuration">
        <div className="space-y-4 p-5">
          <Field id="runtime-name" label="Application name" value={name} onChange={setName} />
          <Field
            id="runtime-domain"
            label="Application domain"
            value={domain}
            onChange={setDomain}
          />
          <Button
            disabled={save.isPending}
            onClick={() =>
              save.mutate({ data: { name, domain, expectedVersion: saved?.version ?? 0 } })
            }
          >
            Save Runtime Settings
          </Button>
          <Feedback error={save.error} message={save.data?.message} />
          <p className="text-xs text-muted-foreground">
            Public endpoint: /api/public/runtime. Approved gateway and multiplayer settings apply on
            the next page load. Supabase project binding remains protected and hosting-managed;
            changing VITE_* hosting values still needs a rebuild and republish.
          </p>
        </div>
      </AdminSection>
      <AdminSection title="Configuration inventory">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b">
                <th className="p-3">Variable</th>
                <th>Ownership / scope</th>
                <th>Server availability</th>
              </tr>
            </thead>
            <tbody>
              {state.inventory.map((v) => (
                <tr className="border-b" key={v.name}>
                  <td className="p-3 font-mono">{v.name}</td>
                  <td>{v.scope}</td>
                  <td>{v.configured ? "Available" : "Not set / build-only"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </AdminSection>
    </div>
  );
}
function InstallerPanel({ state }: { state: ConfigurationState }) {
  return <InstallationWizard state={state} />;
}
function HealthPanel({ state }: { state: ConfigurationState }) {
  const fn = useServerFn(getSystemHealth);
  const health = useMutation({ mutationFn: fn });
  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          {
            name: "Supabase",
            status: state.bootstrap.serviceRole
              ? "Server credential available · test required"
              : "Configuration Required",
          },
          {
            name: "Secret encryption",
            status: state.encryptionReady ? "Ready" : "Configuration Required",
          },
          {
            name: "Cron authentication",
            status: state.bootstrap.cron
              ? "Hosting credential configured · execution unverified"
              : "Configuration Required",
          },
          {
            name: "Runtime configuration",
            status: state.settings.some((v) => v.key === "application")
              ? "Saved"
              : "Not configured",
          },
          ...state.integrations
            .filter((v) => v.identifier !== "supabase")
            .map((v) => ({ name: v.identifier, status: v.connection_status })),
        ].map((v) => (
          <div key={v.name} className="premium-panel rounded-xl border p-5">
            <p className="font-semibold">{v.name}</p>
            <p className="mt-2 text-xs text-muted-foreground">{v.status}</p>
          </div>
        ))}
      </div>
      <Button disabled={health.isPending} onClick={() => health.mutate(undefined)}>
        <Activity className="size-4" />
        {health.isPending ? "Running health checks…" : "Run Integration Health Checks"}
      </Button>
      <Feedback error={health.error} />
      {health.data && (
        <>
          <AdminSection title="Database, Auth & schema diagnostics">
            <div className="p-4">
              <CheckList checks={health.data.connection.checks} />
            </div>
          </AdminSection>
          <p className="text-xs text-muted-foreground">
            Socket authentication and cron execution are not verified by database checks. Use the
            individual endpoint diagnostics and external service logs.
          </p>
        </>
      )}
    </div>
  );
}
function AuditPanel({ state }: { state: ConfigurationState }) {
  return (
    <AdminSection
      title="Configuration Audit Logs"
      description="Latest 50 actions · administrator identity and changed field names only · no secret values"
    >
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b">
              <th className="p-3">Time</th>
              <th>Administrator</th>
              <th>Action</th>
              <th>Integration / fields</th>
              <th>Result</th>
            </tr>
          </thead>
          <tbody>
            {state.audit.map((a) => (
              <tr className="border-b" key={a.id}>
                <td className="p-3 whitespace-nowrap">{a.created_at}</td>
                <td className="max-w-32 truncate">{a.administrator_id}</td>
                <td>{a.action}</td>
                <td className="p-3">
                  {a.integration_identifier}
                  <br />
                  {a.changed_names.join(", ")}
                </td>
                <td>{a.success ? "Success" : "Failed / blocked"}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!state.audit.length && (
          <p className="p-5 text-sm text-muted-foreground">
            No configuration actions recorded yet.
          </p>
        )}
      </div>
    </AdminSection>
  );
}
