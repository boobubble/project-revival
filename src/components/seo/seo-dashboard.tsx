import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  CalendarClock,
  CircleAlert,
  FileText,
  Globe,
  Hourglass,
  Newspaper,
  PenLine,
  ShieldCheck,
} from "lucide-react";
import { AdminStatCard } from "@/components/admin/admin-ui";
import { Button } from "@/components/ui/button";
import { getSeoDashboard } from "@/lib/seo/seo.functions";
import { loadError, type SeoScope } from "./use-seo-action";
import { formatSeoDate, SeoNotice, SeoPanel, SeoStatusBadge, seoTypeLabel } from "./seo-ui";

export function SeoDashboard({ scope, onOpen }: { scope: SeoScope; onOpen: (id: string) => void }) {
  const load = useServerFn(getSeoDashboard);
  const query = useQuery({
    queryKey: [...scope, "dashboard"],
    queryFn: () => load(),
    retry: false,
  });
  if (query.isPending) return <p role="status">Loading overview…</p>;
  if (query.isError) return <SeoNotice tone="error">{loadError(query.error)}</SeoNotice>;
  const { counts, validation, upcoming, pending } = query.data;
  const live = "Live count";
  return (
    <div className="space-y-6">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <AdminStatCard
          label="Landing pages"
          value={String(counts.landingPages)}
          icon={<Globe className="size-4" />}
          note={live}
        />
        <AdminStatCard
          label="Blog posts"
          value={String(counts.blogPosts)}
          icon={<Newspaper className="size-4" />}
          tone="cyan"
          note={live}
        />
        <AdminStatCard
          label="Drafts"
          value={String(counts.draft)}
          icon={<PenLine className="size-4" />}
          tone="pink"
          note={live}
        />
        <AdminStatCard
          label="In review"
          value={String(counts.inReview)}
          icon={<Hourglass className="size-4" />}
          tone="amber"
          note={live}
        />
        <AdminStatCard
          label="Published"
          value={String(counts.published)}
          icon={<FileText className="size-4" />}
          tone="green"
          note={live}
        />
        <AdminStatCard
          label="Pending approvals"
          value={String(counts.pendingApprovals)}
          icon={<ShieldCheck className="size-4" />}
          tone="amber"
          note="Revisions waiting for a decision or publication"
        />
        <AdminStatCard
          label="Reviews due in 30 days"
          value={String(counts.upcomingReviews)}
          icon={<CalendarClock className="size-4" />}
          tone="cyan"
          note="Published pages only"
        />
        <AdminStatCard
          label="Pages with problems"
          value={String(validation.pagesWithErrors)}
          icon={<CircleAlert className="size-4" />}
          tone="pink"
          note={`${validation.pagesWithWarnings} more with suggestions only`}
        />
      </div>
      <div className="grid gap-6 xl:grid-cols-3">
        <SeoPanel
          title="Validation issues"
          description="Latest revision of every page that is not archived."
        >
          {validation.rows.length === 0 ? (
            <p className="text-sm text-muted-foreground">No problems found.</p>
          ) : (
            <ul className="divide-y">
              {validation.rows.map((row) => (
                <li
                  key={row.id}
                  className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 py-2"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{row.title}</p>
                    <p className="text-xs text-muted-foreground">
                      {seoTypeLabel(row.contentType)} · {row.errors} to fix · {row.warnings}{" "}
                      suggestion{row.warnings === 1 ? "" : "s"}
                    </p>
                  </div>
                  <Button size="sm" variant="outline" onClick={() => onOpen(row.id)}>
                    Open
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </SeoPanel>
        <SeoPanel title="Pending approvals" description="Exact revisions submitted for review.">
          {pending.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nothing is waiting for review.</p>
          ) : (
            <ul className="divide-y">
              {pending.map((row) => (
                <li
                  key={row.id}
                  className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 py-2"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{row.title}</p>
                    <p className="text-xs text-muted-foreground">
                      {seoTypeLabel(row.contentType)} · revision {row.revisionNumber} ·{" "}
                      {row.decision === "approved"
                        ? "approved, not yet published"
                        : "awaiting decision"}
                    </p>
                  </div>
                  <Button size="sm" variant="outline" onClick={() => onOpen(row.id)}>
                    Open
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </SeoPanel>
        <SeoPanel title="Upcoming reviews" description="Published pages due within 30 days.">
          {upcoming.length === 0 ? (
            <p className="text-sm text-muted-foreground">No reviews are due.</p>
          ) : (
            <ul className="divide-y">
              {upcoming.map((row) => (
                <li
                  key={row.id}
                  className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 py-2"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{row.title ?? row.slug}</p>
                    <p className="text-xs text-muted-foreground">
                      Due {formatSeoDate(row.nextReviewAt)}
                    </p>
                  </div>
                  <SeoStatusBadge status={row.status} />
                </li>
              ))}
            </ul>
          )}
        </SeoPanel>
      </div>
      <p className="text-xs text-muted-foreground">
        Image library: {counts.mediaTotal} image{counts.mediaTotal === 1 ? "" : "s"},{" "}
        {counts.mediaUnused} not used by any page.
      </p>
    </div>
  );
}
