import { useState, type FormEvent } from "react";
import { Link } from "@tanstack/react-router";
import { BarChart3, Feather, Globe2, ImageIcon, Plus, Radio, Smile, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useOptionalChat } from "@/components/chat/chat-context";
import { actionSchema, type SocialAction } from "@/lib/social/contracts";
import { findPoetryBackground } from "@/lib/social/poetry-backgrounds";
import { PoetryBackgroundGallery } from "./poetry-background-gallery";
import { PoetryPreview } from "./poetry-preview";
import type { ComposeMode } from "./feed-dashboard";

export const feelings = [
  ["😊", "happy"],
  ["🥰", "loved"],
  ["😢", "sad"],
  ["🤩", "excited"],
  ["😌", "relaxed"],
  ["🙏", "grateful"],
  ["😤", "motivated"],
  ["😴", "tired"],
] as const;

const MAX_MEDIA_BYTES = 10 * 1024 * 1024;
const MEDIA_TYPES = [
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
  "video/mp4",
  "video/webm",
];

/** Validates a picked media file for preview only; posts cannot carry media yet. */
export function checkMedia(file: { type: string; size: number }): string | null {
  if (!MEDIA_TYPES.includes(file.type)) return "Choose a PNG, JPG, WebP, GIF, MP4 or WebM file.";
  if (file.size > MAX_MEDIA_BYTES) return "Files must be 10 MB or smaller.";
  return null;
}

/** Builds the post body, appending the chosen feeling as text (the post contract has no feeling field). */
export function postBody(body: string, feeling: string | null) {
  return feeling ? `${body.trim()}\n\n— feeling ${feeling}` : body;
}

const options: { mode: ComposeMode; label: string; icon: typeof ImageIcon; tone: string }[] = [
  { mode: "photo", label: "Photo/Video", icon: ImageIcon, tone: "text-success" },
  { mode: "feeling", label: "Feeling", icon: Smile, tone: "text-amber" },
  { mode: "poll", label: "Poll", icon: BarChart3, tone: "text-cyan" },
  { mode: "poem", label: "Poetry", icon: Feather, tone: "text-highlight" },
];

