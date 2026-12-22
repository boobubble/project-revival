import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { archiveSeoMedia, updateSeoMedia } from "@/lib/seo/seo.functions";
import type { SeoMediaPreview } from "@/lib/seo/seo.types";
import { useSeoAction } from "./use-seo-action";
import { SeoField, SeoNotice } from "./seo-ui";

export function formatBytes(bytes: number): string {
  return bytes >= 1024 * 1024
    ? `${(bytes / 1024 / 1024).toFixed(1)} MB`
    : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

/** Edits one image's description, caption and credit, and archives or restores it. */
export function SeoMediaEditor({
  media,
  onClose,
}: {
  media: SeoMediaPreview;
  onClose: () => void;
}) {
  const update = useServerFn(updateSeoMedia);
  const archive = useServerFn(archiveSeoMedia);
  const action = useSeoAction();
  const [altText, setAltText] = useState(media.altText);
  const [caption, setCaption] = useState(media.caption);
  const [attribution, setAttribution] = useState(media.attribution);
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Image details</DialogTitle>
          <DialogDescription>
            The description (ALT text) is stored separately from the file name and is what screen
            readers and search engines read.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 sm:grid-cols-[14rem_minmax(0,1fr)]">
          <div>
            {media.previewUrl ? (
              <img
                src={media.previewUrl}
                alt={media.altText}
                width={media.width}
                height={media.height}
                className="aspect-video w-full rounded-md border object-contain"
              />
            ) : (
              <div className="flex aspect-video items-center justify-center rounded-md border text-xs text-muted-foreground">
                Preview unavailable
              </div>
            )}
            <dl className="mt-3 space-y-1 text-xs text-muted-foreground">
              <div>
                <dt className="inline font-semibold">Original: </dt>
                <dd className="inline">
                  {media.mimeType.replace("image/", "").toUpperCase()}, {media.width}×{media.height}
                  , {formatBytes(media.fileSizeBytes)} (kept private)
                </dd>
              </div>
              <div>
                <dt className="inline font-semibold">Optimized copies: </dt>
                <dd className="inline">
                  WebP{media.avifPath ? " and AVIF" : " (AVIF not available from this browser)"}
                </dd>
              </div>
              <div>
                <dt className="inline font-semibold">State: </dt>
                <dd className="inline">
                  {media.status === "published"
                    ? "Published with a page"
                    : media.status === "archived"
                      ? "Archived"
                      : "Staged (not public)"}
                </dd>
              </div>
              <div>
                <dt className="inline font-semibold">Used by: </dt>
                <dd className="inline">
                  {media.usageCount} page{media.usageCount === 1 ? "" : "s"}
                </dd>
              </div>
            </dl>
          </div>
          <form
            className="space-y-3"
            onSubmit={(event) => {
              event.preventDefault();
              void action.run(
                () => update({ data: { id: media.id, altText, caption, attribution } }),
                "Image details saved.",
              );
            }}
          >
            <SeoField
              label="Description (ALT text)"
              htmlFor="seo-media-alt"
              hint="Describe what the image shows. Leave empty only for images that will always be decorative."
            >
              <Textarea
                id="seo-media-alt"
                maxLength={300}
                value={altText}
                onChange={(event) => setAltText(event.target.value)}
              />
            </SeoField>
            <SeoField label="Caption" htmlFor="seo-media-caption">
              <Input
                id="seo-media-caption"
                maxLength={500}
                value={caption}
                onChange={(event) => setCaption(event.target.value)}
              />
            </SeoField>
            <SeoField label="Credit / attribution" htmlFor="seo-media-attribution">
              <Input
                id="seo-media-attribution"
                maxLength={300}
                value={attribution}
                onChange={(event) => setAttribution(event.target.value)}
              />
            </SeoField>
            {action.message ? (
              <SeoNotice tone={action.message.tone}>{action.message.text}</SeoNotice>
            ) : null}
            <div className="flex flex-wrap justify-between gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={action.busy}
                onClick={() =>
                  void action
                    .run(
                      () =>
                        archive({ data: { id: media.id, archived: media.status !== "archived" } }),
                      media.status === "archived" ? "Image restored." : "Image archived.",
                    )
                    .then((result) => {
                      if (result.ok) onClose();
                    })
                }
              >
                {media.status === "archived" ? "Restore image" : "Archive image"}
              </Button>
              <Button type="submit" disabled={action.busy}>
                Save details
              </Button>
            </div>
          </form>
        </div>
      </DialogContent>
    </Dialog>
  );
}
