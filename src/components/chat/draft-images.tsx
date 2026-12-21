import { useState } from "react";
import { Expand, FileText, Music, RotateCw, Trash2, Video, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { attachmentKind } from "@/lib/chat/attachments";
import type { DraftImage } from "@/hooks/use-attachment-queue";

export function DraftImages({
  images,
  remove,
  retry,
  retryAll,
  clear,
}: {
  images: DraftImage[];
  remove: (id: string) => void;
  retry: (id: string) => void;
  retryAll: () => void;
  clear: () => void;
}) {
  const [previewId, setPreviewId] = useState<string | null>(null);
  const preview = images.find((image) => image.id === previewId);
  const previewIsImage = preview ? attachmentKind(preview.file.type) === "image" : false;
  if (!images.length) return null;
  const readyCount = images.filter((image) => image.state === "ready").length;
  return (
    <>
      <div className="mx-auto mb-2 flex max-w-4xl flex-wrap items-center justify-between gap-2">
        <p role="status" className="text-xs text-muted-foreground">
          {images.length}/4 files · {readyCount} ready
        </p>
        <div className="flex gap-1">
          {images.some((image) => image.state === "failed") ? (
            <Button type="button" variant="ghost" size="sm" onClick={retryAll}>
              <RotateCw />
              Retry failed
            </Button>
          ) : null}
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Remove all draft files"
            title="Remove all files"
            onClick={clear}
          >
            <Trash2 />
          </Button>
        </div>
      </div>
      <div
        className="mx-auto mb-2 grid max-w-4xl grid-cols-2 gap-2 sm:grid-cols-4"
        aria-label="Draft files"
      >
        {images.map((image) => {
          const kind = attachmentKind(image.file.type);
          const Icon =
            kind === "video" ? Video : kind === "audio" ? Music : kind === "image" ? Expand : FileText;
          return (
            <article key={image.id} className="min-w-0 rounded-md border border-border p-2">
              <div className="relative overflow-hidden rounded-sm bg-secondary">
                {kind === "image" ? (
                  <div className="aspect-[4/3]">
                    <img
                      src={image.preview}
                      alt={image.file.name}
                      className="h-full w-full object-contain"
                    />
                  </div>
                ) : (
                  <div className="flex aspect-[4/3] flex-col items-center justify-center gap-1 p-2">
                    <Icon className="size-6 text-muted-foreground" aria-hidden />
                    <span className="w-full truncate text-center text-xs text-muted-foreground">
                      {image.file.name}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {Math.ceil(image.file.size / 1024)} KB
                    </span>
                  </div>
                )}
                <Button
                  type="button"
                  variant="secondary"
                  size="icon"
                  className="absolute bottom-1 right-1 size-6"
                  aria-label={`Preview ${image.file.name}`}
                  title="Preview file"
                  onClick={() => setPreviewId(image.id)}
                >
                  <Icon />
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="icon"
                  className="absolute right-1 top-1 size-6"
                  aria-label={`Remove ${image.file.name}`}
                  title="Remove file"
                  onClick={() => remove(image.id)}
                >
                  <X />
                </Button>
              </div>
              <p className="mt-1 truncate text-xs text-muted-foreground">{image.file.name}</p>
              <p role="status" className="text-xs text-muted-foreground">
                {image.state === "ready"
                  ? "Ready"
                  : image.state === "failed"
                    ? "Upload failed"
                    : image.state === "queued"
                      ? "Queued"
                      : "Uploading…"}
              </p>
              {image.error ? (
                <p role="alert" className="break-words text-xs text-alert">
                  {image.error}
                </p>
              ) : null}
              {image.state === "failed" ? (
                <Button type="button" variant="ghost" size="sm" onClick={() => retry(image.id)}>
                  <RotateCw />
                  Retry
                </Button>
              ) : null}
            </article>
          );
        })}
      </div>
      <Dialog
        open={!!preview}
        onOpenChange={(open) => {
          if (!open) setPreviewId(null);
        }}
      >
        <DialogContent className="max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="break-all">{preview?.file.name}</DialogTitle>
            <DialogDescription>
              {preview ? `${(preview.file.size / 1024).toFixed(1)} KB · ${preview.state}` : ""}
            </DialogDescription>
          </DialogHeader>
          {preview ? (
            previewIsImage ? (
              <img
                src={preview.preview}
                alt={preview.file.name}
                className="max-h-[60dvh] w-full object-contain"
              />
            ) : (
              <div className="flex flex-col gap-3 py-4">
                {attachmentKind(preview.file.type) === "video" ? (
                  <video src={preview.preview} controls preload="metadata" className="w-full rounded-md" />
                ) : attachmentKind(preview.file.type) === "audio" ? (
                  <audio src={preview.preview} controls className="w-full" />
                ) : (
                  <p className="text-sm text-muted-foreground">
                    No inline preview for this file type.
                  </p>
                )}
              </div>
            )
          ) : null}
        </DialogContent>
      </Dialog>
    </>
  );
}
