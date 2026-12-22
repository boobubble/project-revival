import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { languageDirection, seoContentPath } from "@/lib/seo/seo.constants";
import {
  emptySeoDocument,
  normalizeSeoDocument,
  slugify,
  stableStringify,
} from "@/lib/seo/seo.document";
import {
  createSeoContent,
  getSeoContent,
  getSeoEditorContext,
  restoreSeoContent,
  saveSeoRevision,
  submitSeoRevision,
  unpublishSeoContent,
  updateSeoSettings,
} from "@/lib/seo/seo.functions";
import { hasBlockingIssues, validateSeoContent } from "@/lib/seo/seo.validation";
import type {
  SeoContentType,
  SeoDocument,
  SeoIssue,
  SeoMediaPreview,
  SeoRenderMedia,
  SeoSettings,
} from "@/lib/seo/seo.types";
import { loadError, useSeoAction, type SeoScope } from "./use-seo-action";
import { SeoArticle } from "./seo-article";
import { SeoBlockEditor } from "./seo-block-editor";
import { SeoContentMedia } from "./seo-content-media";
import { SeoInternalLinks } from "./seo-internal-links";
import { SeoMetadataEditor } from "./seo-metadata-editor";
import { SeoRevisionHistory } from "./seo-revision-history";
import { SeoValidationPanel } from "./seo-validation-panel";
import {
  formatSeoDate,
  SeoField,
  SeoNotice,
  SeoPanel,
  SeoStatusBadge,
  seoTypeLabel,
} from "./seo-ui";

export type SeoEditTarget =
  { mode: "new"; contentType: SeoContentType } | { mode: "edit"; id: string };

const defaultSettings: SeoSettings = {
  slug: "",
  languageCode: "en",
  countryCode: null,
  categoryId: null,
};

