import { useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ArrowLeft, ArrowRight, Search, Upload } from "lucide-react";
import { AdminStatus } from "@/components/admin/admin-ui";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { SEO_MEDIA_MAX_BYTES } from "@/lib/seo/seo.constants";
import { listSeoMediaLibrary, uploadSeoMedia } from "@/lib/seo/seo.functions";
import type { SeoMediaPreview } from "@/lib/seo/seo.types";
import { loadError, useSeoAction, type SeoScope } from "./use-seo-action";
import { formatBytes, SeoMediaEditor } from "./seo-media-editor";
import { SeoField, SeoNotice } from "./seo-ui";

const ACCEPT = "image/jpeg,image/png,image/webp,image/avif";
const MAX_EDGE = 2400;

function toBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob((blob) => resolve(blob), type, quality));
}

/**
 * Decodes the chosen file in the browser (which proves it really is an image) and produces the
 * optimized copies. The server checks all of them again from their bytes before storing anything.
 */
export async function prepareSeoUpload(file: File): Promise<{ webp: Blob; avif: Blob | null }> {
  if (file.size > SEO_MEDIA_MAX_BYTES) throw new Error("The file is larger than 15 MB.");
  if (!ACCEPT.split(",").includes(file.type))
    throw new Error("Choose a JPEG, PNG, WebP or AVIF image. SVG files are not accepted.");
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error("This file could not be read as an image.");
  }
  const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext("2d");
  if (!context) throw new Error("This browser cannot prepare images.");
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const webp = await toBlob(canvas, "image/webp", 0.82);
  if (!webp || webp.type !== "image/webp")
    throw new Error(
      "This browser cannot create WebP images. Try a current version of Chrome, Edge or Firefox.",
    );
  const avif = await toBlob(canvas, "image/avif", 0.6);
  return { webp, avif: avif && avif.type === "image/avif" ? avif : null };
}

