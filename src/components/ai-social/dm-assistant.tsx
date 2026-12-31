import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { useChat } from "@/components/chat/chat-context";
import { getAiSocial, changeAiSocial, generateAiSocial } from "@/lib/ai-social/social.functions";
import { Choice } from "./workspace";
import { languages, type GenerationInput } from "@/lib/ai-social/contracts";
export function AiDmAssistant({ conversationId }: { conversationId: string }) {
  const chat = useChat();
  if (chat.me.kind !== "user") return null;
  return (
    <Assistant
      key={`${chat.me.id}:${conversationId}`}
      actor={chat.me.id}
      conversationId={conversationId}
    />
  );
}
function Assistant({ actor, conversationId }: { actor: string; conversationId: string }) {
  const chat = useChat(),
    qc = useQueryClient();
  const load = useServerFn(getAiSocial),
    save = useServerFn(changeAiSocial),
    generate = useServerFn(generateAiSocial);
  const [acknowledged, setAcknowledged] = useState(false),
    [automatic, setAutomatic] = useState(false),
    [language, setLanguage] = useState<GenerationInput["language"]>("English"),
    [suggestion, setSuggestion] = useState("");
  const attempted = useRef(new Set<string>());
  const query = useQuery({
    queryKey: ["ai-social-dm", actor, conversationId],
    queryFn: () => load({ data: { admin: false, persona: null } }),
    retry: false,
  });
  const consent = query.data?.consents.find((c) => c.conversationId === conversationId);
  const allowed =
    !!query.data?.master &&
    query.data.configs.some((c) => c.feature === "dm" && c.enabled) &&
    consent?.enabled === true &&
    consent?.participantConsent === true &&
    chat.canSend;
  const incoming = [...chat.messages].sort((a, b) => b.seq - a.seq)[0];
  const source =
    incoming &&
    incoming.senderUserId &&
    incoming.senderUserId !== actor &&
    incoming.kind === "text" &&
    !incoming.deletedAt &&
    !incoming.body?.startsWith("[AI-")
      ? incoming
      : null;
  const change = useMutation({
    mutationFn: (enabled: boolean) =>
      save({
        data: { action: "consent", conversationId, enabled, automatic, consent: acknowledged },
      }),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ["ai-social-dm", actor, conversationId] });
    },
  });
  const run = useMutation({
    mutationFn: ({ sourceId, retry }: { sourceId: string; retry: boolean }) =>
      generate({
        data: {
          feature: "dm",
          prompt:
            "Reply appropriately to the latest incoming message. Match its tone without making commitments or revealing private data.",
          language,
          tone: "Helpful",
          category: "DM reply",
          variations: 1,
          requestId: retry ? crypto.randomUUID() : sourceId,
          sourceId,
          profileId: null,
          conversationId,
          consent: true,
        },
      }),
    onSuccess: async (r) => {
      setSuggestion(
        r.sent
          ? "AI-assisted reply sent."
          : r.status === "suppressed"
            ? "Permissions or consent changed. No reply sent."
            : r.status === "failed"
              ? "AI delivery failed. You can retry manually; no automatic replay occurred."
              : (r.variations?.[0] ?? `Request ${r.status}. No automatic replay.`),
      );
      await chat.refreshMessages();
    },
  });
  const mutate = run.mutate;
  useEffect(() => {
    if (
      !allowed ||
      consent?.automatic !== true ||
      !source ||
      run.isPending ||
      attempted.current.has(source.id)
    )
      return;
    attempted.current.add(source.id);
    mutate({ sourceId: source.id, retry: false });
  }, [allowed, consent?.automatic, source, run.isPending, mutate]);
  if (query.isPending)
    return (
      <p className="px-3 text-xs text-muted-foreground" role="status">
        Checking AI assistance…
      </p>
    );
  if (query.error)
    return (
      <details className="px-3 py-2 text-xs">
        <summary>AI assistance unavailable</summary>
        <p>{query.error instanceof Error ? query.error.message : "AI settings could not load."}</p>
      </details>
    );
  return (
    <details className="border-b border-border bg-card px-3 py-2">
      <summary className="cursor-pointer text-xs font-semibold text-primary">
        AI DM Assistant · {consent?.enabled ? "Opted in" : "Off"}
      </summary>
      <div className="space-y-3 py-3">
        <p className="text-xs">
          Provider:{" "}
          {query.data?.configs.find((c) => c.feature === "dm")?.provider ?? "Not configured"}
        </p>
        <p className="text-xs text-muted-foreground" role="status">
          {consent?.enabled
            ? consent.participantConsent
              ? "Both members have consented to DM assistance."
              : "Waiting for the other member’s explicit consent; no DM context is sent."
            : "DM assistance is off for your account."}
        </p>
        <p className="text-xs text-muted-foreground">
          Both conversation members must explicitly opt in before any DM messages are sent to this
          feature’s configured provider. Consent is rechecked for every request; revocation excludes
          that member’s messages immediately. AI replies are labeled. Blocking, privacy and moderation
          still apply.
        </p>
        <Choice
          label="AI reply language"
          value={language}
          options={languages}
          onChange={(v) => setLanguage(v as GenerationInput["language"])}
        />
        <label className="flex gap-2 text-xs">
          <Checkbox
            aria-label="Consent to processing this conversation"
            checked={acknowledged}
            onCheckedChange={(v) => setAcknowledged(v === true)}
          />
          I consent to processing this conversation for AI assistance.
        </label>
        <label className="flex gap-2 text-xs">
          <Checkbox
            aria-label="Automatic labeled AI replies"
            checked={automatic}
            onCheckedChange={(v) => setAutomatic(v === true)}
          />
          Automatic labeled replies to incoming member messages while this conversation is open.
        </label>
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            disabled={!acknowledged || change.isPending}
            onClick={() => change.mutate(true)}
          >
            Enable AI assistance
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={change.isPending}
            onClick={() => change.mutate(false)}
          >
            Disable AI assistance
          </Button>
          <Button
            size="sm"
            disabled={!allowed || !source || run.isPending}
            onClick={() => {
              if (source) {
                attempted.current.add(source.id);
                run.mutate({ sourceId: source.id, retry: run.data?.status === "failed" });
              }
            }}
          >
            Suggest AI reply
          </Button>
        </div>
        {suggestion ? (
          <p className="whitespace-pre-wrap text-sm" role="status">
            {suggestion}
          </p>
        ) : null}
        {run.error || change.error ? (
          <p role="alert" className="text-xs text-destructive">
            {(run.error ?? change.error)?.message}
          </p>
        ) : null}
      </div>
    </details>
  );
}