export function SeoContentEditor({
  scope,
  target,
  onClose,
  onCreated,
}: {
  scope: SeoScope;
  target: SeoEditTarget;
  onClose: () => void;
  onCreated: (id: string) => void;
}) {
  const loadContent = useServerFn(getSeoContent);
  const loadContext = useServerFn(getSeoEditorContext);
  const create = useServerFn(createSeoContent);
  const save = useServerFn(saveSeoRevision);
  const saveSettings = useServerFn(updateSeoSettings);
  const submit = useServerFn(submitSeoRevision);
  const unpublish = useServerFn(unpublishSeoContent);
  const restore = useServerFn(restoreSeoContent);
  const action = useSeoAction();
  const editId = target.mode === "edit" ? target.id : null;

  const existing = useQuery({
    queryKey: [...scope, "content", editId],
    queryFn: () => loadContent({ data: { id: editId ?? "" } }),
    enabled: editId !== null,
    retry: false,
  });
  const context = useQuery({
    queryKey: [...scope, "editor-context"],
    queryFn: () => loadContext(),
    enabled: editId === null,
    retry: false,
  });

  const [document, setDocument] = useState<SeoDocument>(emptySeoDocument);
  const [settings, setSettings] = useState<SeoSettings>(defaultSettings);
  const [summary, setSummary] = useState("");
  const [extraMedia, setExtraMedia] = useState<Record<string, SeoMediaPreview>>({});
  const [serverIssues, setServerIssues] = useState<SeoIssue[] | null>(null);
  const [confirm, setConfirm] = useState<"unpublish" | "archive" | null>(null);
  const [reason, setReason] = useState("");
  const [tab, setTab] = useState("content");

  const loaded = existing.data;
  const loadedKey = loaded ? `${loaded.latest.id}:${loaded.content.updatedAt}` : "new";
  useEffect(() => {
    if (!loaded) return;
    setDocument(loaded.document);
    setSettings({
      slug: loaded.content.slug,
      languageCode: loaded.content.languageCode,
      countryCode: loaded.content.countryCode,
      categoryId: loaded.content.categoryId,
    });
    setSummary("");
    setServerIssues(null);
    // Reset local edits only when a different saved revision arrives.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadedKey]);

  const contentType: SeoContentType =
    loaded?.content.contentType ?? (target.mode === "new" ? target.contentType : "landing_page");
  const baseIndex = loaded?.index ?? context.data?.index;
  const categories = loaded?.categories ?? context.data?.categories ?? [];
  const media = useMemo(() => {
    const map: Record<string, SeoMediaPreview> = {};
    for (const item of loaded?.media ?? []) map[item.id] = item;
    return { ...map, ...extraMedia };
  }, [loaded?.media, extraMedia]);
  const index = useMemo(() => {
    if (!baseIndex) return null;
    const known = new Set(baseIndex.media.map((m) => m.id));
    return {
      ...baseIndex,
      media: [
        ...baseIndex.media,
        ...Object.values(media)
          .filter((m) => !known.has(m.id))
          .map((m) => ({
            id: m.id,
            altText: m.altText,
            status: m.status,
            width: m.width,
            height: m.height,
          })),
      ],
    };
  }, [baseIndex, media]);
  const normalized = useMemo(
    () => (index ? normalizeSeoDocument(document, index.contents, editId) : document),
    [document, index, editId],
  );
  const issues = useMemo(
    () =>
      index
        ? validateSeoContent({
            contentId: editId,
            contentType,
            settings,
            document: normalized,
            index,
          })
        : [],
    [index, editId, contentType, settings, normalized],
  );

  if ((editId !== null && existing.isPending) || (editId === null && context.isPending))
    return <p role="status">Loading editor…</p>;
  if (existing.isError || context.isError || !index)
    return (
      <div className="space-y-3">
        <SeoNotice tone="error">{loadError(existing.error ?? context.error)}</SeoNotice>
        <Button variant="outline" onClick={onClose}>
          <ArrowLeft />
          Back
        </Button>
      </div>
    );

  const content = loaded?.content ?? null;
  const dirty = !loaded || stableStringify(normalized) !== stableStringify(loaded.document);
  const settingsDirty =
    content !== null &&
    (settings.slug !== content.slug ||
      settings.languageCode !== content.languageCode ||
      settings.countryCode !== content.countryCode ||
      settings.categoryId !== content.categoryId);
  const archived = content?.status === "archived";
  const inReview = content !== null && content.reviewRevisionId === loaded?.latest.id;
  const latestIsPublished = content !== null && content.publishedRevisionId === loaded?.latest.id;
  const canSubmit =
    content !== null &&
    !dirty &&
    !settingsDirty &&
    !archived &&
    !inReview &&
    !latestIsPublished &&
    !hasBlockingIssues(issues);

  const renderMedia: SeoRenderMedia[] = normalized.media.flatMap((link) => {
    const item = media[link.mediaId];
    if (!item?.previewUrl) return [];
    return [
      {
        id: item.id,
        role: link.role,
        position: link.position,
        decorative: link.decorative,
        alt: link.decorative ? "" : link.altOverride || item.altText,
        src: item.previewUrl,
        avifSrc: null,
        width: item.width,
        height: item.height,
        caption: item.caption,
        attribution: item.attribution,
      },
    ];
  });
  const renderLinks = normalized.relations.flatMap((relation) => {
    const t = index.contents.find((c) => c.id === relation.targetContentId);
    return t
      ? [
          {
            id: t.id,
            slug: t.slug,
            contentType: t.contentType,
            title: t.title ?? t.slug,
            summary: "",
            relationType: relation.relationType,
          },
        ]
      : [];
  });

  async function saveAll() {
    setServerIssues(null);
    if (!loaded || !content) {
      if (target.mode !== "new") return;
      const result = await action.run(
        () =>
          create({
            data: {
              contentType: target.contentType,
              slug: settings.slug.trim(),
              languageCode: settings.languageCode,
              countryCode: settings.countryCode,
              categoryId: settings.categoryId,
              document,
              changeSummary: summary.trim() || "First draft",
            },
          }),
        "Draft created.",
      );
      if (result.ok) onCreated(result.data.contentId);
      return;
    }
    if (settingsDirty) {
      const result = await action.run(
        () =>
          saveSettings({
            data: {
              contentId: content.id,
              slug: settings.slug.trim(),
              languageCode: settings.languageCode,
              countryCode: settings.countryCode,
              categoryId: settings.categoryId,
            },
          }),
        "Page settings saved.",
      );
      if (!result.ok) return;
    }
    if (dirty)
      await action.run(
        () =>
          save({
            data: {
              contentId: content.id,
              expectedRevisionNumber: loaded.latest.revisionNumber,
              document,
              changeSummary: summary.trim(),
            },
          }),
        `Revision ${loaded.latest.revisionNumber + 1} saved.`,
      );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button variant="ghost" onClick={onClose}>
          <ArrowLeft />
          Back to list
        </Button>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-muted-foreground">{seoTypeLabel(contentType)}</span>
          {content ? <SeoStatusBadge status={content.status} /> : <SeoStatusBadge status="draft" />}
          {loaded ? (
            <span className="text-muted-foreground">Revision {loaded.latest.revisionNumber}</span>
          ) : (
            <span className="text-muted-foreground">Not saved yet</span>
          )}
        </div>
      </div>
      {action.message ? (
        <SeoNotice tone={action.message.tone}>{action.message.text}</SeoNotice>
      ) : null}
      {archived ? (
        <SeoNotice tone="info">
          This page is archived and read-only. Restore it to edit again.
        </SeoNotice>
      ) : null}
      {inReview ? (
        <SeoNotice tone="info">
          Revision {loaded?.latest.revisionNumber} is in review. Saving any change creates a new
          revision and withdraws this one from review.
        </SeoNotice>
      ) : null}
      {content?.status === "published" && !latestIsPublished ? (
        <SeoNotice tone="info">
          Visitors still see the published revision. This newer revision goes live only after
          review, approval and publication.
        </SeoNotice>
      ) : null}
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="min-w-0">
          <Tabs value={tab} onValueChange={setTab}>
            <TabsList className="h-auto flex-wrap justify-start">
              <TabsTrigger value="content">Content</TabsTrigger>
              <TabsTrigger value="search">Search & sharing</TabsTrigger>
              <TabsTrigger value="images">Images</TabsTrigger>
              <TabsTrigger value="links">Links</TabsTrigger>
              <TabsTrigger value="preview">Preview</TabsTrigger>
              {loaded ? <TabsTrigger value="history">History</TabsTrigger> : null}
            </TabsList>
            <TabsContent value="content" className="space-y-4">
              <SeoField label="Title" htmlFor="seo-title">
                <Input
                  id="seo-title"
                  maxLength={200}
                  value={document.title}
                  onChange={(event) => {
                    const title = event.target.value;
                    if (!loaded && settings.slug === slugify(document.title))
                      setSettings({ ...settings, slug: slugify(title) });
                    setDocument({ ...document, title });
                  }}
                />
              </SeoField>
              <SeoField
                label="Main heading (H1)"
                htmlFor="seo-h1"
                hint="The single H1 of the page. Sections below start at H2."
              >
                <Input
                  id="seo-h1"
                  maxLength={200}
                  value={document.h1}
                  onChange={(event) => setDocument({ ...document, h1: event.target.value })}
                />
              </SeoField>
              <SeoField
                label="Summary"
                htmlFor="seo-summary"
                hint="Shown under the heading, in the blog list and on related-page cards."
              >
                <Textarea
                  id="seo-summary"
                  rows={2}
                  maxLength={500}
                  value={document.summary}
                  onChange={(event) => setDocument({ ...document, summary: event.target.value })}
                />
              </SeoField>
              {contentType === "blog_post" ? (
                <SeoField label="Author name" htmlFor="seo-author">
                  <Input
                    id="seo-author"
                    maxLength={120}
                    value={document.authorName}
                    onChange={(event) =>
                      setDocument({ ...document, authorName: event.target.value })
                    }
                  />
                </SeoField>
              ) : null}
              <div>
                <h3 className="mb-2 font-display text-sm font-semibold">Body</h3>
                <SeoBlockEditor
                  scope={scope}
                  blocks={document.blocks}
                  media={media}
                  onChange={(blocks) => setDocument({ ...document, blocks })}
                  onAddMedia={(item) =>
                    setExtraMedia((current) => ({ ...current, [item.id]: item }))
                  }
                />
              </div>
              <div className="grid gap-3 rounded-lg border bg-card p-3 sm:grid-cols-2">
                <SeoField
                  label="Main button wording"
                  htmlFor="seo-cta-label"
                  hint="Shown after related pages."
                >
                  <Input
                    id="seo-cta-label"
                    maxLength={80}
                    value={document.primaryCta.label}
                    onChange={(event) =>
                      setDocument({
                        ...document,
                        primaryCta: { ...document.primaryCta, label: event.target.value },
                      })
                    }
                  />
                </SeoField>
                <SeoField
                  label="Main button destination"
                  htmlFor="seo-cta-href"
                  hint="An existing Yaarzo page: /, /chatroom, /games, /blog or a page from this manager."
                >
                  <Input
                    id="seo-cta-href"
                    maxLength={300}
                    placeholder="/chatroom"
                    value={document.primaryCta.href}
                    onChange={(event) =>
                      setDocument({
                        ...document,
                        primaryCta: { ...document.primaryCta, href: event.target.value },
                      })
                    }
                  />
                </SeoField>
              </div>
            </TabsContent>
            <TabsContent value="search">
              <SeoMetadataEditor
                contentType={contentType}
                document={document}
                settings={settings}
                categories={categories}
                slugLocked={content?.originalPublishedAt != null}
                localeLocked={content?.status === "published"}
                onDocument={setDocument}
                onSettings={setSettings}
              />
            </TabsContent>
            <TabsContent value="images">
              <SeoContentMedia
                scope={scope}
                document={normalized}
                media={media}
                onChange={(links) => setDocument({ ...document, media: links })}
                onAddMedia={(item) => setExtraMedia((current) => ({ ...current, [item.id]: item }))}
              />
            </TabsContent>
            <TabsContent value="links">
              <SeoInternalLinks
                contentId={editId}
                contentType={contentType}
                document={normalized}
                index={index}
                onChange={(relations) => setDocument({ ...document, relations })}
              />
            </TabsContent>
            <TabsContent value="preview">
              <div className="rounded-lg border bg-background p-4 md:p-8">
                <SeoArticle
                  preview
                  data={{
                    contentType,
                    languageCode: settings.languageCode,
                    countryCode: settings.countryCode,
                    direction: languageDirection(settings.languageCode),
                    document: normalized,
                    media: renderMedia,
                    links: renderLinks,
                    publishedAt: content?.originalPublishedAt ?? null,
                    updatedAt: content?.lastMeaningfulUpdateAt ?? null,
                    category: null,
                  }}
                />
              </div>
            </TabsContent>
            {loaded && content ? (
              <TabsContent value="history">
                <SeoRevisionHistory
                  scope={scope}
                  contentId={content.id}
                  contentType={contentType}
                  languageCode={content.languageCode}
                  countryCode={content.countryCode}
                  archived={archived}
                  revisions={loaded.revisions}
                  approvals={loaded.approvals}
                  history={loaded.history}
                />
              </TabsContent>
            ) : null}
          </Tabs>
        </div>
        <aside className="space-y-5">
          <SeoPanel
            title="Save and review"
            description={
              content
                ? `${seoContentPath(contentType, content.slug)}`
                : "A draft is never visible to visitors."
            }
          >
            <div className="space-y-3">
              <SeoField
                label="What changed?"
                htmlFor="seo-change-summary"
                hint="Saved with the revision for reviewers."
              >
                <Input
                  id="seo-change-summary"
                  maxLength={500}
                  value={summary}
                  disabled={archived}
                  onChange={(event) => setSummary(event.target.value)}
                />
              </SeoField>
              <Button
                className="w-full"
                disabled={action.busy || archived || (!dirty && !settingsDirty)}
                onClick={() => void saveAll()}
              >
                {loaded ? "Save revision" : "Create draft"}
              </Button>
              {content && loaded ? (
                <Button
                  className="w-full"
                  variant="outline"
                  disabled={action.busy || !canSubmit}
                  onClick={() =>
                    void action
                      .run(
                        () =>
                          submit({ data: { contentId: content.id, revisionId: loaded.latest.id } }),
                        `Revision ${loaded.latest.revisionNumber} sent for review.`,
                      )
                      .then((result) => setServerIssues(result.ok ? null : (result.issues ?? null)))
                  }
                >
                  Submit revision {loaded.latest.revisionNumber} for review
                </Button>
              ) : null}
              {content && !canSubmit && !archived ? (
                <p className="text-xs text-muted-foreground">
                  {dirty || settingsDirty
                    ? "Save your changes before submitting."
                    : inReview
                      ? "This revision is already in review. Decisions are made in Approvals."
                      : latestIsPublished
                        ? "This revision is the published one."
                        : "Fix the problems listed under Checks to submit."}
                </p>
              ) : null}
              {content ? (
                <dl className="space-y-1 border-t pt-3 text-xs text-muted-foreground">
                  <div>
                    <dt className="inline font-semibold">First published: </dt>
                    <dd className="inline">{formatSeoDate(content.originalPublishedAt)}</dd>
                  </div>
                  <div>
                    <dt className="inline font-semibold">Last substantive update: </dt>
                    <dd className="inline">{formatSeoDate(content.lastMeaningfulUpdateAt)}</dd>
                  </div>
                  <div>
                    <dt className="inline font-semibold">Next review: </dt>
                    <dd className="inline">{formatSeoDate(content.nextReviewAt)}</dd>
                  </div>
                </dl>
              ) : null}
              {content ? (
                <div className="flex flex-wrap gap-2 border-t pt-3">
                  {content.status === "published" ? (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={action.busy}
                      onClick={() => {
                        setReason("");
                        setConfirm("unpublish");
                      }}
                    >
                      Unpublish
                    </Button>
                  ) : null}
                  {archived ? (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={action.busy}
                      onClick={() =>
                        void action.run(
                          () => restore({ data: { id: content.id } }),
                          "Page restored as a draft.",
                        )
                      }
                    >
                      Restore
                    </Button>
                  ) : (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={action.busy}
                      onClick={() => {
                        setReason("");
                        setConfirm("archive");
                      }}
                    >
                      Archive
                    </Button>
                  )}
                </div>
              ) : null}
            </div>
          </SeoPanel>
          <SeoValidationPanel issues={issues} serverIssues={serverIssues} />
        </aside>
      </div>
      <Dialog
        open={confirm !== null}
        onOpenChange={(open) => {
          if (!open) setConfirm(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {confirm === "archive" ? "Archive this page?" : "Unpublish this page?"}
            </DialogTitle>
            <DialogDescription>
              {confirm === "archive"
                ? "The page is removed from the site and the sitemap and becomes read-only. Its revisions and history are kept, and it can be restored as a draft."
                : "The page is removed from the site and the sitemap immediately and returns to draft. Its web address stays reserved for it."}
            </DialogDescription>
          </DialogHeader>
          <SeoField label="Reason (kept in the publishing history)" htmlFor="seo-unpublish-reason">
            <Input
              id="seo-unpublish-reason"
              maxLength={500}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
            />
          </SeoField>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setConfirm(null)}>
              Cancel
            </Button>
            <Button
              disabled={action.busy}
              onClick={() => {
                if (!content || !confirm) return;
                const chosen = confirm;
                void action
                  .run(
                    () =>
                      unpublish({
                        data: { contentId: content.id, action: chosen, reason: reason.trim() },
                      }),
                    chosen === "archive" ? "Page archived." : "Page unpublished.",
                  )
                  .then(() => setConfirm(null));
              }}
            >
              {confirm === "archive" ? "Archive page" : "Unpublish page"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
