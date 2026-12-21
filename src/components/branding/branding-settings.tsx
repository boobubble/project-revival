import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ImagePlus, RotateCcw, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useSocialIdentity } from "@/lib/social/identity";
import { getBrandingAccess } from "@/lib/branding.functions";
import { validateLogo, LOGO_MAX_BYTES } from "@/lib/branding";
import { BrandLogo } from "./brand-logo";
import { FaviconSettings } from "./favicon-settings";

export function BrandingSettings() {
  const { id, revision } = useSocialIdentity();
  const access = useServerFn(getBrandingAccess);
  const query = useQuery({
    queryKey: ["admin", "branding", revision, id],
    queryFn: () => access(),
    enabled: !!id,
    retry: false,
  });
  return (
    <section className="space-y-5">
      <header>
        <p className="text-xs uppercase text-muted-foreground">Yaarzo Control Center</p>
        <h1 className="mt-1 text-2xl font-extrabold">Branding / Logo Settings</h1>
      </header>
      {id === undefined || (!!id && query.isPending) ? (
        <p role="status">Checking administrator access…</p>
      ) : !id ? (
        <div className="rounded-lg border border-border bg-card p-6">
          <ShieldCheck />
          <h2 className="mt-3 font-bold">Administrator sign-in required</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            Only authorized administrators can access logo settings.
          </p>
          <Button asChild className="mt-4">
            <Link to="/chatroom" search={{ account: "signin" }}>
              Open my account
            </Link>
          </Button>
        </div>
      ) : query.isError || !query.data?.canPreview ? (
        <p role="alert" className="rounded-lg border border-border p-5">
          Administrator access could not be verified. Logo controls are unavailable.
        </p>
      ) : (
        <>
          <p
            role="status"
            className="rounded-lg border border-primary/30 bg-primary/10 p-4 text-sm"
          >
            {query.data.message}
          </p>
          <LogoPreview key={`${revision}:${id}`} />
          <FaviconSettings key={`favicon:${revision}:${id}`} />
        </>
      )}
    </section>
  );
}

export function LogoPreview() {
  const [source, setSource] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const generation = useRef(0);
  useEffect(
    () => () => {
      generation.current++;
    },
    [],
  );
  useEffect(
    () => () => {
      if (source) URL.revokeObjectURL(source);
    },
    [source],
  );
  async function choose(file: File | undefined) {
    const current = ++generation.current;
    if (!file) return;
    setBusy(true);
    setNote(null);
    try {
      if (file.size > LOGO_MAX_BYTES) {
        setNote("Choose a logo smaller than 2 MiB.");
        return;
      }
      const error = validateLogo(
        file.type,
        file.size,
        new Uint8Array(await file.slice(0, 16).arrayBuffer()),
      );
      if (current !== generation.current) return;
      if (error) {
        setNote(error);
        return;
      }
      const url = URL.createObjectURL(file);
      const image = new Image();
      image.src = url;
      try {
        await image.decode();
      } catch {
        URL.revokeObjectURL(url);
        if (current === generation.current)
          setNote("This image could not be decoded. Choose a valid logo.");
        return;
      }
      if (current !== generation.current) {
        URL.revokeObjectURL(url);
        return;
      }
      if (
        !image.naturalWidth ||
        !image.naturalHeight ||
        image.naturalWidth * image.naturalHeight > 40_000_000
      ) {
        URL.revokeObjectURL(url);
        setNote("Choose an image with fewer than 40 million pixels.");
        return;
      }
      setSource(url);
      setName(file.name);
    } catch {
      if (current === generation.current) setNote("The file could not be read. Please try again.");
    } finally {
      if (current === generation.current) setBusy(false);
    }
  }
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <article className="rounded-xl border border-border bg-card p-6">
        <h2 className="font-bold">Currently active logo</h2>
        <div className="branding-preview-surface mt-4">
          <BrandLogo />
        </div>
        <p className="mt-3 text-xs text-muted-foreground">
          Your supplied glossy Yaarzo logo is the default. Replacement previews stay local until
          logo storage and settings are separately approved.
        </p>
        <h2 className="mt-7 font-bold">Choose a replacement</h2>
        <label htmlFor="brand-logo-file" className="mt-3 block text-sm text-muted-foreground">
          PNG, JPEG or WebP · maximum 2 MiB · local preview only
        </label>
        <Input
          id="brand-logo-file"
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="mt-2"
          onChange={(e) => {
            const file = e.target.files?.[0];
            void choose(file);
            e.target.value = "";
          }}
        />
        <div className="mt-4 flex flex-wrap gap-2">
          <Button disabled title="Logo storage and settings need separate approval">
            <ImagePlus size={16} />
            Save logo
          </Button>
          <Button disabled title="There is no persisted custom logo to remove">
            <RotateCcw size={16} />
            Restore default logo
          </Button>
          {source && (
            <Button
              variant="outline"
              onClick={() => {
                generation.current++;
                setSource(null);
                setName("");
                setNote(null);
                setBusy(false);
              }}
            >
              Clear preview
            </Button>
          )}
        </div>
        {busy && (
          <p role="status" className="mt-3 text-sm">
            Checking image…
          </p>
        )}
        {note && (
          <p role="alert" className="mt-3 text-sm text-alert">
            {note}
          </p>
        )}
      </article>
      <article className="rounded-xl border border-border bg-card p-6">
        <h2 className="font-bold">Unsaved logo preview</h2>
        <p className="mt-2 break-words text-xs text-muted-foreground">
          {name || "Choose a logo to preview desktop, mobile and compact sizes."}
        </p>
        <div className="branding-preview-surface mt-5">
          <BrandLogo source={source} />
        </div>
        <div className="branding-preview-surface branding-preview-mobile mt-4">
          <BrandLogo source={source} />
        </div>
        <div className="branding-preview-surface mt-4">
          <BrandLogo source={source} compact />
        </div>
        <p className="mt-4 text-xs text-muted-foreground">
          Aspect ratio is preserved. Previews never replace the active website logo; no file leaves
          this browser.
        </p>
      </article>
    </div>
  );
}
