import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Activity, Download, LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AdminPageHeader, AdminSection, AdminStatus } from "./admin-ui";
import { getLatencyHistory, runLiveLatency } from "@/lib/system/latency.functions";
import { defaultThresholds, diagnosticCommands, latencyInputSchema, type LatencyReport } from "@/lib/system/latency";

const ms = (value: number | null | undefined) => value == null ? "—" : `${value.toFixed(2)} ms`;
export function LiveLatencyPanel() {
  const historyFn = useServerFn(getLatencyHistory), runFn = useServerFn(runLiveLatency);
  const cache = useQueryClient();
  const history = useQuery({ queryKey: ["system-latency"], queryFn: () => historyFn(), retry: false });
  const [command, setCommand] = useState("yaarzo full-check");
  const [thresholds, setThresholds] = useState(defaultThresholds);
  const [auto, setAuto] = useState(false), [interval, setIntervalSeconds] = useState(60);
  const [validation, setValidation] = useState("");
  const [latest, setLatest] = useState<LatencyReport | null>(null);
  const busy = useRef(false);
  const mutation = useMutation({ mutationFn: runFn, onSuccess: (report) => { setLatest(report); void cache.invalidateQueries({ queryKey: ["system-latency"] }); }, onError: () => setAuto(false), onSettled: () => { busy.current = false; } });
  const execute = (value: string) => {
    if (busy.current || history.isError || history.isPending) return;
    const input = latencyInputSchema.safeParse({ command: value.trim(), thresholds });
    if (!input.success) { setValidation("Use a supported command and thresholds: slow < critical < timeout (1–15 seconds)."); return; }
    setValidation(""); busy.current = true; mutation.mutate({ data: input.data });
  };
  const runRef = useRef(execute); runRef.current = execute;
  useEffect(() => {
    if (!auto) return;
    const timer = window.setInterval(() => { if (document.visibilityState === "visible") runRef.current("yaarzo full-check"); }, Math.max(30, interval) * 1000);
    return () => window.clearInterval(timer);
  }, [auto, interval]);
  const report = latest ?? history.data?.[0];
  const lastSuccess = [latest, ...(history.data ?? [])].find((r) => r?.summary.status === "Healthy");
  const disabled = mutation.isPending || history.isError || history.isPending;
  const exportReport = () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify({ exportedAt: new Date().toISOString(), reports: report && !report.saved ? [report, ...(history.data ?? [])] : history.data ?? [] }, null, 2)], { type: "application/json" }));
    const link = document.createElement("a"); link.href = url; link.download = "yaarzo-latency-report.json"; document.body.appendChild(link); link.click(); link.remove(); window.setTimeout(() => URL.revokeObjectURL(url), 30000);
  };
  return <div className="space-y-5 min-w-0">
    <AdminPageHeader title="Live Latency Check" description="System Monitoring · Real server-to-endpoint measurements. No shell, arbitrary destinations or chat activation." actions={<><Button disabled={disabled} onClick={() => execute("yaarzo full-check")}><Activity className="size-4" />Run Live Check</Button><Button variant="outline" disabled={!report || history.isError} onClick={exportReport}><Download className="size-4" />Export report</Button></>} />
    {history.isError && <div role="alert" className="rounded-lg border border-alert p-4">Administrator access or diagnostic history is unavailable. Sign in with a configuration-administrator account. <Button variant="outline" onClick={() => void history.refetch()}>Retry history</Button></div>}
    <AdminSection title="Diagnostic commands" description="Allowlisted routines only; all checks use saved, trusted endpoints."><div className="space-y-4 p-4">
      <form className="flex flex-col gap-2 sm:flex-row" onSubmit={(e) => { e.preventDefault(); execute(command); }}><Input aria-label="Diagnostic command" value={command} onChange={(e) => setCommand(e.target.value)} className="min-w-0 font-mono" /><Button type="submit" disabled={disabled}>Run Command</Button></form>
      <p className="break-words text-xs text-muted-foreground">{diagnosticCommands.join(" · ")}</p>
      <div className="grid gap-3 sm:grid-cols-3">{(["slowMs", "criticalMs", "timeoutMs"] as const).map((key) => <label key={key} className="text-xs">{key === "slowMs" ? "Slow threshold (ms)" : key === "criticalMs" ? "Critical threshold (ms)" : "Timeout (ms)"}<Input type="number" value={thresholds[key]} onChange={(e) => setThresholds((v) => ({ ...v, [key]: Number(e.target.value) }))} /></label>)}</div>
      <div className="flex flex-wrap items-center gap-3"><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={auto} disabled={history.isError || history.isPending} onChange={(e) => setAuto(e.target.checked)} />Auto-refresh</label><label className="text-xs">Refresh interval (seconds)<Input type="number" min={30} max={3600} value={interval} onChange={(e) => setIntervalSeconds(Math.min(3600, Math.max(30, Number(e.target.value) || 30)))} /></label><p className="text-xs text-muted-foreground">Minimum 30 seconds; paused in hidden tabs; no overlapping checks.</p></div>
      <p role="status" className="flex items-center gap-2 text-sm">{mutation.isPending && <LoaderCircle className="size-4 animate-spin" />}{mutation.isPending ? "Running live endpoint checks…" : history.isPending ? "Checking administrator access…" : "Ready for an on-demand check"}</p>
      {(validation || mutation.error) && <p role="alert" className="text-alert">{validation || "The diagnostic request failed. Check administrator access and retry; no successful check is assumed."}</p>}
    </div></AdminSection>
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{[["Overall connectivity", report?.summary.status ?? "Not checked"], ["Minimum / Average / Maximum", `${ms(report?.summary.minMs)} / ${ms(report?.summary.avgMs)} / ${ms(report?.summary.maxMs)}`], ["Request failures / Timeouts", report ? `${report.summary.failures} / ${report.summary.timeouts}` : "—"], ["Last successful check", lastSuccess?.checkedAt ?? "None recorded"]].map(([label, value]) => <div key={label} className="premium-panel rounded-lg border p-4"><p className="text-xs text-muted-foreground">{label}</p><p className="mt-2 break-words text-sm font-semibold">{value}</p></div>)}</div>
    <AdminSection title="Live results" description={`Last checked: ${report?.checkedAt ?? "Not checked"}. Statistics summarize successful selected measurements, not packet-loss testing; HTTP and socket timings are different metrics.`}><div className="p-4 space-y-3">
      {report && !report.saved && <p role="alert" className="text-alert">Measurements returned, but history could not be saved. Export before leaving.</p>}
      {!report && <p className="text-sm text-muted-foreground">No recorded measurements. Run Live Check to contact real endpoints.</p>}
      {report?.results.map((r) => <div key={r.component} className="grid gap-2 rounded-lg border p-3 sm:grid-cols-[minmax(0,1fr)_auto_auto]"><div className="min-w-0"><p className="font-semibold">{r.component}</p><p className="break-all text-xs text-muted-foreground">{r.kind} · {r.endpoint}</p><p className="mt-1 text-xs">{r.reason}</p></div><span className="text-sm font-mono">{ms(r.latencyMs)}</span><div><AdminStatus tone={r.status === "Healthy" ? "success" : r.status === "Unavailable" || r.status === "Critical" ? "danger" : "warning"}>{r.status}</AdminStatus></div></div>)}
    </div></AdminSection>
    <AdminSection title="Recent latency history" description="Latest 50 saved administrator checks. Missing measurements are never plotted as zero."><div className="p-4 space-y-3">{history.data?.map((r) => <div key={r.id} className="grid gap-2 text-xs sm:grid-cols-[minmax(0,1fr)_auto] border-b pb-3"><div><button type="button" className="text-primary underline" onClick={() => setLatest(r)}>{r.checkedAt} · {r.command}</button><p className="break-all text-muted-foreground">Initiated by {r.initiatedBy}</p></div><span>{r.summary.status} · average {ms(r.summary.avgMs)}</span></div>)}<div aria-label="Latency trend chart" className="flex h-24 items-end gap-1">{(history.data ?? []).slice(0,20).reverse().map((r) => <div key={r.id} title={`${r.checkedAt}: ${ms(r.summary.avgMs)}`} className="flex-1 bg-primary/70 rounded-t" style={{ height: r.summary.avgMs === null ? 0 : `${Math.max(2, Math.min(100, r.summary.avgMs / Math.max(1, ...(history.data ?? []).map((x) => x.summary.avgMs ?? 0)) * 100))}%` }} />)}</div></div></AdminSection>
    <p className="text-xs text-muted-foreground">These checks do not prove hosted chat acceptance. Custom server-side throttling is not enabled; client safeguards are not an abuse limit. The gateway needs diagnosticPing support for a read-only round trip.</p>
  </div>;
}