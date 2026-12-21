import { useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useSocialIdentity } from "@/lib/social/identity";
import { getAdminFavicon, resetAdminFavicon, saveAdminFavicon } from "@/lib/favicon.functions";
import {
  FAVICON_SIZE,
  FAVICON_SOURCE_MAX_BYTES,
  bytesToBase64,
  faviconHref,
  faviconSourceKind,
  unsafeSvg,
  validateFaviconPng,
} from "@/lib/favicon";

/** Turns a PNG, ICO or SVG into a 48×48 PNG in the browser; the original file is never uploaded. */
async function toFaviconPng(file: File): Promise<Uint8Array | string> {
  if (file.size < 1 || file.size > FAVICON_SOURCE_MAX_BYTES)
    return "Choose a favicon file smaller than 512 KB.";
  const source = new Uint8Array(await file.arrayBuffer());
  const kind = faviconSourceKind(file.name, source);
  if (!kind) return "Choose a PNG, ICO or SVG file.";
  if (kind === "svg" && unsafeSvg(new TextDecoder().decode(source)))
    return "This SVG contains scripts or external content and cannot be used.";
  const type = kind === "svg" ? "image/svg+xml" : kind === "ico" ? "image/x-icon" : "image/png";
  const url = URL.createObjectURL(new Blob([source], { type }));
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const { naturalWidth: width, naturalHeight: height } = image;
    if (kind !== "svg" && (!width || !height)) return "This image could not be read.";
    if (width && height && width !== height)
      return "Choose a square image, ideally 32×32 or 48×48 pixels.";
    if (kind !== "svg" && (width < 16 || width > 1024))
      return "Choose an image between 16 and 1024 pixels wide.";
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = FAVICON_SIZE;
    const context = canvas.getContext("2d");
    if (!context) return "This browser cannot prepare the favicon.";
    context.drawImage(image, 0, 0, FAVICON_SIZE, FAVICON_SIZE);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
    if (!blob) return "This image could not be converted safely.";
    const png = new Uint8Array(await blob.arrayBuffer());
    return validateFaviconPng(png) ?? png;
  } catch {
    return "This image could not be read or converted safely.";
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function FaviconSettings() {
  const identity = useSocialIdentity();
  const router = useRouter();
  const load = useServerFn(getAdminFavicon);
  const save = useServerFn(saveAdminFavicon);
  const reset = useServerFn(resetAdminFavicon);
  const current = useRef(identity);
  current.current = identity;
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ text: string; error: boolean } | null>(null);
  const query = useQuery({
    queryKey: ["admin", "favicon", identity.id, identity.revision],
    queryFn: () => load(),
    enabled: !!identity.id,
    retry: false,
  });

  /** Saves the chosen file straight away, or restores the default when no file is given. */
  async function update(file?: File) {
    const started = identity;
    const same = () =>
      current.current.id === started.id && current.current.revision === started.revision;
    setBusy(true);
    setNote(null);
    try {
      if (file) {
        const png = await toFaviconPng(file);
        if (!same()) return;
        if (typeof png === "string") {
          setNote({ text: png, error: true });
          return;
        }
        await save({ data: { png: bytesToBase64(png) } });
      } else await reset();
      if (!same()) return;
      setNote({ text: file ? "Favicon saved." : "Default favicon restored.", error: false });
      await Promise.all([query.refetch(), router.invalidate()]);
    } catch (error) {
      if (same())
        setNote({
          text:
            error instanceof Error && /favicon/i.test(error.message)
              ? error.message
              : "The favicon could not be updated. Please retry.",
          error: true,
        });
    } finally {
      if (same()) setBusy(false);
    }
  }

  if (!query.data)
    return query.isError ? (
      <p role="alert" className="rounded-lg border border-border p-5">
        Favicon settings could not be loaded.
      </p>
    ) : null;
  return (
    <article
      className="rounded-xl border border-border bg-card p-6"
      aria-labelledby="favicon-title"
    >
      <h2 id="favicon-title" className="text-xl font-extrabold">
        Favicon
      </h2>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <img src={faviconHref(query.data)} width={32} height={32} alt="Current favicon" />
        <Input
          type="file"
          aria-label="Change favicon"
          accept=".png,.ico,.svg,image/png,image/x-icon,image/vnd.microsoft.icon,image/svg+xml"
          className="max-w-xs"
          disabled={busy}
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) void update(file);
          }}
        />
        {query.data.custom && (
          <Button variant="ghost" size="sm" disabled={busy} onClick={() => void update()}>
            Use default
          </Button>
        )}
      </div>
      <p className="mt-2 text-xs text-muted-foreground">
        Square PNG, ICO or SVG, up to 512 KB. Separate from the website logo.
      </p>
      {note && (
        <p role={note.error ? "alert" : "status"} className="mt-3 text-sm">
          {note.text}
        </p>
      )}
    </article>
  );
}
