import { useEffect, useRef, useState } from "react";
import { Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { ChatMessage } from "@/lib/chat/chat.functions";
import { useOperationFence } from "@/lib/chat/operation-fence";
import { useChat } from "./chat-context";

export function MessageSearch({
  onClose,
  initialQuery = "",
}: {
  onClose: () => void;
  initialQuery?: string;
}) {
  const { target, searchMessages, searchScope } = useChat();
  const [query, setQuery] = useState(initialQuery);
  const [result, setResult] = useState<{
    key: string;
    messages: ChatMessage[];
    nextBeforeSeq: number | null;
    scanned: number;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const needle = query.trim();
  const key = `${searchScope}:${needle}`;
  const fence = useOperationFence(key);
  const request = useRef(0);
  const visible = result?.key === key ? result : null;
  const readRef = useRef<(before: number | null) => Promise<void>>(async () => undefined);
  readRef.current = async (before) => {
    if (!target || !query.trim()) return;
    const current = fence.capture();
    const ticket = ++request.current;
    setBusy(true);
    setError(null);
    try {
      const response = await searchMessages({
        data: {
          target: { roomId: target.roomId, conversationId: target.conversationId },
          query: query.trim(),
          beforeSeq: before,
        },
      });
      if (!current() || ticket !== request.current) return;
      if (!response.ok) {
        setError(response.error);
        return;
      }
      setResult((previous) => {
        const old = before !== null && previous?.key === key ? previous.messages : [];
        const messages = [
          ...new Map([...old, ...response.data.messages].map((m) => [m.id, m])).values(),
        ];
        return {
          key,
          messages,
          nextBeforeSeq: response.data.nextBeforeSeq,
          scanned:
            (before !== null && previous?.key === key ? previous.scanned : 0) +
            response.data.scanned,
        };
      });
    } catch {
      if (current() && ticket === request.current)
        setError("Search could not be completed. Try again.");
    } finally {
      if (current() && ticket === request.current) setBusy(false);
    }
  };
  useEffect(() => {
    const counter = request;
    counter.current++;
    setResult(null);
    setError(null);
    setBusy(!!needle);
    const timer = setTimeout(() => void readRef.current(null), 320);
    return () => {
      clearTimeout(timer);
      counter.current++;
    };
  }, [key, needle]);
  return (
    <section className="mx-auto w-full max-w-4xl space-y-3" aria-label="Conversation search">
      <div className="flex items-center gap-2">
        <Search className="size-4 shrink-0 text-muted-foreground" />
        <Input
          autoFocus
          aria-label="Search messages"
          placeholder="Search this conversation…"
          maxLength={100}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          className="min-w-0 flex-1"
        />
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={onClose}
          aria-label="Close search"
          title="Close search"
        >
          <X />
        </Button>
      </div>
      <p role="status" className="text-xs text-muted-foreground">
        {busy
          ? "Searching…"
          : visible
            ? `${visible.messages.length} matches · ${visible.scanned} messages searched${visible.nextBeforeSeq === null ? " · End of history" : ""}`
            : ""}
      </p>
      {error ? (
        <div role="alert" className="text-sm text-alert">
          {error}
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => void readRef.current(visible?.nextBeforeSeq ?? null)}
          >
            Retry search
          </Button>
        </div>
      ) : null}
      {visible?.messages.map((message) => (
        <article key={message.id} className="min-w-0 border-b border-border px-2 py-3">
          <div className="flex flex-wrap items-baseline gap-2">
            <span className="text-xs font-bold">{message.senderName}</span>
            <time dateTime={message.createdAt} className="text-xs text-muted-foreground">
              {new Date(message.createdAt).toLocaleString()}
            </time>
          </div>
          <p className="whitespace-pre-wrap break-words text-sm">{message.body}</p>
        </article>
      ))}
      {visible && !visible.messages.length ? (
        <p className="text-sm text-muted-foreground">No matches in the messages searched.</p>
      ) : null}
      {visible?.nextBeforeSeq !== null && visible ? (
        <Button
          type="button"
          variant="outline"
          disabled={busy}
          onClick={() => void readRef.current(visible.nextBeforeSeq)}
        >
          Search older messages
        </Button>
      ) : null}
    </section>
  );
}
