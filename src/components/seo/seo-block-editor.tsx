import { useState } from "react";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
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
import { Textarea } from "@/components/ui/textarea";
import { newBlockId } from "@/lib/seo/seo.document";
import type { SeoBlock, SeoMediaPreview } from "@/lib/seo/seo.types";
import type { SeoScope } from "./use-seo-action";
import { SeoMediaPickerDialog } from "./seo-media-library";

const labels: Record<SeoBlock["type"], string> = {
  heading: "Heading",
  paragraph: "Paragraph",
  list: "List",
  quote: "Quote",
  image: "Image",
  faq: "Questions & answers",
};

function blank(type: Exclude<SeoBlock["type"], "image">): SeoBlock {
  const id = newBlockId();
  switch (type) {
    case "heading":
      return { id, type, level: 2, text: "" };
    case "paragraph":
      return { id, type, text: "" };
    case "list":
      return { id, type, ordered: false, items: [""] };
    case "quote":
      return { id, type, text: "", cite: "" };
    case "faq":
      return { id, type, items: [{ question: "", answer: "" }] };
  }
}

/** Structured body editor. Text supports **bold**, *italic* and [link text](/address or https://…). */
export function SeoBlockEditor({
  scope,
  blocks,
  media,
  onChange,
  onAddMedia,
}: {
  scope: SeoScope;
  blocks: SeoBlock[];
  media: Record<string, SeoMediaPreview>;
  onChange: (blocks: SeoBlock[]) => void;
  onAddMedia: (media: SeoMediaPreview) => void;
}) {
  const [picking, setPicking] = useState(false);
  const replace = (index: number, block: SeoBlock) =>
    onChange(blocks.map((b, i) => (i === index ? block : b)));
  const move = (index: number, by: number) => {
    const target = index + by;
    const current = blocks[index];
    const other = blocks[target];
    if (!current || !other) return;
    const next = [...blocks];
    next[index] = other;
    next[target] = current;
    onChange(next);
  };
  return (
    <div className="space-y-3">
      <p className="text-xs text-muted-foreground">
        Formatting: **bold**, *italic*, and links written as [descriptive words](/blog/another-post)
        or [words](https://example.com). Links to other Yaarzo pages are tracked automatically.
      </p>
      {blocks.length === 0 ? (
        <div className="rounded-lg border bg-card p-6 text-center text-sm text-muted-foreground">
          Add the first section below.
        </div>
      ) : null}
      <ol className="space-y-3">
        {blocks.map((block, index) => {
          const name = `Section ${index + 1}`;
          return (
            <li key={block.id} className="rounded-lg border bg-card p-3">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold uppercase text-muted-foreground">
                  {name} · {labels[block.type]}
                </span>
                <div className="flex gap-1">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={`Move ${name} up`}
                    disabled={index === 0}
                    onClick={() => move(index, -1)}
                  >
                    <ArrowUp />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={`Move ${name} down`}
                    disabled={index === blocks.length - 1}
                    onClick={() => move(index, 1)}
                  >
                    <ArrowDown />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={`Delete ${name}`}
                    onClick={() => onChange(blocks.filter((_, i) => i !== index))}
                  >
                    <Trash2 />
                  </Button>
                </div>
              </div>
              {block.type === "heading" ? (
                <div className="grid gap-2 sm:grid-cols-[7rem_minmax(0,1fr)]">
                  <Select
                    value={String(block.level)}
                    onValueChange={(value) =>
                      replace(index, { ...block, level: value === "3" ? 3 : value === "4" ? 4 : 2 })
                    }
                  >
                    <SelectTrigger aria-label={`${name} heading level`}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="2">H2</SelectItem>
                      <SelectItem value="3">H3</SelectItem>
                      <SelectItem value="4">H4</SelectItem>
                    </SelectContent>
                  </Select>
                  <Input
                    aria-label={`${name} heading text`}
                    maxLength={200}
                    value={block.text}
                    onChange={(event) => replace(index, { ...block, text: event.target.value })}
                  />
                </div>
              ) : null}
              {block.type === "paragraph" ? (
                <Textarea
                  aria-label={`${name} text`}
                  rows={5}
                  maxLength={6000}
                  value={block.text}
                  onChange={(event) => replace(index, { ...block, text: event.target.value })}
                />
              ) : null}
              {block.type === "quote" ? (
                <div className="space-y-2">
                  <Textarea
                    aria-label={`${name} quote`}
                    rows={3}
                    maxLength={2000}
                    value={block.text}
                    onChange={(event) => replace(index, { ...block, text: event.target.value })}
                  />
                  <Input
                    aria-label={`${name} quote source`}
                    placeholder="Who said it (optional)"
                    maxLength={200}
                    value={block.cite}
                    onChange={(event) => replace(index, { ...block, cite: event.target.value })}
                  />
                </div>
              ) : null}
              {block.type === "list" ? (
                <div className="space-y-2">
                  <label className="flex items-center gap-2 text-sm">
                    <Switch
                      checked={block.ordered}
                      onCheckedChange={(ordered) => replace(index, { ...block, ordered })}
                    />
                    Numbered list
                  </label>
                  <Textarea
                    aria-label={`${name} items, one per line`}
                    rows={Math.max(3, block.items.length)}
                    placeholder="One item per line"
                    value={block.items.join("\n")}
                    onChange={(event) =>
                      replace(index, {
                        ...block,
                        items: event.target.value
                          .split("\n")
                          .slice(0, 60)
                          .map((item) => item.slice(0, 1000)),
                      })
                    }
                  />
                </div>
              ) : null}
              {block.type === "faq" ? (
                <div className="space-y-3">
                  {block.items.map((item, i) => (
                    <div key={i} className="space-y-2 rounded-md border p-2">
                      <Input
                        aria-label={`${name} question ${i + 1}`}
                        placeholder="Question"
                        maxLength={300}
                        value={item.question}
                        onChange={(event) =>
                          replace(index, {
                            ...block,
                            items: block.items.map((x, j) =>
                              j === i ? { ...x, question: event.target.value } : x,
                            ),
                          })
                        }
                      />
                      <Textarea
                        aria-label={`${name} answer ${i + 1}`}
                        placeholder="Answer"
                        rows={3}
                        maxLength={3000}
                        value={item.answer}
                        onChange={(event) =>
                          replace(index, {
                            ...block,
                            items: block.items.map((x, j) =>
                              j === i ? { ...x, answer: event.target.value } : x,
                            ),
                          })
                        }
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() =>
                          replace(index, { ...block, items: block.items.filter((_, j) => j !== i) })
                        }
                      >
                        Remove question
                      </Button>
                    </div>
                  ))}
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={block.items.length >= 40}
                    onClick={() =>
                      replace(index, {
                        ...block,
                        items: [...block.items, { question: "", answer: "" }],
                      })
                    }
                  >
                    <Plus />
                    Add question
                  </Button>
                </div>
              ) : null}
              {block.type === "image" ? (
                <div className="grid gap-3 sm:grid-cols-[10rem_minmax(0,1fr)]">
                  {media[block.mediaId]?.previewUrl ? (
                    <img
                      src={media[block.mediaId]?.previewUrl ?? ""}
                      alt={media[block.mediaId]?.altText ?? ""}
                      loading="lazy"
                      className="aspect-video w-full rounded-md border object-cover"
                    />
                  ) : (
                    <div className="flex aspect-video items-center justify-center rounded-md border text-xs text-muted-foreground">
                      No preview
                    </div>
                  )}
                  <div className="space-y-2">
                    <Input
                      aria-label={`${name} caption`}
                      placeholder="Caption (optional)"
                      maxLength={500}
                      value={block.caption}
                      onChange={(event) =>
                        replace(index, { ...block, caption: event.target.value })
                      }
                    />
                    <p className="text-xs text-muted-foreground">
                      Set its description under Images.
                    </p>
                  </div>
                </div>
              ) : null}
            </li>
          );
        })}
      </ol>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Add a section">
        {(["heading", "paragraph", "list", "quote", "faq"] as const).map((type) => (
          <Button
            key={type}
            type="button"
            variant="outline"
            size="sm"
            disabled={blocks.length >= 200}
            onClick={() => onChange([...blocks, blank(type)])}
          >
            <Plus />
            {labels[type]}
          </Button>
        ))}
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={blocks.length >= 200}
          onClick={() => setPicking(true)}
        >
          <Plus />
          {labels.image}
        </Button>
      </div>
      <SeoMediaPickerDialog
        scope={scope}
        open={picking}
        onClose={() => setPicking(false)}
        onPick={(picked) => {
          onAddMedia(picked);
          onChange([
            ...blocks,
            { id: newBlockId(), type: "image", mediaId: picked.id, caption: "" },
          ]);
        }}
      />
    </div>
  );
}
