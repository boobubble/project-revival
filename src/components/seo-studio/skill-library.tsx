import { useState } from "react";
import { downloadStudio } from "@/lib/seo-studio/export";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { AGENTS } from "@/lib/seo-studio/governance";
import { getSkillLibrary, saveSkillLibrary } from "@/lib/seo-studio/skills.functions";
import {
  skillSaveInput,
  SKILL_SAFEGUARDS,
  SKILL_SAFEGUARDS_VERSION,
  SKILL_CORRECTIONS,
  type StudioSkill,
} from "@/lib/seo-studio/skills";
export function SkillLibrary({ identity }: { identity: string }) {
  const load = useServerFn(getSkillLibrary),
    save = useServerFn(saveSkillLibrary),
    qc = useQueryClient();
  const [historyPage, setHistoryPage] = useState(0);
  const key = ["seo-skills", identity, historyPage];
  const query = useQuery({
    queryKey: key,
    queryFn: () => load({ data: { page: historyPage } }),
    retry: false,
  });
  const [message, setMessage] = useState("");
  const [restoreReason, setRestoreReason] = useState("");
  const mutation = useMutation({
    mutationFn: (data: Parameters<typeof skillSaveInput.parse>[0]) =>
      save({ data: skillSaveInput.parse(data) }),
    onSuccess: async () => {
      setMessage("Skill revision saved. Existing runs and approvals are unchanged.");
      await qc.invalidateQueries({ queryKey: ["seo-skills", identity] });
    },
    onError: (e) => setMessage(e.message),
  });
  if (query.isPending) return <p role="status">Loading Skill Library…</p>;
  if (query.isError)
    return (
      <div role="alert">
        {query.error instanceof Error && query.error.message.includes("Administrator")
          ? "Permission denied. Administrator access is required."
          : "Skill Library could not load. Saved records are unchanged."}{" "}
        <Button onClick={() => query.refetch()}>Try again</Button>
      </div>
    );
  return (
    <section className="premium-panel space-y-5 rounded-xl border bg-card p-5">
      <h2 className="font-display text-xl font-bold">Admin Skill Library</h2>
      <p role="status" className="text-sm text-muted-foreground">
        {query.data.detail}
      </p>
      {query.data.skills.length === 0 && (
        <p role="alert">
          No installed skills to display. Packaged originals are not shown as saved records.
        </p>
      )}
      <p className="text-sm text-muted-foreground">
        Seven original workflows. Changes create immutable revisions. Disabling an assigned skill
        blocks that agent; it never silently runs without it. Skill checks do not approve content or
        authorize remediation.
      </p>
      {message && <p role="status">{message}</p>}
      <details className="rounded-lg border p-3">
        <summary className="cursor-pointer font-semibold">Mandatory Yaarzo safeguards</summary>
        <p className="mt-2 text-sm">
          Version {SKILL_SAFEGUARDS_VERSION}. These rules override edited skill instructions and are
          recorded with new results.
        </p>
        <p className="mt-2 text-sm text-muted-foreground">{SKILL_SAFEGUARDS}</p>
      </details>
      <div className="grid gap-4 md:grid-cols-2">
        {query.data.skills.map((skill) => (
          <SkillEditor
            key={`${skill.slug}:${skill.version}`}
            skill={skill}
            original={query.data.originals.find((o) => o.slug === skill.slug)?.instructions ?? ""}
            disabled={!query.data.installed || mutation.isPending}
            save={(data) => mutation.mutate(data)}
          />
        ))}
      </div>
      <h3 className="font-semibold">Skill version history</h3>
      <Input
        aria-label="Skill restore reason"
        value={restoreReason}
        onChange={(e) => setRestoreReason(e.target.value)}
        placeholder="Reason for restoring an earlier version"
        maxLength={2000}
      />
      <p className="text-xs text-muted-foreground">
        Ten versions per skill on each page. All saved revisions remain immutable; restoration
        creates a new version.
      </p>
      <div className="flex flex-wrap gap-2">
        <Button
          className="h-auto min-h-9 max-w-full whitespace-normal"
          variant="outline"
          disabled={historyPage === 0}
          onClick={() => setHistoryPage((p) => p - 1)}
        >
          Previous skill history
        </Button>
        <span>Page {historyPage + 1}</span>
        <Button
          className="h-auto min-h-9 max-w-full whitespace-normal"
          variant="outline"
          disabled={
            query.data.history.length === 0 || !query.data.installed || historyPage >= 10000
          }
          onClick={() => setHistoryPage((p) => p + 1)}
        >
          Next skill history
        </Button>
      </div>
      {query.data.history.map((s) => (
        <details key={`${s.slug}:${s.version}`} className="rounded-lg border p-3">
          <summary>
            {s.name} v{s.version} · {s.enabled ? "Enabled" : "Disabled"} · {s.created_at}
          </summary>
          <p>{s.reason}</p>
          <pre className="whitespace-pre-wrap break-words text-xs">{s.instructions}</pre>
          <Button
            className="h-auto min-h-9 max-w-full whitespace-normal"
            variant="outline"
            disabled={
              !query.data.installed ||
              mutation.isPending ||
              !restoreReason.trim() ||
              query.data.skills.find((current) => current.slug === s.slug)?.version === s.version
            }
            onClick={() => {
              const current = query.data.skills.find((current) => current.slug === s.slug);
              if (!current) return;
              mutation.mutate({
                ...s,
                version: current.version,
                reason: `Restore v${s.version}: ${restoreReason}`,
              });
            }}
          >
            Restore {s.name} v{s.version}
          </Button>
        </details>
      ))}
    </section>
  );
}
function SkillEditor({
  skill,
  original,
  disabled,
  save,
}: {
  skill: StudioSkill;
  original: string;
  disabled: boolean;
  save: (data: unknown) => void;
}) {
  const [instructions, setInstructions] = useState(skill.instructions),
    [name, setName] = useState(skill.name),
    [enabled, setEnabled] = useState(skill.enabled),
    [agents, setAgents] = useState(skill.agents),
    [reason, setReason] = useState(""),
    [sections, setSections] = useState(skill.sections.join("\n")),
    [criteria, setCriteria] = useState(skill.criteria.join("\n")),
    [error, setError] = useState("");
  return (
    <article className="min-w-0 space-y-3 rounded-lg border p-4">
      <h3 className="font-semibold">
        {skill.name} <span className="text-primary">v{skill.version}</span>
      </h3>
      <p className="text-xs text-muted-foreground">
        {skill.slug} · {skill.enabled ? "Enabled" : "Disabled"}
      </p>
      <p className="break-all text-xs text-muted-foreground">
        Original SHA-256: {skill.original_sha256}
      </p>
      <p className="text-xs text-muted-foreground">
        Last updated: {skill.updated_at ?? "Original uploaded version; not installed"}
      </p>
      <p className="text-xs text-muted-foreground">
        Mandatory correction: {SKILL_CORRECTIONS[skill.slug]}
      </p>
      <Button
        className="h-auto min-h-9 max-w-full whitespace-normal"
        variant="outline"
        onClick={() => {
          downloadStudio(skill.instructions, `${skill.slug}-v${skill.version}.md`);
        }}
      >
        Export {skill.name} instructions
      </Button>
      <p className="text-xs">
        Assigned:{" "}
        {AGENTS.filter((a) => skill.agents.includes(a.id))
          .map((a) => a.name)
          .join(", ")}
      </p>
      <details>
        <summary className="cursor-pointer text-xs">
          Linked responsibilities for {skill.name}
        </summary>
        <ul className="mt-2 space-y-2 text-xs text-muted-foreground">
          {AGENTS.filter((a) => skill.agents.includes(a.id)).map((a) => (
            <li key={a.id}>
              <strong>{a.name}</strong>: {a.owns}
            </li>
          ))}
        </ul>
      </details>
      <details>
        <summary className="cursor-pointer text-sm">View and edit {skill.name}</summary>
        <div className="mt-3 space-y-3">
          <Input
            aria-label={`${skill.name} name`}
            value={name}
            onChange={(e) => setName(e.target.value)}
            disabled={disabled}
          />
          <label className="flex items-center gap-2 text-sm">
            <Checkbox
              checked={enabled}
              disabled={disabled}
              onCheckedChange={(v) => setEnabled(v === true)}
            />
            Enable {skill.name}
          </label>
          <fieldset className="min-w-0 space-y-2">
            <legend className="text-sm">Agent assignments</legend>
            {AGENTS.map((a) => (
              <label key={a.id} className="flex items-center gap-2 text-xs">
                <Checkbox
                  checked={agents.includes(a.id)}
                  disabled={disabled || a.id === 1}
                  onCheckedChange={(v) =>
                    setAgents(v === true ? [...agents, a.id] : agents.filter((id) => id !== a.id))
                  }
                />
                {a.name}
              </label>
            ))}
          </fieldset>
          <Textarea
            aria-label={`${skill.name} instructions`}
            value={instructions}
            onChange={(e) => setInstructions(e.target.value)}
            rows={10}
            maxLength={20000}
            disabled={disabled}
          />
          <Textarea
            aria-label={`${skill.name} output sections`}
            value={sections}
            onChange={(e) => setSections(e.target.value)}
            disabled={disabled}
          />
          <Textarea
            aria-label={`${skill.name} acceptance criteria`}
            value={criteria}
            onChange={(e) => setCriteria(e.target.value)}
            disabled={disabled}
          />
          <Input
            aria-label={`${skill.name} change reason`}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            disabled={disabled}
            maxLength={2000}
          />
          {error && <p role="alert">{error}</p>}
          <Button
            className="h-auto min-h-9 max-w-full whitespace-normal"
            disabled={disabled || !reason.trim()}
            onClick={() => {
              const parsed = skillSaveInput.safeParse({
                ...skill,
                name,
                instructions,
                enabled,
                agents,
                sections: sections.split("\n").filter(Boolean),
                criteria: criteria.split("\n").filter(Boolean),
                reason,
              });
              if (!parsed.success) {
                setError(parsed.error.issues[0]?.message ?? "Check skill revision.");
                return;
              }
              setError("");
              save(parsed.data);
            }}
          >
            Save {skill.name} revision
          </Button>
        </div>
      </details>
      <details>
        <summary className="cursor-pointer text-xs">Original {skill.name} instructions</summary>
        <p className="mt-2 text-xs text-muted-foreground">
          Read-only original. Saving edits creates a separate revision; the original never changes.
        </p>
        <pre className="mt-3 whitespace-pre-wrap break-words text-xs">{original}</pre>
      </details>
    </article>
  );
}
