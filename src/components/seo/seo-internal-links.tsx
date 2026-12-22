import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { seoContentPath } from "@/lib/seo/seo.constants";
import { documentLinks, hrefPath, isInternalHref } from "@/lib/seo/seo.document";
import type {
  SeoContentType,
  SeoDocument,
  SeoRelation,
  SeoValidationIndex,
} from "@/lib/seo/seo.types";
import { SeoStatusBadge, seoTypeLabel } from "./seo-ui";

/** Related pages chosen by the writer, plus a read-only view of the links found in the text. */
export function SeoInternalLinks({
  contentId,
  contentType,
  document,
  index,
  onChange,
}: {
  contentId: string | null;
  contentType: SeoContentType;
  document: SeoDocument;
  index: SeoValidationIndex;
  onChange: (relations: SeoRelation[]) => void;
}) {
  const [choice, setChoice] = useState("");
  const related = document.relations.filter((r) => r.relationType === "related");
  const others = document.relations.filter((r) => r.relationType !== "related");
  const preferred = contentType === "landing_page" ? "blog_post" : "landing_page";
  const candidates = index.contents
    .filter(
      (c) =>
        c.id !== contentId &&
        c.status !== "archived" &&
        !related.some((r) => r.targetContentId === c.id),
    )
    .sort((a, b) => Number(b.contentType === preferred) - Number(a.contentType === preferred));
  const byPath = new Map(index.contents.map((c) => [seoContentPath(c.contentType, c.slug), c]));
  const inText = documentLinks(document).filter((link) => isInternalHref(link.href));
  const set = (next: SeoRelation[]) =>
    onChange([...next, ...others].map((r, position) => ({ ...r, position })));
  return (
    <div className="space-y-6">
      <section className="space-y-3">
        <h3 className="font-display text-sm font-semibold">
          {contentType === "landing_page"
            ? "Related blog posts and pages"
            : "Related landing pages and posts"}
        </h3>
        <p className="text-sm text-muted-foreground">
          Shown as cards after the text
          {contentType === "landing_page" ? ", before the main button" : ""}. Visitors only see
          pages that are published.
        </p>
        {related.length === 0 ? (
          <p className="rounded-lg border bg-card p-4 text-sm text-muted-foreground">
            No related pages chosen.
          </p>
        ) : (
          <ul className="divide-y rounded-lg border bg-card">
            {related.map((relation) => {
              const target = index.contents.find((c) => c.id === relation.targetContentId);
              return (
                <li
                  key={relation.targetContentId}
                  className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 p-3"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">
                      {target?.title ?? target?.slug ?? "Missing page"}
                    </p>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                      {target ? seoTypeLabel(target.contentType) : "No longer exists"}
                      {target ? <SeoStatusBadge status={target.status} /> : null}
                    </div>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={`Remove related page ${target?.title ?? ""}`}
                    onClick={() =>
                      set(related.filter((r) => r.targetContentId !== relation.targetContentId))
                    }
                  >
                    <Trash2 />
                  </Button>
                </li>
              );
            })}
          </ul>
        )}
        <div className="flex flex-wrap gap-2">
          <Select value={choice} onValueChange={setChoice}>
            <SelectTrigger className="min-w-0 flex-1 basis-64" aria-label="Page to relate">
              <SelectValue
                placeholder={candidates.length ? "Choose a page…" : "No other pages yet"}
              />
            </SelectTrigger>
            <SelectContent>
              {candidates.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {seoTypeLabel(c.contentType)}: {c.title || c.slug}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            type="button"
            variant="outline"
            disabled={!choice}
            onClick={() => {
              set([
                ...related,
                {
                  targetContentId: choice,
                  relationType: "related",
                  anchorText: "",
                  position: related.length,
                },
              ]);
              setChoice("");
            }}
          >
            <Plus />
            Add related page
          </Button>
        </div>
      </section>
      <section className="space-y-3">
        <h3 className="font-display text-sm font-semibold">Links inside the text</h3>
        <p className="text-sm text-muted-foreground">
          Found automatically from links written in the Content tab. A link to an unpublished page
          is shown to visitors as plain text.
        </p>
        {inText.length === 0 ? (
          <p className="rounded-lg border bg-card p-4 text-sm text-muted-foreground">
            The text has no links to other Yaarzo pages.
          </p>
        ) : (
          <ul className="divide-y rounded-lg border bg-card">
            {inText.map((link, i) => {
              const target = byPath.get(hrefPath(link.href));
              return (
                <li
                  key={`${link.href}-${i}`}
                  className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 p-3 text-sm"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium">“{link.text}”</p>
                    <p className="truncate text-xs text-muted-foreground">{link.href}</p>
                  </div>
                  {target ? (
                    <SeoStatusBadge status={target.status} />
                  ) : (
                    <span className="text-xs text-muted-foreground">App page or unknown</span>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
