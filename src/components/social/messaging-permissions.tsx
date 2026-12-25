import { useState } from "react";
import { getRouteApi } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useSocialIdentity } from "@/lib/social/identity";
import {
  loadMessagingPermissions,
  saveMessagingPermissions,
  loadMessagingHistory,
} from "@/lib/social/admin-messaging.functions";
import type { MessagingRow, MessagingChange } from "@/lib/social/admin-messaging";

const route = getRouteApi("/admin/messaging-permissions");
export function MessagingPermissions() {
  const identity = useSocialIdentity();
  const search = route.useSearch();
  const navigate = route.useNavigate();
  const load = useServerFn(loadMessagingPermissions);
  const save = useServerFn(saveMessagingPermissions);
  const history = useServerFn(loadMessagingHistory);
  const client = useQueryClient();
  const page = Math.max(0, Math.min(10000, Math.floor(Number(search.page) || 0)));
  const type = search.type === "user" || search.type === "guest" ? search.type : "all";
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const [notice, setNotice] = useState("");
  const [reason, setReason] = useState("");
  const [auditTarget, setAuditTarget] = useState<MessagingRow | null>(null);
  const [auditPage, setAuditPage] = useState(0);
  const query = useQuery({
    queryKey: ["admin-messaging", identity.id, identity.revision, search.q, type, page],
    enabled: !!identity.id,
    queryFn: () => load({ data: { search: search.q ?? "", type, page } }),
  });
  const audit = useQuery({
    queryKey: [
      "admin-messaging-history",
      identity.id,
      auditTarget?.target_id,
      auditTarget?.target_type,
      auditPage,
    ],
    enabled: !!identity.id && !!auditTarget,
    queryFn: () => {
      if (!auditTarget) throw new Error("Select an identity.");
      return history({
        data: {
          target_id: auditTarget.target_id,
          target_type: auditTarget.target_type,
          page: auditPage,
        },
      });
    },
  });
  const mutation = useMutation({
    mutationFn: (changes: MessagingChange[]) => save({ data: changes }),
    onSuccess: async (result) => {
      setNotice(
        result.ok
          ? "Messaging permissions saved. Account access and message history are unchanged."
          : result.error,
      );
      if (result.ok) {
        setSelected({});
        await Promise.all([
          client.invalidateQueries({ queryKey: ["admin-messaging"] }),
          client.invalidateQueries({ queryKey: ["admin-messaging-history"] }),
        ]);
      }
    },
    onError: () => setNotice("Permissions were not saved. Check administrator access and retry."),
  });
  const rows = query.data?.rows ?? [];
  const chosen = rows.filter((r) => selected[`${r.target_type}:${r.target_id}`]);
  const update = (targets: MessagingRow[], lobby?: boolean, dm?: boolean) => {
    setNotice("");
    mutation.mutate(
      targets.map((r) => ({
        target_type: r.target_type,
        target_id: r.target_id,
        version: r.version,
        lobby_allowed: lobby ?? r.lobby_allowed,
        dm_allowed: dm ?? r.dm_allowed,
        reason,
      })),
    );
  };
  return (
    <div className="space-y-5">
      <header>
        <p className="text-xs font-semibold uppercase text-muted-foreground">User Management</p>
        <h1 className="text-2xl font-extrabold">Messaging Permissions</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Lobby and direct messaging can be restricted independently, without suspending accounts or
          removing history.
        </p>
      </header>
      {!identity.id ? (
        <p role="status">
          {identity.id === undefined ? "Checking account…" : "Administrator sign-in required"}
        </p>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_12rem]">
            <Input
              aria-label="Search username or guest identity"
              value={search.q ?? ""}
              onChange={(e) => {
                setSelected({});
                void navigate({ search: { ...search, q: e.target.value, page: 0 }, replace: true });
              }}
            />
            <Select
              value={type}
              onValueChange={(value) => {
                setSelected({});
                void navigate({ search: { ...search, type: value, page: 0 }, replace: true });
              }}
            >
              <SelectTrigger aria-label="Identity type">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All identities</SelectItem>
                <SelectItem value="user">Registered users</SelectItem>
                <SelectItem value="guest">Guests</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <Input
            aria-label="Reason for permission change"
            placeholder="Reason for audit history (optional)"
            maxLength={500}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm text-muted-foreground">{chosen.length} selected</span>
            <Button
              disabled={!chosen.length || mutation.isPending}
              onClick={() => update(chosen, false, false)}
            >
              Restrict All Messaging
            </Button>
            <Button
              variant="outline"
              disabled={!chosen.length || mutation.isPending}
              onClick={() => update(chosen, true, true)}
            >
              Allow All Messaging
            </Button>
            <Button
              variant="ghost"
              disabled={query.isFetching || mutation.isPending}
              onClick={() => void query.refetch()}
            >
              Reload permissions
            </Button>
          </div>
          {notice ? (
            <p role="status" className="text-sm">
              {notice}
            </p>
          ) : null}
          {query.isPending ? (
            <p role="status">Loading permissions…</p>
          ) : query.isError ? (
            <p role="alert">
              Permissions could not be loaded. Check administrator access and reload.
            </p>
          ) : rows.length === 0 ? (
            <p>No matching identities.</p>
          ) : (
            <div className="space-y-3">
              {rows.map((row) => {
                const key = `${row.target_type}:${row.target_id}`;
                return (
                  <article
                    key={key}
                    aria-label={`Permissions for ${row.name}`}
                    className="rounded-lg border border-border bg-card p-4"
                  >
                    <div className="flex items-center gap-3">
                      <Checkbox
                        aria-label={`Select ${row.name}`}
                        checked={!!selected[key]}
                        disabled={mutation.isPending}
                        onCheckedChange={(v) =>
                          setSelected((old) => ({ ...old, [key]: v === true }))
                        }
                      />
                      {row.avatar_url ? (
                        <img
                          src={row.avatar_url}
                          alt=""
                          width={36}
                          height={36}
                          className="size-9 rounded-full"
                        />
                      ) : (
                        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-secondary text-primary">
                          {row.name.slice(0, 1)}
                        </span>
                      )}
                      <div className="min-w-0 flex-1">
                        <h2 className="truncate font-bold">{row.name}</h2>
                        <p className="break-all text-xs text-muted-foreground">
                          {row.target_type === "guest"
                            ? "Guest"
                            : `Registered · @${row.username ?? row.name}`}{" "}
                          · {row.target_id}
                        </p>
                      </div>
                    </div>
                    <div className="mt-4 flex flex-wrap items-center gap-4">
                      <label className="flex items-center gap-2 text-sm">
                        <Switch
                          aria-label={`Lobby Messaging for ${row.name}`}
                          checked={row.lobby_allowed}
                          disabled={mutation.isPending}
                          onCheckedChange={(value) => update([row], value)}
                        />
                        Lobby Messaging: {row.lobby_allowed ? "Allowed" : "Restricted"}
                      </label>
                      <label className="flex items-center gap-2 text-sm">
                        <Switch
                          aria-label={`Direct Messaging for ${row.name}`}
                          checked={row.dm_allowed}
                          disabled={mutation.isPending}
                          onCheckedChange={(value) => update([row], undefined, value)}
                        />
                        Direct Messaging: {row.dm_allowed ? "Allowed" : "Restricted"}
                      </label>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          setAuditTarget(row);
                          setAuditPage(0);
                        }}
                      >
                        View audit history for {row.name}
                      </Button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
          <div className="flex gap-3">
            <Button
              variant="outline"
              disabled={page === 0 || mutation.isPending}
              onClick={() => {
                setSelected({});
                void navigate({ search: { ...search, page: page - 1 } });
              }}
            >
              Previous identities
            </Button>
            <Button
              variant="outline"
              disabled={!query.data?.hasMore || mutation.isPending}
              onClick={() => {
                setSelected({});
                void navigate({ search: { ...search, page: page + 1 } });
              }}
            >
              Next identities
            </Button>
          </div>
          {auditTarget ? (
            <section
              aria-label="Permission audit history"
              className="space-y-3 rounded-lg border border-border p-4"
            >
              <h2 className="font-bold">Audit history · {auditTarget.name}</h2>
              {audit.isPending ? (
                <p role="status">Loading history…</p>
              ) : audit.isError ? (
                <p role="alert">Permission history could not be loaded.</p>
              ) : audit.data?.rows.length === 0 ? (
                <p>No permission changes recorded.</p>
              ) : (
                audit.data?.rows.map((r) => (
                  <p key={r.id} className="break-all text-sm">
                    {r.permission === "lobby" ? "Lobby" : "Direct"}:{" "}
                    {r.old_allowed ? "Allowed" : "Restricted"} →{" "}
                    {r.new_allowed ? "Allowed" : "Restricted"} · Administrator {r.admin_id} ·{" "}
                    {r.created_at}
                    {r.reason ? ` · ${r.reason}` : ""}
                  </p>
                ))
              )}
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  disabled={auditPage === 0}
                  onClick={() => setAuditPage((v) => v - 1)}
                >
                  Previous changes
                </Button>
                <Button
                  variant="outline"
                  disabled={!audit.data?.hasMore}
                  onClick={() => setAuditPage((v) => v + 1)}
                >
                  Next changes
                </Button>
                <Button variant="ghost" onClick={() => setAuditTarget(null)}>
                  Close history
                </Button>
              </div>
            </section>
          ) : null}
        </>
      )}
    </div>
  );
}
