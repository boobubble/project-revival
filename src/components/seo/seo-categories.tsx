import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Pencil, Plus, Trash2 } from "lucide-react";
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
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { AdminStatus } from "@/components/admin/admin-ui";
import { slugify } from "@/lib/seo/seo.document";
import { deleteSeoCategory, listSeoCategories, saveSeoCategory } from "@/lib/seo/seo.functions";
import type { SeoCategory } from "@/lib/seo/seo.types";
import { loadError, useSeoAction, type SeoScope } from "./use-seo-action";
import { SeoField, SeoNotice } from "./seo-ui";

type Draft = {
  id: string | null;
  name: string;
  slug: string;
  description: string;
  parentId: string | null;
  enabled: boolean;
};
const blank: Draft = {
  id: null,
  name: "",
  slug: "",
  description: "",
  parentId: null,
  enabled: true,
};

/** Ids that may not become the parent of `id`: itself and everything beneath it. */
export function categoryDescendants(categories: SeoCategory[], id: string): Set<string> {
  const blocked = new Set([id]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const category of categories)
      if (category.parentId && blocked.has(category.parentId) && !blocked.has(category.id)) {
        blocked.add(category.id);
        grew = true;
      }
  }
  return blocked;
}

export function SeoCategories({ scope }: { scope: SeoScope }) {
  const load = useServerFn(listSeoCategories);
  const save = useServerFn(saveSeoCategory);
  const remove = useServerFn(deleteSeoCategory);
  const action = useSeoAction();
  const [draft, setDraft] = useState<Draft | null>(null);
  const query = useQuery({
    queryKey: [...scope, "categories"],
    queryFn: () => load(),
    retry: false,
  });
  if (query.isPending) return <p role="status">Loading categories…</p>;
  if (query.isError) return <SeoNotice tone="error">{loadError(query.error)}</SeoNotice>;
  const categories = query.data;
  const depth = (category: SeoCategory): number => {
    let level = 0;
    let parent = category.parentId;
    while (parent && level < 20) {
      level += 1;
      parent = categories.find((c) => c.id === parent)?.parentId ?? null;
    }
    return level;
  };
  const ordered: SeoCategory[] = [];
  const walk = (parentId: string | null) => {
    for (const category of categories.filter((c) => c.parentId === parentId)) {
      ordered.push(category);
      walk(category.id);
    }
  };
  walk(null);
  const blocked = draft?.id ? categoryDescendants(categories, draft.id) : new Set<string>();
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">
          Categories group blog posts and landing pages. Switching one off never removes its pages.
        </p>
        <Button
          onClick={() => {
            action.setMessage(null);
            setDraft(blank);
          }}
        >
          <Plus />
          New category
        </Button>
      </div>
      {action.message && !draft ? (
        <SeoNotice tone={action.message.tone}>{action.message.text}</SeoNotice>
      ) : null}
      {ordered.length === 0 ? (
        <div className="rounded-lg border bg-card p-8 text-center text-sm text-muted-foreground">
          No categories yet.
        </div>
      ) : (
        <ul className="divide-y rounded-lg border bg-card">
          {ordered.map((category) => (
            <li
              key={category.id}
              className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 p-3"
              style={{ paddingInlineStart: `${0.75 + depth(category) * 1.25}rem` }}
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2 font-medium">
                  <span className="truncate">{category.name}</span>
                  <AdminStatus tone={category.enabled ? "success" : "neutral"}>
                    {category.enabled ? "Enabled" : "Off"}
                  </AdminStatus>
                </div>
                <p className="truncate text-xs text-muted-foreground">
                  {category.slug} · {category.contentCount} page
                  {category.contentCount === 1 ? "" : "s"}
                </p>
              </div>
              <div className="flex gap-1">
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Edit ${category.name}`}
                  onClick={() => {
                    action.setMessage(null);
                    setDraft({
                      id: category.id,
                      name: category.name,
                      slug: category.slug,
                      description: category.description,
                      parentId: category.parentId,
                      enabled: category.enabled,
                    });
                  }}
                >
                  <Pencil />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Delete ${category.name}`}
                  disabled={action.busy}
                  onClick={() =>
                    void action.run(
                      () => remove({ data: { id: category.id } }),
                      "Category deleted.",
                    )
                  }
                >
                  <Trash2 />
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <Dialog
        open={draft !== null}
        onOpenChange={(open) => {
          if (!open) setDraft(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{draft?.id ? "Edit category" : "New category"}</DialogTitle>
            <DialogDescription>
              Lower-case web address, unique across all categories.
            </DialogDescription>
          </DialogHeader>
          {draft ? (
            <form
              className="space-y-4"
              onSubmit={(event) => {
                event.preventDefault();
                void action
                  .run(
                    () =>
                      save({
                        data: { ...draft, name: draft.name.trim(), slug: draft.slug.trim() },
                      }),
                    "Category saved.",
                  )
                  .then((result) => {
                    if (result.ok) setDraft(null);
                  });
              }}
            >
              <SeoField label="Name" htmlFor="seo-category-name">
                <Input
                  id="seo-category-name"
                  required
                  minLength={2}
                  maxLength={80}
                  value={draft.name}
                  onChange={(event) =>
                    setDraft({
                      ...draft,
                      name: event.target.value,
                      slug:
                        draft.id || draft.slug !== slugify(draft.name)
                          ? draft.slug
                          : slugify(event.target.value),
                    })
                  }
                />
              </SeoField>
              <SeoField label="Web address (slug)" htmlFor="seo-category-slug">
                <Input
                  id="seo-category-slug"
                  required
                  maxLength={80}
                  value={draft.slug}
                  onChange={(event) =>
                    setDraft({ ...draft, slug: event.target.value.toLowerCase() })
                  }
                />
              </SeoField>
              <SeoField label="Description" htmlFor="seo-category-description">
                <Textarea
                  id="seo-category-description"
                  maxLength={500}
                  value={draft.description}
                  onChange={(event) => setDraft({ ...draft, description: event.target.value })}
                />
              </SeoField>
              <SeoField
                label="Parent category"
                htmlFor="seo-category-parent"
                hint="A category cannot be placed inside itself or its own sub-categories."
              >
                <Select
                  value={draft.parentId ?? "none"}
                  onValueChange={(value) =>
                    setDraft({ ...draft, parentId: value === "none" ? null : value })
                  }
                >
                  <SelectTrigger id="seo-category-parent">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">No parent (top level)</SelectItem>
                    {categories
                      .filter((c) => !blocked.has(c.id))
                      .map((c) => (
                        <SelectItem key={c.id} value={c.id}>
                          {c.name}
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              </SeoField>
              <label className="flex items-center gap-3 text-sm">
                <Switch
                  checked={draft.enabled}
                  onCheckedChange={(enabled) => setDraft({ ...draft, enabled })}
                />
                Enabled
              </label>
              {action.message ? (
                <SeoNotice tone={action.message.tone}>{action.message.text}</SeoNotice>
              ) : null}
              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => setDraft(null)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={action.busy}>
                  Save category
                </Button>
              </div>
            </form>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
