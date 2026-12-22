import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { SEO_COUNTRIES, SEO_LANGUAGES, countryLabel, languageLabel } from "@/lib/seo/seo.constants";
import { completeSeoReview, getSeoReviewSchedule } from "@/lib/seo/seo.functions";
import type { SeoContentType } from "@/lib/seo/seo.types";
import { loadError, useSeoAction, type SeoScope } from "./use-seo-action";
import { formatSeoDate, SeoField, SeoNotice, seoTypeLabel } from "./seo-ui";

const inMonths = (months: number) => {
  const date = new Date();
  date.setUTCMonth(date.getUTCMonth() + months);
  return date.toISOString().slice(0, 10);
};

export function SeoReviewSchedule({
  scope,
  onOpen,
}: {
  scope: SeoScope;
  onOpen: (id: string) => void;
}) {
  const load = useServerFn(getSeoReviewSchedule);
  const complete = useServerFn(completeSeoReview);
  const action = useSeoAction();
  const [type, setType] = useState<SeoContentType | "all">("all");
  const [country, setCountry] = useState("all");
  const [language, setLanguage] = useState("all");
  const [before, setBefore] = useState("");
  const [next, setNext] = useState<Record<string, string>>({});
  const query = useQuery({
    queryKey: [...scope, "reviews", type, country, language, before],
    queryFn: () =>
      load({
        data: {
          contentType: type === "all" ? null : type,
          countryCode: country === "all" ? null : country,
          languageCode: language === "all" ? null : language,
          before: before ? new Date(`${before}T23:59:59Z`).toISOString() : null,
        },
      }),
    retry: false,
  });
  const today = new Date().toISOString();
  return (
    <div className="space-y-4">
      <SeoNotice tone="info">
        A review date is a reminder to re-read a published page. Nothing is rewritten or unpublished
        automatically when the date arrives.
      </SeoNotice>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <SeoField label="Type" htmlFor="seo-review-type">
          <Select value={type} onValueChange={(value) => setType(value as SeoContentType | "all")}>
            <SelectTrigger id="seo-review-type">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All types</SelectItem>
              <SelectItem value="landing_page">Landing pages</SelectItem>
              <SelectItem value="blog_post">Blog posts</SelectItem>
            </SelectContent>
          </Select>
        </SeoField>
        <SeoField label="Country" htmlFor="seo-review-country">
          <Select value={country} onValueChange={setCountry}>
            <SelectTrigger id="seo-review-country">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All countries</SelectItem>
              {SEO_COUNTRIES.map((c) => (
                <SelectItem key={c.code} value={c.code}>
                  {c.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </SeoField>
        <SeoField label="Language" htmlFor="seo-review-language">
          <Select value={language} onValueChange={setLanguage}>
            <SelectTrigger id="seo-review-language">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All languages</SelectItem>
              {SEO_LANGUAGES.map((l) => (
                <SelectItem key={l.code} value={l.code}>
                  {l.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </SeoField>
        <SeoField label="Due on or before" htmlFor="seo-review-before">
          <Input
            id="seo-review-before"
            type="date"
            value={before}
            onChange={(event) => setBefore(event.target.value)}
          />
        </SeoField>
      </div>
      {action.message ? (
        <SeoNotice tone={action.message.tone}>{action.message.text}</SeoNotice>
      ) : null}
      {query.isPending ? (
        <p role="status">Loading schedule…</p>
      ) : query.isError ? (
        <SeoNotice tone="error">{loadError(query.error)}</SeoNotice>
      ) : query.data.length === 0 ? (
        <div className="rounded-lg border bg-card p-8 text-center text-sm text-muted-foreground">
          No published pages match these filters.
        </div>
      ) : (
        <ul className="divide-y rounded-lg border bg-card">
          {query.data.map((row) => {
            const overdue = row.nextReviewAt !== null && row.nextReviewAt < today;
            const chosen = next[row.id] ?? inMonths(6);
            return (
              <li
                key={row.id}
                className="grid gap-3 p-4 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center"
              >
                <div className="min-w-0">
                  <p className="truncate font-medium">{row.title ?? row.slug}</p>
                  <p className="text-xs text-muted-foreground">
                    {seoTypeLabel(row.contentType)} · {languageLabel(row.languageCode)} ·{" "}
                    {countryLabel(row.countryCode)}
                  </p>
                  <p className={`text-xs ${overdue ? "text-alert" : "text-muted-foreground"}`}>
                    {overdue ? "Overdue since" : "Due"} {formatSeoDate(row.nextReviewAt)} · last
                    reviewed {formatSeoDate(row.lastReviewedAt)}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Input
                    type="date"
                    aria-label={`Next review date for ${row.title ?? row.slug}`}
                    className="w-40"
                    min={inMonths(0)}
                    value={chosen}
                    onChange={(event) => setNext({ ...next, [row.id]: event.target.value })}
                  />
                  <Button
                    size="sm"
                    disabled={action.busy || !chosen}
                    onClick={() =>
                      void action.run(
                        () =>
                          complete({
                            data: {
                              contentId: row.id,
                              nextReviewAt: new Date(`${chosen}T09:00:00Z`).toISOString(),
                            },
                          }),
                        "Review recorded.",
                      )
                    }
                  >
                    Mark reviewed
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => onOpen(row.id)}>
                    Open
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