export function SeoMediaLibrary({
  scope,
  onPick,
}: {
  scope: SeoScope;
  onPick?: (media: SeoMediaPreview) => void;
}) {
  const load = useServerFn(listSeoMediaLibrary);
  const upload = useServerFn(uploadSeoMedia);
  const action = useSeoAction();
  const fileRef = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<"all" | "staged" | "published" | "archived">("all");
  const [unusedOnly, setUnusedOnly] = useState(false);
  const [page, setPage] = useState(0);
  const [altText, setAltText] = useState("");
  const [editing, setEditing] = useState<SeoMediaPreview | null>(null);
  const query = useQuery({
    queryKey: [...scope, "media", status, search, page],
    queryFn: () => load({ data: { search, status: status === "all" ? null : status, page } }),
    retry: false,
  });
  const rows = (query.data?.rows ?? []).filter((row) => !unusedOnly || row.usageCount === 0);

  async function submitUpload() {
    const file = fileRef.current?.files?.[0];
    if (!file) return action.setMessage({ tone: "error", text: "Choose an image file first." });
    let prepared: { webp: Blob; avif: Blob | null };
    try {
      prepared = await prepareSeoUpload(file);
    } catch (error) {
      return action.setMessage({
        tone: "error",
        text: error instanceof Error ? error.message : "This file could not be prepared.",
      });
    }
    const form = new FormData();
    form.set("original", file, "original");
    form.set("webp", prepared.webp, "image.webp");
    if (prepared.avif) form.set("avif", prepared.avif, "image.avif");
    form.set("altText", altText.trim());
    const result = await action.run(
      () => upload({ data: form }),
      "Image uploaded. It stays private until a page that uses it is published.",
    );
    if (result.ok) {
      setAltText("");
      if (fileRef.current) fileRef.current.value = "";
    }
    return undefined;
  }

  return (
    <div className="space-y-4">
      <form
        className="grid gap-3 rounded-lg border bg-card p-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] md:items-end"
        onSubmit={(event) => {
          event.preventDefault();
          void submitUpload();
        }}
      >
        <SeoField
          label="Image file"
          htmlFor="seo-media-file"
          hint="JPEG, PNG, WebP or AVIF, up to 15 MB. SVG is not accepted."
        >
          <Input id="seo-media-file" ref={fileRef} type="file" accept={ACCEPT} />
        </SeoField>
        <SeoField
          label="Description (ALT text)"
          htmlFor="seo-media-new-alt"
          hint="Can be completed later, before the page is sent for review."
        >
          <Input
            id="seo-media-new-alt"
            maxLength={300}
            value={altText}
            onChange={(event) => setAltText(event.target.value)}
          />
        </SeoField>
        <Button type="submit" disabled={action.busy}>
          <Upload />
          {action.busy ? "Uploading…" : "Upload"}
        </Button>
      </form>
      {action.message ? (
        <SeoNotice tone={action.message.tone}>{action.message.text}</SeoNotice>
      ) : null}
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
          aria-label="Search images"
          placeholder="Search descriptions, captions and credits…"
          maxLength={100}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
        />
        <Button type="submit" variant="outline" size="icon" aria-label="Search images">
          <Search />
        </Button>
        <Select
          value={status}
          onValueChange={(value) => {
            setStatus(value as typeof status);
            setPage(0);
          }}
        >
          <SelectTrigger className="w-40" aria-label="Filter images by state">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All states</SelectItem>
            <SelectItem value="staged">Staged</SelectItem>
            <SelectItem value="published">Published</SelectItem>
            <SelectItem value="archived">Archived</SelectItem>
          </SelectContent>
        </Select>
        <Button
          type="button"
          variant={unusedOnly ? "default" : "outline"}
          aria-pressed={unusedOnly}
          onClick={() => setUnusedOnly((value) => !value)}
        >
          Unused only
        </Button>
      </form>
      {query.isPending ? (
        <p role="status">Loading images…</p>
      ) : query.isError ? (
        <SeoNotice tone="error">{loadError(query.error)}</SeoNotice>
      ) : rows.length === 0 ? (
        <div className="rounded-lg border bg-card p-8 text-center text-sm text-muted-foreground">
          No images match.
        </div>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {rows.map((media) => (
            <li
              key={media.id}
              className="premium-panel flex flex-col overflow-hidden rounded-lg border bg-card"
            >
              {media.previewUrl ? (
                <img
                  src={media.previewUrl}
                  alt={media.altText}
                  width={media.width}
                  height={media.height}
                  loading="lazy"
                  className="aspect-video w-full object-cover"
                />
              ) : (
                <div className="flex aspect-video items-center justify-center text-xs text-muted-foreground">
                  Preview unavailable
                </div>
              )}
              <div className="flex flex-1 flex-col gap-2 p-3">
                <p className={`line-clamp-2 text-sm ${media.altText ? "" : "text-amber"}`}>
                  {media.altText || "No description yet"}
                </p>
                <p className="text-xs text-muted-foreground">
                  {media.width}×{media.height} · {formatBytes(media.fileSizeBytes)}
                </p>
                <div className="flex flex-wrap gap-1">
                  <AdminStatus
                    tone={
                      media.status === "published"
                        ? "success"
                        : media.status === "archived"
                          ? "danger"
                          : "neutral"
                    }
                  >
                    {media.status === "published"
                      ? "Published"
                      : media.status === "archived"
                        ? "Archived"
                        : "Staged"}
                  </AdminStatus>
                  <AdminStatus tone={media.usageCount === 0 ? "warning" : "info"}>
                    {media.usageCount === 0
                      ? "Unused"
                      : `${media.usageCount} page${media.usageCount === 1 ? "" : "s"}`}
                  </AdminStatus>
                </div>
                <div className="mt-auto flex flex-wrap gap-2 pt-1">
                  <Button size="sm" variant="outline" onClick={() => setEditing(media)}>
                    Details<span className="sr-only"> for {media.altText || "image"}</span>
                  </Button>
                  {onPick && media.status !== "archived" ? (
                    <Button size="sm" onClick={() => onPick(media)}>
                      Use this image
                    </Button>
                  ) : null}
                </div>
              </div>
            </li>
          ))}
        </ul>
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
      {editing ? (
        <SeoMediaEditor key={editing.id} media={editing} onClose={() => setEditing(null)} />
      ) : null}
    </div>
  );
}

export function SeoMediaPickerDialog({
  scope,
  open,
  onClose,
  onPick,
}: {
  scope: SeoScope;
  open: boolean;
  onClose: () => void;
  onPick: (media: SeoMediaPreview) => void;
}) {
  return (
    <Dialog
      open={open}
      onOpenChange={(value) => {
        if (!value) onClose();
      }}
    >
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-5xl">
        <DialogHeader>
          <DialogTitle>Choose an image</DialogTitle>
          <DialogDescription>Pick an image from the library or upload a new one.</DialogDescription>
        </DialogHeader>
        {open ? (
          <SeoMediaLibrary
            scope={scope}
            onPick={(media) => {
              onPick(media);
              onClose();
            }}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
