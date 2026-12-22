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
export async function toFaviconPng(file: File): Promise<Uint8Array | string> {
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
    if (kind !== "svg" && (Math.min(width, height) < 16 || Math.max(width, height) > 4096))
      return "Choose an image between 16 and 4096 pixels.";
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = FAVICON_SIZE;
    const context = canvas.getContext("2d");
    if (!context) return "This browser cannot prepare the favicon.";
    // A non-square image is fitted inside the square with transparent edges, never stretched.
    const scale = width && height ? FAVICON_SIZE / Math.max(width, height) : 1;
    const w = width && height ? width * scale : FAVICON_SIZE;
    const h = width && height ? height * scale : FAVICON_SIZE;
    context.drawImage(image, (FAVICON_SIZE - w) / 2, (FAVICON_SIZE - h) / 2, w, h);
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
  const [pending, setPending] = useState<{ png: Uint8Array; name: string } | null>(null);
  const query = useQuery({
    queryKey: ["admin", "favicon", identity.id, identity.revision],
    queryFn: () => load(),
    enabled: !!identity.id,
    retry: false,
  });

  const same = (started: typeof identity) =>
    current.current.id === started.id && current.current.revision === started.revision;

  /** Prepares the chosen file and shows it; nothing is saved until Save favicon is pressed. */
  async function choose(file: File) {
    const started = identity;
    setBusy(true);
    setNote(null);
    setPending(null);
    try {
      const png = await toFaviconPng(file);
      if (!same(started)) return;
      if (typeof png === "string") setNote({ text: png, error: true });
      else setPending({ png, name: file.name });
    } finally {
      if (same(started)) setBusy(false);
    }
  }

  /** Saves the prepared icon, or restores the default when none is given. */
  async function update(png?: Uint8Array) {
    const started = identity;
    setBusy(true);
    setNote(null);
    try {
      if (png) await save({ data: { png: bytesToBase64(png) } });
      else await reset();
      if (!same(started)) return;
      setPending(null);
      setNote({ text: png ? "Favicon saved." : "Default favicon restored.", error: false });
      await Promise.all([query.refetch(), router.invalidate()]);
    } catch (error) {
      if (same(started))
        setNote({
          text:
            error instanceof Error && /favicon/i.test(error.message)
              ? error.message
              : "The favicon could not be updated. Please retry.",
          error: true,
        });
    } finally {
      if (same(started)) setBusy(false);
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
        {pending && (
          <img
            src={`data:image/png;base64,${bytesToBase64(pending.png)}`}
            width={32}
            height={32}
            alt="New favicon preview"
            className="rounded-sm ring-2 ring-primary"
          />
        )}
        <Input
          type="file"
          aria-label="Choose favicon"
          accept=".png,.ico,.svg,image/png,image/x-icon,image/vnd.microsoft.icon,image/svg+xml"
          className="max-w-xs"
          disabled={busy}
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) void choose(file);
          }}
        />
        <Button disabled={!pending || busy} onClick={() => pending && void update(pending.png)}>
          Save favicon
        </Button>
        {pending && (
          <Button variant="outline" size="sm" disabled={busy} onClick={() => setPending(null)}>
            Cancel
          </Button>
        )}
        {query.data.custom && (
          <Button variant="ghost" size="sm" disabled={busy} onClick={() => void update()}>
            Use default
          </Button>
        )}
      </div>
      <p className="mt-2 text-xs text-muted-foreground">
        {pending
          ? `${pending.name} is ready. Press Save favicon to use it.`
          : "PNG, ICO or SVG, up to 512 KB; square works best. Choose a file, then press Save favicon."}{" "}
        Separate from the website logo.
      </p>
      {note && (
        <p role={note.error ? "alert" : "status"} className="mt-3 text-sm">
          {note.text}
        </p>
      )}
    </article>
  );
}
