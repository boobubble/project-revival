import type { StudioSnapshot } from "./schemas";
import { operatingDocument } from "./governance";
export function siteKit(snapshot: StudioSnapshot) {
  return (
    `# Yaarzo Site Kit\n\nGenerated: ${new Date().toISOString()}\nScope: current campaign, current page (up to 50 of each record type). Not a full-history export.\nNo content is published; model output is unverified until independently reviewed.\n\n` +
    snapshot.campaigns
      .slice(0, 50)
      .map(
        (c) =>
          `## Campaign: ${c.name}\n${c.objective}\n${c.country} / ${c.language} / ${c.priority}\n`,
      )
      .join("\n") +
    snapshot.tasks
      .slice(0, 50)
      .map(
        (t) =>
          `## ${t.objective}\nTask: ${t.id} | Agent: ${t.agent} | Version: ${t.version} | ${t.status}\nAcceptance: ${t.acceptance_criteria}\n\n${t.deliverable || "Deliverable pending."}\n`,
      )
      .join("\n") +
    `\n## Shared records\n${snapshot.records
      .slice(0, 50)
      .map(
        (r) => `### ${r.kind}: ${r.registry_key} (v${r.version})\n${r.body}\nReason: ${r.reason}`,
      )
      .join("\n\n")}\n\n## Decisions\n${snapshot.decisions
      .slice(0, 50)
      .map(
        (d) =>
          `${d.task_id} v${d.task_version}: ${d.decision} — ${d.reason}\nVerification: ${d.verification || "Not recorded"}`,
      )
      .join("\n\n")}`
  );
}
export function csv(rows: Array<Record<string, string | number>>) {
  const headers = Object.keys(rows[0] ?? {});
  const quote = (v: string | number) => {
    const s = String(v);
    return '"' + (/^[=+@\-\t\r]/.test(s) ? "'" : "") + s.replaceAll('"', '""') + '"';
  };
  return [
    headers.map(quote).join(","),
    ...rows.map((r) => headers.map((h) => quote(r[h] ?? "")).join(",")),
  ].join("\r\n");
}
export function downloadStudio(
  text: string,
  filename: string,
  type = "text/markdown;charset=utf-8",
) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
export { operatingDocument };
