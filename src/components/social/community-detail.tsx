import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { SocialAction, SocialEntry, SocialPage } from "@/lib/social/contracts";

export function CommunityDetail({
  entry,
  data,
  userId,
  busy,
  run,
}: {
  entry: SocialEntry;
  data: SocialPage;
  userId: string;
  busy: boolean;
  run: (value: Omit<SocialAction, "requestId">) => Promise<boolean>;
}) {
  const [body, setBody] = useState(""),
    [title, setTitle] = useState("");
  const [search, setSearch] = useState("");
  const [confirm, setConfirm] = useState<{
    action: "remove-member" | "transfer-community";
    userId: string;
    name: string;
  } | null>(null);
  const owner = entry.authorId === userId || data.admin;
  const matchingMembers = data.members.filter((member) =>
    member.name.toLowerCase().includes(search.trim().toLowerCase()),
  );
  const moderator =
    owner || data.members.some((m) => m.userId === userId && m.role === "moderator");
  return (
    <section className="space-y-4 border-t border-border pt-4">
      <h2 className="font-bold">Community members</h2>
      <Input
        aria-label="Search community members"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="Search members…"
      />
      <div className="divide-y divide-border">
        {data.ready && !matchingMembers.length ? (
          <p className="py-3 text-sm text-muted-foreground">No matching members.</p>
        ) : null}
        {matchingMembers.map((member) => (
          <article key={member.userId} className="flex flex-wrap items-center gap-2 py-3">
            <div className="min-w-0 flex-1">
              <p className="break-words text-sm font-semibold">{member.name}</p>
              <p className="text-xs text-muted-foreground">{member.role}</p>
            </div>
            {owner && member.role !== "owner" && member.userId !== userId ? (
              <>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={busy || !data.ready}
                  onClick={() =>
                    run({
                      action: "member-role",
                      id: entry.id,
                      targetUserId: member.userId,
                      role: member.role === "moderator" ? "member" : "moderator",
                    })
                  }
                >
                  {member.role === "moderator" ? "Make member" : "Make moderator"}
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={busy || !data.ready}
                  onClick={() =>
                    setConfirm({
                      action: "transfer-community",
                      userId: member.userId,
                      name: member.name,
                    })
                  }
                >
                  Transfer ownership
                </Button>
              </>
            ) : null}
            {moderator && member.role === "member" && member.userId !== userId ? (
              <Button
                variant="ghost"
                size="sm"
                disabled={busy || !data.ready}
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
            ) : null}
          </article>
        ))}
      </div>
      {confirm ? (
        <div className="space-y-2">
          <p className="text-sm">
            {confirm.action === "transfer-community" ? "Transfer ownership to" : "Remove"}{" "}
            {confirm.name}?
          </p>
          <Button
            disabled={busy || !data.ready}
            onClick={async () => {
              if (await run({ action: confirm.action, id: entry.id, targetUserId: confirm.userId }))
                setConfirm(null);
            }}
          >
            Confirm
          </Button>
          <Button variant="ghost" onClick={() => setConfirm(null)}>
            Cancel
          </Button>
        </div>
      ) : null}
      {entry.member || owner ? (
        <form
          className="space-y-2"
          onSubmit={async (e) => {
            e.preventDefault();
            if (await run({ action: "create", kind: "post", title, body, communityId: entry.id })) {
              setBody("");
              setTitle("");
            }
          }}
        >
          <h2 className="font-bold">Community post</h2>
          <Label htmlFor="community-post-title">Title</Label>
          <Input
            id="community-post-title"
            value={title}
            maxLength={160}
            onChange={(e) => setTitle(e.target.value)}
          />
          <Label htmlFor="community-post-body">Post</Label>
          <Textarea
            id="community-post-body"
            required
            maxLength={5000}
            value={body}
            onChange={(e) => setBody(e.target.value)}
          />
          <Button disabled={!data.ready || busy || !body.trim()}>Publish post</Button>
        </form>
      ) : (
        <Button
          variant="outline"
          disabled={!data.ready || busy}
          onClick={() => run({ action: "join", id: entry.id })}
        >
          Join community
        </Button>
      )}
      <h2 className="font-bold">Community posts</h2>
      {data.entries
        .filter((e) => e.communityId === entry.id)
        .map((post) => (
          <article key={post.id} className="border-t border-border py-3">
            <p className="text-xs text-muted-foreground">{post.authorName}</p>
            <h3 className="break-words font-semibold">{post.title}</h3>
            <p className="whitespace-pre-wrap break-words text-sm">{post.body}</p>
            <Button
              variant="ghost"
              size="sm"
              disabled={busy || !data.ready}
              onClick={() => run({ action: "like", id: post.id })}
            >
              {post.liked ? "Unlike" : "Like"} · {post.likes}
            </Button>
          </article>
        ))}
    </section>
  );
}
