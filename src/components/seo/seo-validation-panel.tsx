import { hasBlockingIssues } from "@/lib/seo/seo.validation";
import type { SeoIssue } from "@/lib/seo/seo.types";
import { SeoIssueList, SeoPanel } from "./seo-ui";

/** Live check of the revision being edited, plus anything the server reported on submission. */
export function SeoValidationPanel({
  issues,
  serverIssues,
}: {
  issues: SeoIssue[];
  serverIssues: SeoIssue[] | null;
}) {
  const errors = issues.filter((issue) => issue.severity === "error").length;
  const warnings = issues.length - errors;
  return (
    <SeoPanel
      title="Checks"
      description={
        hasBlockingIssues(issues)
          ? `${errors} to fix before review${warnings ? `, ${warnings} suggestion${warnings === 1 ? "" : "s"}` : ""}`
          : warnings
            ? `Ready for review, with ${warnings} suggestion${warnings === 1 ? "" : "s"}`
            : "Ready for review"
      }
    >
      <SeoIssueList issues={issues} emptyText="Every check passes." />
      {serverIssues && serverIssues.length > 0 ? (
        <div className="mt-4 border-t pt-4">
          <p className="mb-2 text-xs font-semibold uppercase text-muted-foreground">
            Reported when submitting
          </p>
          <SeoIssueList issues={serverIssues} />
        </div>
      ) : null}
    </SeoPanel>
  );
}
