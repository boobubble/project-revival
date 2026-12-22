import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { AdminStatus } from "@/components/admin/admin-ui";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { languageDirection } from "@/lib/seo/seo.constants";
import { compareSeoDocuments, type DocumentChange } from "@/lib/seo/seo.document";
import { getSeoRevision, rollbackSeoContent } from "@/lib/seo/seo.functions";
import type { SeoContentDetail, SeoContentType } from "@/lib/seo/seo.types";
import { useSeoAction, type SeoScope } from "./use-seo-action";
import { SeoArticle } from "./seo-article";
import { formatSeoDate, SeoNotice } from "./seo-ui";

export function SeoChangeList({ changes }: { changes: DocumentChange[] }) {
  if (changes.length === 0)
    return <p className="text-sm text-muted-foreground">These revisions are identical.</p>;
  return (
    <ul className="space-y-3" aria-label="Changes">
      {changes.map((change) => (
        <li key={change.field} className="rounded-md border p-3 text-sm">
          <p className="font-semibold">{change.field}</p>
          <p className="mt-1 whitespace-pre-wrap break-words text-alert">
            <span className="sr-only">Before: </span>− {change.before || "(empty)"}
          </p>
          <p className="mt-1 whitespace-pre-wrap break-words text-success">
            <span className="sr-only">After: </span>+ {change.after || "(empty)"}
          </p>
        </li>
      ))}
    </ul>
  );
}

type Props = {
  scope: SeoScope;
  contentId: string;
  contentType: SeoContentType;
  languageCode: string;
  countryCode: string | null;
  archived: boolean;
  revisions: SeoContentDetail["revisions"];
  approvals: SeoContentDetail["approvals"];
  history: Array<Omit<SeoContentDetail["history"][number], "details">>;
};

const actionText = {
  publish: "Published",
  unpublish: "Unpublished",
  archive: "Archived",
  restore: "Restored",
  rollback: "Rolled back",
} as const;

