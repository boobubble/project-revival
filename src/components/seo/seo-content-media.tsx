import { useState } from "react";
import { ImagePlus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import type { SeoDocument, SeoMediaLink, SeoMediaPreview, SeoMediaRole } from "@/lib/seo/seo.types";
import type { SeoScope } from "./use-seo-action";
import { SeoMediaPickerDialog } from "./seo-media-library";

const roleLabels: Record<SeoMediaRole, string> = {
  hero: "Main image (top of page)",
  thumbnail: "Thumbnail (lists and cards)",
  og: "Share image (social previews)",
  body: "In the text",
};

/** Which images a page uses and how: role, page-specific description, decorative or not. */
export function SeoContentMedia({
  scope,
  document,
  media,
  onChange,
  onAddMedia,
}: {
  scope: SeoScope;
  document: SeoDocument;
  media: Record<string, SeoMediaPreview>;
  onChange: (links: SeoMediaLink[]) => void;
  onAddMedia: (media: SeoMediaPreview) => void;
}) {
  const [picking, setPicking] = useState(false);
  const links = document.media;
  const update = (index: number, patch: Partial<SeoMediaLink>) =>
    onChange(links.map((link, i) => (i === index ? { ...link, ...patch } : link)));
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">
          Every meaningful image needs a description. Decorative images are announced to nobody and
          keep an empty description.
        </p>
        <Button type="button" variant="outline" onClick={() => setPicking(true)}>
          <ImagePlus />
          Add image
        </Button>
      </div>
      {links.length === 0 ? (
        <div className="rounded-lg border bg-card p-6 text-center text-sm text-muted-foreground">
          This page uses no images yet.
        </div>
      ) : (
        <ul className="space-y-3">
          {links.map((link, index) => {
            const item = media[link.mediaId];
            const inherited = item?.altText ?? "";
            return (
              <li
                key={`${link.mediaId}:${link.role}`}
                className="grid gap-3 rounded-lg border bg-card p-3 sm:grid-cols-[8rem_minmax(0,1fr)]"
              >
                {item?.previewUrl ? (
                  <img
                    src={item.previewUrl}
                    alt=""
                    width={item.width}
                    height={item.height}
                    loading="lazy"
                    className="aspect-video w-full rounded-md border object-cover"
                  />
                ) : (
                  <div className="flex aspect-video items-center justify-center rounded-md border text-xs text-muted-foreground">
                    No preview
                  </div>
                )}
                <div className="min-w-0 space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    {link.role === "body" ? (
                      <span className="text-sm font-medium">{roleLabels.body}</span>
                    ) : (
                      <Select
                        value={link.role}
                        onValueChange={(value) => {
                          const role = value as SeoMediaRole;
                          if (
                            !links.some(
                              (other, i) =>
                                i !== index &&
                                other.mediaId === link.mediaId &&
                                other.role === role,
                            )
                          )
                            update(index, { role });
                        }}
                      >
                        <SelectTrigger className="w-64" aria-label={`Role of image ${index + 1}`}>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {(["hero", "thumbnail", "og"] as const).map((role) => (
                            <SelectItem key={role} value={role}>
                              {roleLabels[role]}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    )}
                    {link.role !== "body" ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label={`Remove image ${index + 1}`}
                        onClick={() => onChange(links.filter((_, i) => i !== index))}
                      >
                        <Trash2 />
                      </Button>
                    ) : (
                      <span className="text-xs text-muted-foreground">
                        Remove it by deleting its section in Content.
                      </span>
                    )}
                  </div>
                  <label className="flex items-center gap-2 text-sm">
                    <Switch
                      checked={link.decorative}
                      onCheckedChange={(decorative) =>
                        update(index, {
                          decorative,
                          altOverride: decorative ? "" : link.altOverride,
                        })
                      }
                    />
                    Decorative (no description)
                  </label>
                  {!link.decorative ? (
                    <Input
                      aria-label={`Description of image ${index + 1} on this page`}
                      maxLength={300}
                      placeholder={
                        inherited
                          ? `Library description: ${inherited}`
                          : "Describe the image for this page"
                      }
                      value={link.altOverride}
                      onChange={(event) => update(index, { altOverride: event.target.value })}
                    />
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <SeoMediaPickerDialog
        scope={scope}
        open={picking}
        onClose={() => setPicking(false)}
        onPick={(picked) => {
          onAddMedia(picked);
          const free = (["hero", "thumbnail", "og"] as const).find(
            (role) => !links.some((l) => l.mediaId === picked.id && l.role === role),
          );
          if (free)
            onChange([
              ...links,
              {
                mediaId: picked.id,
                role: free,
                position: links.length,
                altOverride: "",
                decorative: false,
              },
            ]);
        }}
      />
    </div>
  );
}