export function FeedComposer({
  initialMode,
  available,
  busy,
  actionError,
  run,
}: {
  initialMode: ComposeMode;
  available: boolean;
  busy: boolean;
  actionError: string | null;
  run: (v: Omit<SocialAction, "requestId">) => Promise<boolean>;
}) {
  const chat = useOptionalChat();
  const name = chat && chat.me.kind !== "none" ? chat.me.name : "You";
  const [mode, setMode] = useState<ComposeMode>(initialMode);
  const [body, setBody] = useState("");
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("");
  const [language, setLanguage] = useState("");
  const [feeling, setFeeling] = useState<string | null>(null);
  const [media, setMedia] = useState<{ url: string; name: string; video: boolean } | null>(null);
  const [mediaError, setMediaError] = useState<string | null>(null);
  const [question, setQuestion] = useState("");
  const [choices, setChoices] = useState(["", ""]);
  const [error, setError] = useState<string | null>(null);
  const [background, setBackground] = useState<string | null>(null);
  const poem = mode === "poem";
  const pollMode = mode === "poll";

  function pickMedia(file: File | undefined) {
    setMediaError(null);
    if (!file) return;
    const problem = checkMedia(file);
    if (problem) {
      setMediaError(problem);
      return;
    }
    if (media) URL.revokeObjectURL(media.url);
    setMedia({
      url: URL.createObjectURL(file),
      name: file.name,
      video: file.type.startsWith("video/"),
    });
  }
  function clearMedia() {
    if (media) URL.revokeObjectURL(media.url);
    setMedia(null);
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (pollMode) return;
    if (media) {
      setError("Remove the photo or video to publish. Media posts aren't available yet.");
      return;
    }
    const value = {
      action: "create" as const,
      kind: poem ? ("poem" as const) : ("post" as const),
      title: poem ? title : "",
      body: postBody(body, poem ? null : feeling),
      category: poem ? category : "",
      language: poem ? language : "",
      ...(poem ? { backgroundId: background } : {}),
    };
    const checked = actionSchema.safeParse({ ...value, requestId: crypto.randomUUID() });
    if (!checked.success) {
      setError(checked.error.issues[0]?.message ?? "Check your post.");
      return;
    }
    void run(value);
  }

  return (
    <form onSubmit={submit} className="feed-composer-modal space-y-4">
      <Button asChild variant="outline" size="sm">
        <Link to="/ai-social" search={{ tab: "poetry" }}>
          AI poetry and reviewed drafts
        </Link>
      </Button>
      <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-3">
        <span className="profile-ring flex size-11 items-center justify-center rounded-full border border-primary/40 bg-primary/10 text-sm font-bold text-primary">
          {name.slice(0, 2).toUpperCase()}
        </span>
        <div className="min-w-0">
          <p className="truncate text-sm font-bold">{name}</p>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            className="mt-1 h-7 rounded-full px-3 text-[11px]"
            disabled
            title="All posts follow Yaarzo's existing visibility rules"
          >
            <Globe2 className="size-3" />
            Community
          </Button>
        </div>
      </div>

      {poem ? (
        <div className="space-y-2">
          <Label htmlFor="composer-title">Title</Label>
          <Input
            id="composer-title"
            maxLength={160}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="rounded-xl"
          />
        </div>
      ) : null}

      {pollMode ? null : (
        <div className="space-y-2">
          <Label htmlFor="composer-body" className={poem ? "" : "sr-only"}>
            {poem ? "Poetry" : "Post text"}
          </Label>
          <Textarea
            id="composer-body"
            maxLength={4900}
            rows={poem ? 7 : 5}
            value={body}
            placeholder={poem ? "Write your poetry or shayari…" : `What's on your mind, ${name}?`}
            onChange={(e) => setBody(e.target.value)}
            className="resize-none rounded-xl border-border bg-background/40 text-base"
          />
        </div>
      )}

      {poem ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="composer-category">Category</Label>
            <Input
              id="composer-category"
              maxLength={40}
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="rounded-xl"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="composer-language">Language</Label>
            <Input
              id="composer-language"
              maxLength={40}
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
              className="rounded-xl"
            />
          </div>
        </div>
      ) : null}

      {poem ? (
        <>
          <PoetryPreview
            background={findPoetryBackground(background)}
            title={title}
            body={body}
            authorName={name}
            category={category}
            language={language}
          />
          <PoetryBackgroundGallery value={background} onChange={setBackground} />
        </>
      ) : null}

      {mode === "feeling" ? (
        <fieldset className="space-y-2 rounded-xl border border-border p-3">
          <legend className="px-1 text-sm font-medium">How are you feeling?</legend>
          <div className="flex flex-wrap gap-2">
            {feelings.map(([emoji, label]) => {
              const value = `${emoji} ${label}`;
              return (
                <Button
                  key={label}
                  type="button"
                  size="sm"
                  className="rounded-full"
                  variant={feeling === value ? "default" : "secondary"}
                  aria-pressed={feeling === value}
                  onClick={() => setFeeling(feeling === value ? null : value)}
                >
                  {value}
                </Button>
              );
            })}
          </div>
          <p className="text-[11px] text-muted-foreground">
            Your feeling is added to the end of your post text.
          </p>
        </fieldset>
      ) : null}
      {feeling && !poem && mode !== "feeling" ? (
        <p className="text-xs text-muted-foreground">Feeling {feeling}</p>
      ) : null}

      {mode === "photo" ? (
        <div className="space-y-2 rounded-xl border border-dashed border-primary/40 p-3">
          {media ? (
            <div className="relative overflow-hidden rounded-lg">
              {media.video ? (
                <video src={media.url} controls className="max-h-64 w-full object-cover" />
              ) : (
                <img src={media.url} alt={media.name} className="max-h-64 w-full object-cover" />
              )}
              <div className="absolute right-2 top-2 flex gap-1">
                <Button type="button" size="sm" variant="secondary" asChild>
                  <label className="cursor-pointer">
                    Replace
                    <input
                      type="file"
                      accept={MEDIA_TYPES.join(",")}
                      className="sr-only"
                      onChange={(e) => pickMedia(e.target.files?.[0])}
                    />
                  </label>
                </Button>
                <Button
                  type="button"
                  size="icon"
                  variant="secondary"
                  aria-label="Remove media"
                  onClick={clearMedia}
                >
                  <Trash2 />
                </Button>
              </div>
            </div>
          ) : (
            <label className="flex cursor-pointer flex-col items-center gap-2 rounded-lg bg-background/40 py-8 text-center">
              <ImageIcon className="size-7 text-success" />
              <span className="text-sm font-semibold">Add photos or video</span>
              <span className="text-[11px] text-muted-foreground">
                PNG, JPG, WebP, GIF, MP4 or WebM · up to 10 MB
              </span>
              <input
                type="file"
                accept={MEDIA_TYPES.join(",")}
                className="sr-only"
                aria-label="Choose photo or video"
                onChange={(e) => pickMedia(e.target.files?.[0])}
              />
            </label>
          )}
          {mediaError ? (
            <p role="alert" className="text-xs text-alert">
              {mediaError}
            </p>
          ) : null}
          <p role="status" className="text-[11px] text-muted-foreground">
            Preview only: publishing photos and videos isn't available yet.
          </p>
        </div>
      ) : null}

      {pollMode ? (
        <div className="space-y-3 rounded-xl border border-border p-3">
          <Label htmlFor="poll-question">Poll question</Label>
          <Input
            id="poll-question"
            maxLength={160}
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask something…"
            className="rounded-xl"
          />
          {choices.map((choice, index) => (
            <div key={index} className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
              <Input
                aria-label={`Option ${index + 1}`}
                maxLength={80}
                value={choice}
                placeholder={`Option ${index + 1}`}
                onChange={(e) =>
                  setChoices(choices.map((c, i) => (i === index ? e.target.value : c)))
                }
                className="rounded-xl"
              />
              <Button
                type="button"
                size="icon"
                variant="ghost"
                aria-label={`Remove option ${index + 1}`}
                disabled={choices.length <= 2}
                onClick={() => setChoices(choices.filter((_, i) => i !== index))}
              >
                <X />
              </Button>
            </div>
          ))}
          <Button
            type="button"
            size="sm"
            variant="secondary"
            disabled={choices.length >= 6}
            onClick={() => setChoices([...choices, ""])}
          >
            <Plus />
            Add option
          </Button>
          <p role="status" className="text-[11px] text-muted-foreground">
            Publishing polls isn't available yet.
          </p>
        </div>
      ) : null}

      <div className="rounded-xl border border-border bg-background/40 p-2">
        <p className="px-2 pb-2 text-xs font-semibold text-muted-foreground">Add to your post</p>
        <div className="flex flex-wrap gap-1">
          {options.map(({ mode: m, label, icon: Icon, tone }) => (
            <Button
              key={m}
              type="button"
              size="sm"
              variant={mode === m ? "default" : "ghost"}
              aria-pressed={mode === m}
              className="rounded-full"
              onClick={() => setMode(mode === m ? "post" : m)}
            >
              <Icon className={mode === m ? "" : tone} />
              {label}
            </Button>
          ))}
          <Button type="button" size="sm" variant="ghost" className="rounded-full" asChild>
            <Link to="/social/$section" params={{ section: "live-arena" }} search={{}}>
              <Radio className="text-destructive" />
              Live
            </Link>
          </Button>
        </div>
      </div>

      {!available ? (
        <p className="text-sm text-muted-foreground">Publishing is unavailable right now.</p>
      ) : null}
      {error || actionError ? (
        <p role="alert" className="text-sm text-alert">
          {error || actionError}
        </p>
      ) : null}
      <Button
        type="submit"
        className="w-full rounded-xl"
        disabled={!available || busy || pollMode || (!poem && !body.trim())}
      >
        {busy ? "Publishing…" : pollMode ? "Polls not available yet" : "Publish"}
      </Button>
    </form>
  );
}