export function SeoRevisionHistory(props: Props) {
  const { scope, contentId, revisions } = props;
  const loadRevision = useServerFn(getSeoRevision);
  const rollback = useServerFn(rollbackSeoContent);
  const action = useSeoAction();
  const latest = revisions[0];
  const [fromId, setFromId] = useState(revisions[1]?.id ?? "");
  const [toId, setToId] = useState(latest?.id ?? "");
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const from = useQuery({
    queryKey: [...scope, "revision", fromId],
    queryFn: () => loadRevision({ data: { id: fromId } }),
    enabled: Boolean(fromId),
    retry: false,
  });
  const to = useQuery({
    queryKey: [...scope, "revision", toId],
    queryFn: () => loadRevision({ data: { id: toId } }),
    enabled: Boolean(toId),
    retry: false,
  });
  const preview = useQuery({
    queryKey: [...scope, "revision", previewId],
    queryFn: () => loadRevision({ data: { id: previewId ?? "" } }),
    enabled: previewId !== null,
    retry: false,
  });
  const confirming = revisions.find((r) => r.id === confirmId);
  if (!latest) return null;
  return (
    <div className="space-y-6">
      {action.message ? (
        <SeoNotice tone={action.message.tone}>{action.message.text}</SeoNotice>
      ) : null}
      <section className="space-y-3">
        <h3 className="font-display text-sm font-semibold">Revisions</h3>
        <ul className="divide-y rounded-lg border bg-card" aria-label="Revision history">
          {revisions.map((revision) => (
            <li
              key={revision.id}
              className="grid gap-2 p-3 md:grid-cols-[minmax(0,1fr)_auto] md:items-center"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-sm font-medium">
                  Revision {revision.revisionNumber}
                  {revision.isPublished ? (
                    <AdminStatus tone="success">Published</AdminStatus>
                  ) : null}
                  {revision.inReview ? <AdminStatus tone="warning">In review</AdminStatus> : null}
                  {revision.decision ? (
                    <AdminStatus tone={revision.decision === "approved" ? "success" : "danger"}>
                      {revision.decision.charAt(0).toUpperCase() + revision.decision.slice(1)}
                    </AdminStatus>
                  ) : null}
                </div>
                <p className="text-xs text-muted-foreground">
                  {revision.createdByName ?? "Administrator"} ·{" "}
                  {formatSeoDate(revision.createdAt, true)} UTC
                </p>
                <p className="truncate text-xs text-muted-foreground">
                  {revision.changeSummary || "No change summary"}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="outline" onClick={() => setPreviewId(revision.id)}>
                  Preview<span className="sr-only"> revision {revision.revisionNumber}</span>
                </Button>
                {revision.id !== latest.id && !props.archived ? (
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={action.busy}
                    onClick={() => setConfirmId(revision.id)}
                  >
                    Roll back<span className="sr-only"> to revision {revision.revisionNumber}</span>
                  </Button>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      </section>
      {revisions.length > 1 ? (
        <section className="space-y-3">
          <h3 className="font-display text-sm font-semibold">Compare revisions</h3>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <Select value={fromId} onValueChange={setFromId}>
              <SelectTrigger className="w-44" aria-label="Compare from revision">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {revisions.map((r) => (
                  <SelectItem key={r.id} value={r.id}>
                    Revision {r.revisionNumber}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <span>to</span>
            <Select value={toId} onValueChange={setToId}>
              <SelectTrigger className="w-44" aria-label="Compare to revision">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {revisions.map((r) => (
                  <SelectItem key={r.id} value={r.id}>
                    Revision {r.revisionNumber}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {from.data && to.data ? (
            <SeoChangeList changes={compareSeoDocuments(from.data.document, to.data.document)} />
          ) : from.isError || to.isError ? (
            <SeoNotice tone="error">The revisions could not be loaded.</SeoNotice>
          ) : (
            <p role="status" className="text-sm text-muted-foreground">
              Loading comparison…
            </p>
          )}
        </section>
      ) : null}
      <section className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-3">
          <h3 className="font-display text-sm font-semibold">Review decisions</h3>
          {props.approvals.length === 0 ? (
            <p className="text-sm text-muted-foreground">No decisions recorded.</p>
          ) : (
            <ul className="divide-y rounded-lg border bg-card">
              {props.approvals.map((approval) => (
                <li key={approval.id} className="p-3 text-sm">
                  <p className="font-medium">
                    Revision {approval.revisionNumber}: {approval.decision}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {approval.approverName ?? "Administrator"} ·{" "}
                    {formatSeoDate(approval.createdAt, true)} UTC
                  </p>
                  {approval.notes ? (
                    <p className="mt-1 text-muted-foreground">{approval.notes}</p>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="space-y-3">
          <h3 className="font-display text-sm font-semibold">Publishing history</h3>
          {props.history.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nothing has been published yet.</p>
          ) : (
            <ul className="divide-y rounded-lg border bg-card">
              {props.history.map((entry) => (
                <li key={entry.id} className="p-3 text-sm">
                  <p className="font-medium">
                    {actionText[entry.action]} · revision {entry.revisionNumber}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {entry.actorName ?? "Administrator"} · {formatSeoDate(entry.createdAt, true)}{" "}
                    UTC · {entry.previousStatus.replace("_", " ")} →{" "}
                    {entry.newStatus.replace("_", " ")}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
      <Dialog
        open={previewId !== null}
        onOpenChange={(open) => {
          if (!open) setPreviewId(null);
        }}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-4xl">
          <DialogHeader>
            <DialogTitle>Revision {preview.data?.revisionNumber ?? ""} preview</DialogTitle>
            <DialogDescription>
              How this saved revision reads. Images are not shown in history previews.
            </DialogDescription>
          </DialogHeader>
          {preview.data ? (
            <SeoArticle
              preview
              data={{
                contentType: props.contentType,
                languageCode: props.languageCode,
                countryCode: props.countryCode,
                direction: languageDirection(props.languageCode),
                document: preview.data.document,
                media: [],
                links: [],
                publishedAt: null,
                updatedAt: null,
                category: null,
              }}
            />
          ) : preview.isError ? (
            <SeoNotice tone="error">The revision could not be loaded.</SeoNotice>
          ) : (
            <p role="status">Loading…</p>
          )}
        </DialogContent>
      </Dialog>
      <Dialog
        open={confirming !== undefined}
        onOpenChange={(open) => {
          if (!open) setConfirmId(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Roll back to revision {confirming?.revisionNumber}?</DialogTitle>
            <DialogDescription>
              This creates a new revision with that older content. Nothing changes for visitors
              until the new revision is reviewed, approved and published.
            </DialogDescription>
          </DialogHeader>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setConfirmId(null)}>
              Cancel
            </Button>
            <Button
              disabled={action.busy}
              onClick={() => {
                if (!confirming) return;
                void action
                  .run(
                    () =>
                      rollback({
                        data: {
                          contentId,
                          revisionId: confirming.id,
                          expectedRevisionNumber: latest.revisionNumber,
                        },
                      }),
                    `Created a new revision from revision ${confirming.revisionNumber}. Submit it for review to publish it.`,
                  )
                  .then(() => setConfirmId(null));
              }}
            >
              Create rollback revision
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
