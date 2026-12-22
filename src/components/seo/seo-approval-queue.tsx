import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { AdminStatus } from "@/components/admin/admin-ui";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { countryLabel, languageLabel, seoContentPath } from "@/lib/seo/seo.constants";
import { compareSeoDocuments } from "@/lib/seo/seo.document";
import {
  decideSeoRevision,
  getSeoApprovalQueue,
  publishSeoRevision,
} from "@/lib/seo/seo.functions";
import { hasBlockingIssues } from "@/lib/seo/seo.validation";
import { loadError, useSeoAction, type SeoScope } from "./use-seo-action";
import { SeoChangeList } from "./seo-revision-history";
import { formatSeoDate, SeoIssueList, SeoNotice, SeoPanel, seoTypeLabel } from "./seo-ui";

/**
 * Review and publication of exact revisions. Every button sends the revision's id (and, to publish,
 * its checksum); the server alone decides whether that revision is approved.
 */
export function SeoApprovalQueue({
  scope,
  onOpen,
}: {
  scope: SeoScope;
  onOpen: (id: string) => void;
}) {
  const load = useServerFn(getSeoApprovalQueue);
  const decide = useServerFn(decideSeoRevision);
  const publish = useServerFn(publishSeoRevision);
  const action = useSeoAction();
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [meaningful, setMeaningful] = useState<Record<string, boolean>>({});
  const query = useQuery({ queryKey: [...scope, "queue"], queryFn: () => load(), retry: false });
  if (query.isPending) return <p role="status">Loading approval queue…</p>;
  if (query.isError) return <SeoNotice tone="error">{loadError(query.error)}</SeoNotice>;
  return (
    <div className="space-y-4">
      {action.message ? (
        <SeoNotice tone={action.message.tone}>{action.message.text}</SeoNotice>
      ) : null}
      {query.data.length === 0 ? (
        <div className="rounded-lg border bg-card p-8 text-center text-sm text-muted-foreground">
          No revisions are waiting for review.
        </div>
      ) : null}
      {query.data.map((item) => {
        const revisionId = item.revision.id;
        const note = notes[revisionId] ?? "";
        const approved = item.decision === "approved";
        const update = item.content.publishedRevisionId !== null;
        const blocked = hasBlockingIssues(item.issues);
        const ref = { contentId: item.content.id, revisionId };
        return (
          <SeoPanel
            key={revisionId}
            title={item.content.title || item.content.slug}
            description={`${seoTypeLabel(item.content.contentType)} · ${seoContentPath(item.content.contentType, item.content.slug)} · ${languageLabel(item.content.languageCode)} · ${countryLabel(item.content.countryCode)}`}
            action={
              <AdminStatus tone={approved ? "success" : "warning"}>
                {approved
                  ? "Approved — not published"
                  : item.decision === "revoked"
                    ? "Approval revoked"
                    : "Awaiting decision"}
              </AdminStatus>
            }
          >
            <div className="space-y-4" data-revision-id={revisionId}>
              <p className="text-sm text-muted-foreground">
                Revision {item.revision.revisionNumber} by{" "}
                {item.revision.createdByName ?? "Administrator"} ·{" "}
                {formatSeoDate(item.revision.createdAt, true)} UTC · fingerprint{" "}
                <code className="rounded bg-muted px-1">{item.revision.checksum.slice(0, 12)}</code>
                {item.revision.changeSummary ? ` · “${item.revision.changeSummary}”` : ""}
              </p>
              <details className="rounded-md border p-3">
                <summary className="cursor-pointer text-sm font-semibold">
                  {item.baseline
                    ? `Changes since published revision ${item.baseline.revisionNumber}`
                    : "Content of this first version"}
                </summary>
                <div className="mt-3">
                  <SeoChangeList
                    changes={compareSeoDocuments(item.baseline?.document ?? null, item.document)}
                  />
                </div>
              </details>
              <div>
                <p className="mb-2 text-xs font-semibold uppercase text-muted-foreground">Checks</p>
                <SeoIssueList issues={item.issues} emptyText="Every check passes." />
              </div>
              <Textarea
                aria-label={`Reviewer notes for ${item.content.title || item.content.slug}`}
                placeholder="Reviewer notes (required to reject or revoke)"
                maxLength={2000}
                value={note}
                onChange={(event) => setNotes({ ...notes, [revisionId]: event.target.value })}
              />
              <div className="flex flex-wrap items-center gap-2">
                {!approved ? (
                  <Button
                    disabled={action.busy || blocked}
                    title={blocked ? "Fix the listed problems first" : undefined}
                    onClick={() =>
                      void action.run(
                        () => decide({ data: { ...ref, decision: "approved", notes: note } }),
                        `Revision ${item.revision.revisionNumber} approved. It is not public until it is published.`,
                      )
                    }
                  >
                    Approve revision {item.revision.revisionNumber}
                  </Button>
                ) : (
                  <>
                    {update ? (
                      <label className="flex items-center gap-2 text-sm">
                        <Switch
                          checked={meaningful[revisionId] ?? true}
                          onCheckedChange={(value) =>
                            setMeaningful({ ...meaningful, [revisionId]: value })
                          }
                        />
                        Substantive update (changes the “updated” date)
                      </label>
                    ) : null}
                    <Button
                      disabled={action.busy}
                      onClick={() =>
                        void action.run(
                          () =>
                            publish({
                              data: {
                                ...ref,
                                checksum: item.revision.checksum,
                                meaningful: meaningful[revisionId] ?? true,
                              },
                            }),
                          `Revision ${item.revision.revisionNumber} is now published.`,
                        )
                      }
                    >
                      Publish revision {item.revision.revisionNumber}
                    </Button>
                    <Button
                      variant="outline"
                      disabled={action.busy}
                      onClick={() =>
                        void action.run(
                          () => decide({ data: { ...ref, decision: "revoked", notes: note } }),
                          "Approval revoked.",
                        )
                      }
                    >
                      Revoke approval
                    </Button>
                  </>
                )}
                <Button
                  variant="outline"
                  disabled={action.busy}
                  onClick={() =>
                    void action.run(
                      () => decide({ data: { ...ref, decision: "rejected", notes: note } }),
                      "Revision rejected and returned to draft.",
                    )
                  }
                >
                  Reject
                </Button>
                <Button variant="ghost" onClick={() => onOpen(item.content.id)}>
                  Open in editor
                </Button>
              </div>
            </div>
          </SeoPanel>
        );
      })}
    </div>
  );
}
