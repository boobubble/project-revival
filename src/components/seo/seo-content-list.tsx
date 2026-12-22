import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ArrowLeft, ArrowRight, Plus, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { SEO_STATUSES, countryLabel, languageLabel, seoContentPath } from "@/lib/seo/seo.constants";
import { listSeoContents } from "@/lib/seo/seo.functions";
import type { SeoContentType, SeoStatus } from "@/lib/seo/seo.types";
import { loadError, type SeoScope } from "./use-seo-action";
import { formatSeoDate, SeoNotice, SeoStatusBadge, seoTypeLabel } from "./seo-ui";

export function SeoContentList({
  scope,
  contentType,
  onOpen,
  onCreate,
}: {
  scope: SeoScope;
  contentType: SeoContentType;
  onOpen: (id: string) => void;
  onCreate: () => void;
}) {
  const load = useServerFn(listSeoContents);
  const [draft, setDraft] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<SeoStatus | "all">("all");
  const [page, setPage] = useState(0);
  const query = useQuery({
    queryKey: [...scope, "list", contentType, status, search, page],
    queryFn: () =>
      load({
        data: {
          contentType,
          status: status === "all" ? null : status,
          search,
          languageCode: null,
          countryCode: null,
          page,
        },
      }),
    retry: false,
  });
  const label = seoTypeLabel(contentType).toLowerCase();
  return (
    <div className="space-y-4">
      <form
        className="flex flex-wrap gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          setSearch(draft.trim());
          setPage(0);
        }}
      >
        <Input
          className="min-w-0 flex-1 basis-48"
          aria-label={`Search ${label}s`}
          placeholder="Search by title or web address…"
          maxLength={100}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
        />
        <Button type="submit" variant="outline" size="icon" aria-label="Search">
          <Search />
        </Button>
        <Select
          value={status}
          onValueChange={(value) => {
            setStatus(value as SeoStatus | "all");
            setPage(0);
          }}
        >
          <SelectTrigger className="w-40" aria-label="Filter by status">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All statuses</SelectItem>
            {SEO_STATUSES.map((value) => (
              <SelectItem key={value} value={value}>
                {value === "in_review"
                  ? "In review"
                  : value.charAt(0).toUpperCase() + value.slice(1)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button type="button" onClick={onCreate}>
          <Plus />
          New {label}
        </Button>
      </form>
      {query.isPending ? (
        <p role="status">Loading…</p>
      ) : query.isError ? (
        <SeoNotice tone="error">{loadError(query.error)}</SeoNotice>
      ) : query.data.rows.length === 0 ? (
        <div className="rounded-lg border bg-card p-8 text-center">
          <p className="font-display font-semibold">No {label}s yet</p>
          <p className="mt-1 text-sm text-muted-foreground">
            {search || status !== "all"
              ? "Nothing matches these filters."
              : `Create the first ${label} to get started.`}
          </p>
        </div>
      ) : (
        <div className="rounded-lg border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Title</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Audience</TableHead>
                <TableHead>Revision</TableHead>
                <TableHead>Updated</TableHead>
                <TableHead className="text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {query.data.rows.map((row) => (
                <TableRow key={row.id}>
                  <TableCell className="max-w-72">
                    <p className="truncate font-medium">{row.title || "Untitled"}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {seoContentPath(row.contentType, row.slug)}
                      {row.noindex ? " · hidden from search" : ""}
                    </p>
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-wrap items-center gap-1">
                      <SeoStatusBadge status={row.status} />
                      {row.reviewRevisionId && row.status === "published" ? (
                        <span className="text-xs text-amber">update in review</span>
                      ) : null}
                    </div>
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground">
                    {languageLabel(row.languageCode)} · {countryLabel(row.countryCode)}
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground">
                    #{row.latestRevisionNumber}
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground">
                    {formatSeoDate(row.updatedAt)}
                  </TableCell>
                  <TableCell className="text-right">
                    <Button size="sm" variant="outline" onClick={() => onOpen(row.id)}>
                      Open<span className="sr-only"> {row.title || row.slug}</span>
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
      {query.data && (page > 0 || query.data.hasMore) ? (
        <div className="flex justify-end gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={page === 0}
            onClick={() => setPage((value) => value - 1)}
          >
            <ArrowLeft />
            Previous
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={!query.data.hasMore}
            onClick={() => setPage((value) => value + 1)}
          >
            Next
            <ArrowRight />
          </Button>
        </div>
      ) : null}
    </div>
  );
}
