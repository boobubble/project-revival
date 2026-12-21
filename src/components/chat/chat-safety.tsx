import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { listChatSafety, resolveChatReport } from "@/lib/chat/chat.functions";
import { useChat } from "./chat-context";

type Safety = Awaited<ReturnType<typeof listChatSafety>>;
export function ChatSafety() {
  const { me, target } = useChat();
  const list = useServerFn(listChatSafety),
    resolve = useServerFn(resolveChatReport);
  const [open, setOpen] = useState(false),
    [loading, setLoading] = useState(false),
    [data, setData] = useState<Safety | null>(null),
    [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!open || me.kind !== "user") return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    list({ data: { roomId: target?.roomId ?? null } })
      .then((r) => {
        if (!cancelled) setData(r);
      })
      .catch(() => {
        if (!cancelled) setError("Safety records couldn't be loaded.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, me.kind, target?.roomId, list]);
  if (me.kind !== "user") return null;
  return (
    <>
      <Button
        variant="ghost"
        size="icon"
        aria-label="Reports and moderation history"
        title="Reports and moderation history"
        onClick={() => setOpen(true)}
        className="size-8 text-muted-foreground"
      >
        <ShieldCheck />
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[85dvh] max-w-[min(560px,calc(100vw-24px))] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Reports & moderation</DialogTitle>
            <DialogDescription>{target?.title ?? "Yaarzo"}</DialogDescription>
          </DialogHeader>
          {loading ? (
            <p role="status">Loading…</p>
          ) : (
            <>
              <h3 className="text-sm font-bold">{data?.isStaff ? "Reports" : "Your reports"}</h3>
              {!data?.reports.length ? (
                <p className="text-sm text-muted-foreground">No reports.</p>
              ) : (
                data.reports.map((r) => (
                  <div key={r.id} className="space-y-1 border-b border-border pb-3">
                    <p className="break-words text-sm">{r.reason}</p>
                    <p className="text-xs text-muted-foreground">
                      {new Date(r.created_at).toLocaleString()} · {r.status}
                    </p>
                    {data.isStaff ? (
                      <Select
                        value={r.status}
                        onValueChange={async (v) => {
                          if (
                            v !== "open" &&
                            v !== "reviewing" &&
                            v !== "resolved" &&
                            v !== "dismissed"
                          )
                            return;
                          const result = await resolve({ data: { reportId: r.id, status: v } });
                          if (!result.ok) setError(result.error);
                          else setData(await list({ data: { roomId: target?.roomId ?? null } }));
                        }}
                      >
                        <SelectTrigger aria-label="Report status">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {["open", "reviewing", "resolved", "dismissed"].map((s) => (
                            <SelectItem key={s} value={s}>
                              {s}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    ) : null}
                  </div>
                ))
              )}
              <h3 className="mt-3 text-sm font-bold">Moderation history</h3>
              {!data?.actions.length ? (
                <p className="text-sm text-muted-foreground">No visible moderation actions.</p>
              ) : (
                data.actions.map((a) => (
                  <div key={a.id} className="border-b border-border pb-3">
                    <p className="text-sm font-semibold">{a.action.replace("_", " ")}</p>
                    <p className="break-words text-sm text-muted-foreground">{a.reason}</p>
                    <time className="text-xs text-muted-foreground">
                      {new Date(a.created_at).toLocaleString()}
                    </time>
                  </div>
                ))
              )}
            </>
          )}
          {error ? (
            <p role="alert" className="text-sm text-alert">
              {error}
            </p>
          ) : null}
        </DialogContent>
      </Dialog>
    </>
  );
}
