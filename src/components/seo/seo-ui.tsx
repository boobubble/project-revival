import type { ReactNode } from "react";
import { AlertTriangle, CircleAlert, CircleCheck } from "lucide-react";
import { AdminStatus } from "@/components/admin/admin-ui";
import { Label } from "@/components/ui/label";
import type { SeoContentType, SeoIssue, SeoStatus } from "@/lib/seo/seo.types";

const statusTone = {
  draft: "neutral",
  in_review: "warning",
  published: "success",
  archived: "danger",
} as const;
const statusText = {
  draft: "Draft",
  in_review: "In review",
  published: "Published",
  archived: "Archived",
} as const;

export function SeoStatusBadge({ status }: { status: SeoStatus }) {
  return <AdminStatus tone={statusTone[status]}>{statusText[status]}</AdminStatus>;
}

export function seoTypeLabel(type: SeoContentType): string {
  return type === "blog_post" ? "Blog post" : "Landing page";
}

export function formatSeoDate(value: string | null, withTime = false): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    ...(withTime ? { hour: "2-digit", minute: "2-digit" } : {}),
    timeZone: "UTC",
  });
}

export function SeoNotice({
  tone,
  children,
}: {
  tone: "error" | "success" | "info";
  children: ReactNode;
}) {
  const styles = {
    error: "border-alert/30 bg-alert/10 text-alert",
    success: "border-success/30 bg-success/10 text-success",
    info: "border-cyan/30 bg-cyan/10 text-foreground",
  };
  return (
    <p
      role={tone === "error" ? "alert" : "status"}
      className={`rounded-md border px-3 py-2 text-sm ${styles[tone]}`}
    >
      {children}
    </p>
  );
}

export function SeoField({
  label,
  htmlFor,
  hint,
  children,
}: {
  label: string;
  htmlFor: string;
  hint?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="min-w-0 space-y-1.5">
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
      {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

export function SeoIssueList({ issues, emptyText }: { issues: SeoIssue[]; emptyText?: string }) {
  if (issues.length === 0)
    return (
      <p className="flex items-center gap-2 text-sm text-success">
        <CircleCheck className="size-4 shrink-0" />
        {emptyText ?? "No problems found."}
      </p>
    );
  const sorted = [...issues].sort((a, b) =>
    a.severity === b.severity ? 0 : a.severity === "error" ? -1 : 1,
  );
  return (
    <ul className="space-y-2" aria-label="Validation results">
      {sorted.map((issue, i) => (
        <li
          key={`${issue.code}-${i}`}
          className="flex items-start gap-2 text-sm"
          data-severity={issue.severity}
        >
          {issue.severity === "error" ? (
            <CircleAlert className="mt-0.5 size-4 shrink-0 text-alert" aria-label="Must fix" />
          ) : (
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber" aria-label="Suggestion" />
          )}
          <span className="min-w-0">{issue.message}</span>
        </li>
      ))}
    </ul>
  );
}

export function SeoPanel({
  title,
  description,
  action,
  children,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="premium-panel rounded-lg border bg-card">
      <header className="flex flex-wrap items-start justify-between gap-3 border-b p-4">
        <div className="min-w-0">
          <h2 className="font-display text-base font-semibold">{title}</h2>
          {description ? <p className="mt-1 text-sm text-muted-foreground">{description}</p> : null}
        </div>
        {action}
      </header>
      <div className="p-4">{children}</div>
    </section>
  );
}
