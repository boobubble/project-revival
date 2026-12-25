import { Suspense, useRef, useState } from "react";
import { useSuspenseQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Link } from "@tanstack/react-router";
import { ArrowLeft, ArrowRight, Pencil, Plus, RefreshCw, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { useSocialIdentity } from "@/lib/social/identity";
import {
  catalogSectionSchema,
  catalogWriteSchema,
  type CatalogRecord,
} from "@/lib/social/admin-catalog";
import { loadAdminCatalog, saveAdminCatalog } from "@/lib/social/admin-catalog.functions";

export function AdminCatalog({ section, title }: { section: string; title: string }) {
  const { id, revision } = useSocialIdentity();
  return (
    <section className="space-y-5">
      <header>
        <p className="text-xs text-muted-foreground">Yaarzo Control Center</p>
        <h1 className="text-2xl font-bold">{title}</h1>
      </header>
      {id === undefined ? (
        <p role="status">Checking account…</p>
      ) : !id ? (
        <div className="py-8">
          <h2 className="font-bold">Administrator sign-in required</h2>
          <Button asChild className="mt-4">
            <Link to="/chatroom" search={{ account: "signin" }}>
              Open my account
            </Link>
          </Button>
        </div>
      ) : (
        <Suspense fallback={<p role="status">Loading records…</p>}>
          <CatalogData
            key={`${id}:${revision}:${section}`}
            section={section}
            id={id}
            revision={revision}
          />
        </Suspense>
      )}
    </section>
  );
}
function CatalogData({ section, id, revision }: { section: string; id: string; revision: number }) {
  const load = useServerFn(loadAdminCatalog),
    save = useServerFn(saveAdminCatalog);
  const client = useQueryClient(),
    identity = useSocialIdentity(),
    ref = useRef(identity);
  ref.current = identity;
  const [search, setSearch] = useState(""),
    [query, setQuery] = useState(""),
    [page, setPage] = useState(0),
    [editing, setEditing] = useState<CatalogRecord | null>(null),
    [open, setOpen] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState<string | null>(null),
    [notice, setNotice] = useState<string | null>(null);
  const keys = useRef(new Map<string, string>());
  const [filter, setFilter] = useState("all");
  const { data, refetch } = useSuspenseQuery({
    queryKey: ["admin-catalog", id, revision, section, query, page],
    queryFn: () =>
      load({ data: { section: catalogSectionSchema.parse(section), search: query, page } }).catch(
        () => ({
          ready: false,
          rows: [],
          hasMore: false,
          message: "Administrator access is required, or records are temporarily unavailable.",
        }),
      ),
    retry: false,
  });
  return (
    <>
      <form
        className="flex flex-wrap gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          setQuery(search);
          setPage(0);
        }}
      >
        <Input
          className="min-w-0 flex-1 basis-40"
          aria-label="Search catalog"
          value={search}
          maxLength={100}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search records…"
        />
        <Button variant="outline" size="icon" aria-label="Search">
          <Search />
        </Button>
        <Button
          type="button"
          variant="outline"
          size="icon"
          aria-label="Refresh"
          onClick={() => void refetch().catch(() => setError("Records could not be refreshed."))}
        >
          <RefreshCw />
        </Button>
        <Button
          type="button"
          disabled={!data.ready || busy}
          onClick={() => {
            setEditing(null);
            setOpen(true);
            setError(null);
          }}
        >
          <Plus />
          Add record
        </Button>
      </form>
      {data.ready ? (
        <Select value={filter} onValueChange={setFilter}>
          <SelectTrigger className="w-48" aria-label="Catalog filter">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All on this page</SelectItem>
            <SelectItem value="enabled">Enabled</SelectItem>
            <SelectItem value="disabled">Disabled</SelectItem>
          </SelectContent>
        </Select>
      ) : null}
      {error && !open ? (
        <p role="alert" className="text-sm text-alert">
          {error}
        </p>
      ) : null}
      {data.message ? (
        <p role="status" className="border-y border-border py-4 text-sm text-muted-foreground">
          {data.message}
        </p>
      ) : null}
      {notice ? (
        <p role="status" className="text-sm text-success">
          {notice}
        </p>
      ) : null}
      <div className="divide-y divide-border">
        {data.rows
          .filter((row) => filter === "all" || (filter === "enabled" ? row.enabled : !row.enabled))
          .map((row) => (
            <article key={row.id} className="flex items-start gap-3 py-4">
              <div className="min-w-0 flex-1">
                <h2 className="break-words font-semibold">{row.name}</h2>
                <p className="mt-2 whitespace-pre-wrap break-words text-sm text-muted-foreground">
                  {row.value}
                </p>
                <p className="mt-2 text-xs text-primary">
                  {row.enabled ? "Enabled" : "Disabled"} · Version {row.version}
                </p>
              </div>
              <Button
                variant="ghost"
                size="icon"
                aria-label={`Edit ${row.name}`}
                onClick={() => {
                  setEditing(row);
                  setOpen(true);
                  setError(null);
                }}
              >
                <Pencil />
              </Button>
            </article>
          ))}
      </div>
      {data.ready &&
      !data.rows.some(
        (row) => filter === "all" || (filter === "enabled" ? row.enabled : !row.enabled),
      ) ? (
        <p className="py-6 text-sm text-muted-foreground">No records found.</p>
      ) : null}
      <div className="flex justify-between">
        <Button variant="outline" disabled={!page} onClick={() => setPage((p) => p - 1)}>
          <ArrowLeft />
          Previous
        </Button>
        <span className="text-xs">Page {page + 1}</span>
        <Button variant="outline" disabled={!data.hasMore} onClick={() => setPage((p) => p + 1)}>
          Next
          <ArrowRight />
        </Button>
      </div>
      <Dialog
        open={open}
        onOpenChange={(value) => {
          if (!busy) setOpen(value);
        }}
      >
        <DialogContent className="max-h-[85dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editing ? "Edit record" : "Add record"}</DialogTitle>
            <DialogDescription>
              Saved configuration records only. A record does not activate bots, payments or new
              reward rules.
            </DialogDescription>
          </DialogHeader>
          <form
            key={editing?.id ?? "new"}
            className="space-y-3"
            onSubmit={async (e) => {
              e.preventDefault();
              if (busy) return;
              const form = new FormData(e.currentTarget);
              const draft = {
                section,
                name: String(form.get("name")),
                value: String(form.get("value")),
                enabled: form.get("enabled") === "on",
                expectedVersion: editing?.version ?? 0,
                ...(editing ? { id: editing.id } : {}),
              };
              const signature = JSON.stringify(draft),
                requestId = keys.current.get(signature) ?? crypto.randomUUID();
              keys.current.set(signature, requestId);
              const checked = catalogWriteSchema.safeParse({ ...draft, requestId });
              if (!checked.success) {
                setError(checked.error.issues[0]?.message ?? "Check this record.");
                return;
              }
              setBusy(true);
              setError(null);
              setNotice(null);
              try {
                const result = await save({ data: checked.data });
                if (ref.current.id !== id || ref.current.revision !== revision) return;
                if (!result.ok) {
                  setError(result.error);
                  return;
                }
                keys.current.delete(signature);
                setNotice("Record saved.");
                setOpen(false);
                await client.invalidateQueries({
                  queryKey: ["admin-catalog", id, revision, section],
                });
              } catch {
                if (ref.current.id === id && ref.current.revision === revision)
                  setError("The record could not be saved.");
              } finally {
                if (ref.current.id === id && ref.current.revision === revision) setBusy(false);
              }
            }}
          >
            <Label htmlFor="catalog-name">Name</Label>
            <Input
              id="catalog-name"
              name="name"
              required
              minLength={2}
              maxLength={100}
              defaultValue={editing?.name ?? ""}
            />
            <Label htmlFor="catalog-value">Value / content</Label>
            <Textarea
              id="catalog-value"
              name="value"
              rows={6}
              maxLength={5000}
              defaultValue={editing?.value ?? ""}
            />
            <div className="flex items-center justify-between">
              <Label htmlFor="catalog-enabled">Enabled</Label>
              <Switch
                id="catalog-enabled"
                name="enabled"
                defaultChecked={editing?.enabled ?? false}
              />
            </div>
            {!data.ready ? (
              <p className="text-sm text-muted-foreground">
                Saving is unavailable until this service is enabled.
              </p>
            ) : null}
            {error ? (
              <p role="alert" className="text-sm text-alert">
                {error}
              </p>
            ) : null}
            <Button disabled={!data.ready || busy}>{busy ? "Saving…" : "Save record"}</Button>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
