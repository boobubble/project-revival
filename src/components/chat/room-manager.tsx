import { Suspense, useRef, useState } from "react";
import { useSuspenseQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ArrowLeft, ArrowRight, Check, Pencil, RefreshCw, Search, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { getRoomDetails, manageRoom } from "@/lib/chat/room-management.functions";
import { roomActionSchema, type RoomActionDraft } from "@/lib/chat/room-contracts";
import { useSocialIdentity } from "@/lib/social/identity";

export function RoomManager({ roomId, onChanged }: { roomId: string; onChanged?: () => void }) {
  const [open, setOpen] = useState(false);
  const identity = useSocialIdentity();
  return (
    <>
      <Button variant="ghost" size="sm" onClick={() => setOpen(true)}>
        <Users />
        Room details
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[85dvh] max-w-xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Room details & members</DialogTitle>
            <DialogDescription>Yaarzo chatroom</DialogDescription>
          </DialogHeader>
          {identity.id ? (
            <Suspense fallback={<p role="status">Loading room…</p>}>
              <RoomManagerData
                key={`${identity.id}:${identity.revision}:${roomId}`}
                roomId={roomId}
                id={identity.id}
                revision={identity.revision}
                onChanged={onChanged}
              />
            </Suspense>
          ) : (
            <p>Sign in to view this roster.</p>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
function RoomManagerData({
  roomId,
  id,
  revision,
  onChanged,
}: {
  roomId: string;
  id: string;
  revision: number;
  onChanged: (() => void) | undefined;
}) {
  const load = useServerFn(getRoomDetails),
    change = useServerFn(manageRoom);
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(0),
    [editing, setEditing] = useState(false),
    [error, setError] = useState<string | null>(null),
    [busy, setBusy] = useState(false),
    [notice, setNotice] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<{
    action: "transfer" | "remove-member";
    userId: string;
    name: string;
  } | null>(null);
  const current = useSocialIdentity(),
    ref = useRef(current);
  ref.current = current;
  const client = useQueryClient();
  const keys = useRef(new Map<string, string>());
  const { data, refetch } = useSuspenseQuery({
    queryKey: ["room-details", id, revision, roomId, page, query],
    queryFn: () =>
      load({ data: { roomId, page, search: query } })
        .then((room) => ({ room, error: null }))
        .catch(() => ({
          room: null,
          error: "Room details could not be loaded. Check access and retry.",
        })),
    retry: false,
  });
  const room = data.room;
  async function run(value: RoomActionDraft) {
    if (busy) return;
    const checked = roomActionSchema.safeParse({ ...value, requestId: crypto.randomUUID() });
    if (!checked.success) {
      setError(checked.error.issues[0]?.message ?? "Check the room details.");
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    const signature = JSON.stringify(value),
      requestId = keys.current.get(signature) ?? crypto.randomUUID();
    keys.current.set(signature, requestId);
    try {
      const result = await change({ data: roomActionSchema.parse({ ...value, requestId }) });
      if (ref.current.id !== id || ref.current.revision !== revision) return;
      if (!result.ok) {
        setError(result.error);
        return;
      }
      keys.current.delete(signature);
      setEditing(false);
      setConfirm(null);
      setNotice("Room updated.");
      await client.invalidateQueries({ queryKey: ["room-details", id, revision, roomId] });
      if (ref.current.id === id && ref.current.revision === revision) onChanged?.();
    } catch {
      if (ref.current.id === id && ref.current.revision === revision)
        setError("The room change could not be saved.");
    } finally {
      if (ref.current.id === id && ref.current.revision === revision) setBusy(false);
    }
  }
  return (
    <div className="space-y-4">
      {data.error ? <p role="alert">{data.error}</p> : null}
      <form
        className="flex gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          setQuery(search.trim());
          setPage(0);
          setConfirm(null);
        }}
      >
        <Input
          aria-label="Search room members"
          placeholder="Search members…"
          maxLength={100}
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
        <Button variant="outline" size="icon" aria-label="Search members">
          <Search />
        </Button>
      </form>
      <Button
        variant="outline"
        size="sm"
        onClick={() => void refetch().catch(() => setError("Room details could not be refreshed."))}
      >
        <RefreshCw />
        Refresh
      </Button>
      {room ? (
        <>
          <h2 className="font-bold">{room.name}</h2>
          <p className="text-sm text-muted-foreground">{room.description}</p>
          <p className="text-xs text-primary">
            {room.visibility} · {room.topic}
          </p>
          {room.canManage ? (
            <Button variant="outline" size="sm" onClick={() => setEditing(!editing)}>
              <Pencil />
              Edit room
            </Button>
          ) : null}
          {editing ? (
            <form
              className="space-y-3"
              onSubmit={(e) => {
                e.preventDefault();
                const form = new FormData(e.currentTarget);
                void run({
                  action: "edit",
                  roomId,
                  name: String(form.get("name")),
                  description: String(form.get("description")),
                  topic: String(form.get("topic")),
                });
              }}
            >
              <Label htmlFor="edit-room-name">Name</Label>
              <Input
                id="edit-room-name"
                name="name"
                required
                minLength={2}
                maxLength={60}
                defaultValue={room.name}
              />
              <Label htmlFor="edit-room-description">Description</Label>
              <Textarea
                id="edit-room-description"
                name="description"
                maxLength={280}
                defaultValue={room.description ?? ""}
              />
              <Label htmlFor="edit-room-topic">Topic</Label>
              <Input
                id="edit-room-topic"
                name="topic"
                maxLength={160}
                defaultValue={room.topic ?? ""}
              />
              <Button disabled={busy}>
                <Check />
                Save room
              </Button>
            </form>
          ) : null}
          {!room.members.length ? (
            <p className="text-sm text-muted-foreground">No members match this search.</p>
          ) : null}
          <div className="divide-y divide-border">
            {room.members.map((member) => (
              <article key={member.userId} className="flex flex-wrap items-center gap-2 py-3">
                <div className="min-w-0 flex-1">
                  <p className="break-words text-sm font-semibold">{member.name}</p>
                  <p className="text-xs text-muted-foreground">{member.role}</p>
                </div>
                {room.canManage && member.role !== "owner" && member.userId !== id ? (
                  <>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={busy}
                      onClick={() =>
                        setConfirm({ action: "transfer", userId: member.userId, name: member.name })
                      }
                    >
                      Transfer ownership
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={busy}
                      onClick={() =>
                        setConfirm({
                          action: "remove-member",
                          userId: member.userId,
                          name: member.name,
                        })
                      }
                    >
                      Remove
                    </Button>
                  </>
                ) : null}
              </article>
            ))}
          </div>
          {confirm ? (
            <div className="space-y-2 border-t border-border pt-3">
              <p className="text-sm">
                {confirm.action === "transfer" ? "Transfer ownership to" : "Remove"} {confirm.name}?
              </p>
              <Button
                disabled={busy}
                onClick={() =>
                  void run({ action: confirm.action, roomId, targetUserId: confirm.userId })
                }
              >
                Confirm
              </Button>
              <Button variant="ghost" onClick={() => setConfirm(null)}>
                Cancel
              </Button>
            </div>
          ) : null}
          <div className="flex justify-between">
            <Button
              variant="outline"
              size="icon"
              aria-label="Previous members"
              disabled={!page}
              onClick={() => setPage((p) => p - 1)}
            >
              <ArrowLeft />
            </Button>
            <span className="text-xs">Page {page + 1}</span>
            <Button
              variant="outline"
              size="icon"
              aria-label="Next members"
              disabled={!room.hasMore}
              onClick={() => setPage((p) => p + 1)}
            >
              <ArrowRight />
            </Button>
          </div>
        </>
      ) : null}
      {error ? (
        <p role="alert" className="text-sm text-alert">
          {error}
        </p>
      ) : null}
      {notice ? (
        <p role="status" className="text-sm text-success">
          {notice}
        </p>
      ) : null}
    </div>
  );
}
