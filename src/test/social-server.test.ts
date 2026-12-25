import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { executeSocialAction, loadSocialPage } from "@/lib/social/social.server";
import { emptyPage, pageInputSchema } from "@/lib/social/contracts";
import { catalogWriteSchema } from "@/lib/social/admin-catalog";
const id = "10000000-0000-4000-8000-000000000001";
const asClient = (value: unknown) => ({ from: () => ({ select: () => ({ in: async () => ({ data: [{id,display_name:"Current member"}], error: null }) }) }), ...(value as object) }) as unknown as SupabaseClient<Database>;
describe("social service truth and authorization", () => {
  it.each([
    { section: "feed", kind: "post" as const },
    { section: "poetry", kind: "poem" as const },
    { section: "find-friends", kind: null },
  ])("loads $section using the shared social_page contract", async ({ section, kind }) => {
    const page = {
      ...emptyPage(),
      ready: true,
      entries: kind
        ? [
            {
              id,
              kind,
              title: "Example",
              body: "Content",
              authorId: id,
              authorName: "Member",
              createdAt: "2026-12-07T00:00:00Z",
              status: "published" as const,
              category: "",
              language: "",
              communityId: null,
              likes: 0,
              comments: 0,
              votes: 0,
              liked: false,
              bookmarked: false,
              member: false,
              voted: false,
              startsAt: null,
              endsAt: null,
              winnerId: null,
              parentId: null,
              imagePath: null,
              owned: true,
            },
          ]
        : [],
      profiles:
        section === "find-friends"
          ? [
              {
                id,
                name: "Member",
                username: "member",
                bio: null,
                avatarUrl: null,
                gender: null,
                friendship: "none" as const,
                xp: 0,
                trendingScore: 0,
              },
            ]
          : [],
    };
    const rpc = vi.fn().mockResolvedValue({ data: page, error: null });
    const result = await loadSocialPage(
      asClient({ rpc }),
      id,
      pageInputSchema.parse({ section }),
    );
    expect(rpc).toHaveBeenCalledWith("social_page", {
      _section: section,
      _search: "",
      _page: 0,
      _filter: "all",
      _entry_id: null,
      _period: "all",
      _admin: false,
    });
    expect(result.ready).toBe(true);
    if (kind) { expect(result.entries[0]?.backgroundId).toBeNull(); expect(result.entries[0]?.authorName).toBe("Current member"); expect(result.entries[0]?.body).toBe("Content"); expect(result.entries[0]?.authorId).toBe(id); }
    if (section === "find-friends") expect(result.profiles[0]?.id).toBe(id);
  });
  it("keeps string theme settings out of the boolean Social preferences DTO", async () => {
    const page = {
      ...emptyPage(),
      ready: true,
      preferences: {
        feed: true,
        yaarzo_theme: "dark",
        yaarzo_theme_application: "light",
        yaarzo_chatroom_theme: "discord",
      },
    };
    const rpc = vi.fn().mockResolvedValue({ data: page, error: null });
    const result = await loadSocialPage(
      asClient({ rpc }),
      id,
      pageInputSchema.parse({ section: "poetry" }),
    );
    expect(result.ready).toBe(true);
    expect(result.preferences).toEqual({ feed: true });
  });
  it("continues rejecting non-theme string values in Social preferences", async () => {
    const rpc = vi.fn().mockResolvedValue({
      data: { ...emptyPage(), ready: true, preferences: { feed: "true" } },
      error: null,
    });
    await expect(
      loadSocialPage(asClient({ rpc }), id, pageInputSchema.parse({ section: "poetry" })),
    ).rejects.toThrow("preferences.feed");
  });
  it("preserves a poetry background returned by a newer RPC DTO", async () => {
    const page = {
      ...emptyPage(),
      ready: true,
      entries: [
        {
          id,
          kind: "poem",
          title: "Example",
          body: "Content",
          authorId: id,
          authorName: "Member",
          createdAt: "2026-12-07T00:00:00Z",
          status: "published",
          category: "",
          language: "",
          communityId: null,
          likes: 0,
          comments: 0,
          votes: 0,
          liked: false,
          bookmarked: false,
          member: false,
          voted: false,
          startsAt: null,
          endsAt: null,
          winnerId: null,
          parentId: null,
          imagePath: null,
          backgroundId: "love-rose-bokeh",
          owned: true,
        },
      ],
    };
    const rpc = vi.fn().mockResolvedValue({ data: page, error: null });
    const result = await loadSocialPage(
      asClient({ rpc }),
      id,
      pageInputSchema.parse({ section: "poetry" }),
    );
    expect(result.entries[0]?.backgroundId).toBe("love-rose-bokeh");
  });
  it("logs development DTO issue details without logging response values", async () => {
    const rpc = vi.fn().mockResolvedValue({
      data: { ...emptyPage(), message: "private text", preferences: { feed: "true" } },
      error: null,
    });
    const diagnostic = vi.spyOn(console, "error").mockImplementation(() => undefined);
    try {
      await expect(
        loadSocialPage(asClient({ rpc }), id, pageInputSchema.parse({ section: "feed" })),
      ).rejects.toThrow("could not be loaded");
      expect(diagnostic).toHaveBeenCalledWith(
        "[Social] social_page DTO validation failed:",
        expect.objectContaining({
          section: "feed",
          issues: expect.arrayContaining([
            expect.objectContaining({
              code: "invalid_type",
              path: "preferences.feed",
              expected: "boolean",
              receivedType: "string",
              message: "Invalid input: expected boolean, received string",
            }),
          ]),
        }),
      );
      const logged = JSON.stringify(diagnostic.mock.calls);
      expect(logged).not.toContain("private text");
      expect(logged).not.toContain('"true"');
    } finally {
      diagnostic.mockRestore();
    }
  });
  it("distinguishes Find Friends fallback RLS errors from an RPC failure", async () => {
    const rpc = vi.fn().mockResolvedValue({
      data: null,
      error: { code: "PGRST202", message: "social_page unavailable" },
    });
    const query = {
      select: vi.fn(),
      order: vi.fn(),
      range: vi.fn().mockResolvedValue({ data: null, error: { code: "42501", message: "denied" } }),
      ilike: vi.fn(),
      eq: vi.fn(),
    };
    query.select.mockReturnValue(query);
    query.order.mockReturnValue(query);
    const diagnostic = vi.spyOn(console, "error").mockImplementation(() => undefined);
    try {
      await expect(
        loadSocialPage(
          asClient({ rpc, from: vi.fn().mockReturnValue(query) }),
          id,
          pageInputSchema.parse({ section: "find-friends" }),
        ),
      ).rejects.toThrow("Profiles could not be loaded");
      expect(diagnostic).toHaveBeenCalledWith("[Social] profiles fallback query failed:", {
        code: "42501",
      });
      expect(JSON.stringify(diagnostic.mock.calls)).not.toContain("denied");
    } finally {
      diagnostic.mockRestore();
    }
  });
  it("does not turn a missing friend-request service into an unrelated user directory", async () => {
    const rpc = vi
      .fn()
      .mockResolvedValue({ data: null, error: { code: "PGRST202", message: "missing" } });
    const from = vi.fn();
    const result = await loadSocialPage(
      asClient({ rpc, from }),
      id,
      pageInputSchema.parse({ section: "friend-requests" }),
    );
    expect(result.ready).toBe(false);
    expect(result.profiles).toEqual([]);
    expect(from).not.toHaveBeenCalled();
  });
  it("checks admin authority before invoking privileged changes", async () => {
    const rpc = vi.fn().mockResolvedValue({ data: false, error: null });
    await expect(
      executeSocialAction(asClient({ rpc }), {
        action: "adjust-xp",
        targetUserId: id,
        amount: 5,
        reason: "Reward",
        requestId: id,
      }),
    ).rejects.toThrow("Administrator");
    expect(rpc).toHaveBeenCalledTimes(1);
    expect(rpc).toHaveBeenCalledWith("current_user_has_role", { _role: "admin" });
  });
  const poem = {
    action: "create" as const,
    kind: "poem" as const,
    title: "Moon",
    body: "Quiet night",
    backgroundId: "love-rose-bokeh",
    requestId: id,
  };
  it("sends the chosen poetry background with the save", async () => {
    const rpc = vi.fn().mockResolvedValue({ data: { id, saved: true }, error: null });
    const result = await executeSocialAction(asClient({ rpc }), poem);
    expect(rpc).toHaveBeenCalledTimes(1);
    expect(rpc.mock.calls[0]?.[1]?._payload).toMatchObject({ backgroundId: "love-rose-bokeh" });
    expect(result).toMatchObject({ ok: true, backgroundSaved: true });
  });
  it("publishes without the background and says so when the database cannot store it yet", async () => {
    const rpc = vi
      .fn()
      .mockResolvedValueOnce({ data: null, error: { message: "invalid_payload", code: "P0001" } })
      .mockResolvedValueOnce({ data: { id, saved: true }, error: null });
    const result = await executeSocialAction(asClient({ rpc }), poem);
    expect(rpc).toHaveBeenCalledTimes(2);
    expect(rpc.mock.calls[1]?.[1]?._payload).not.toHaveProperty("backgroundId");
    expect(result).toMatchObject({ ok: true, backgroundSaved: false });
  });
  it("does not retry a rejected invalid background", async () => {
    const rpc = vi
      .fn()
      .mockResolvedValue({ data: null, error: { message: "invalid_poetry_background" } });
    await expect(executeSocialAction(asClient({ rpc }), poem)).rejects.toThrow(
      "could not be saved",
    );
    expect(rpc).toHaveBeenCalledTimes(1);
  });
  it("does not acknowledge malformed persisted results", async () => {
    const rpc = vi.fn().mockResolvedValue({ data: { saved: false, id }, error: null });
    await expect(
      executeSocialAction(asClient({ rpc }), { action: "like", id, requestId: id }),
    ).rejects.toThrow();
  });
  it("does not treat a permission error as missing infrastructure", async () => {
    const rpc = vi
      .fn()
      .mockResolvedValue({ data: null, error: { code: "42501", message: "denied" } });
    await expect(
      loadSocialPage(asClient({ rpc }), id, pageInputSchema.parse({ section: "feed" })),
    ).rejects.toThrow("could not be loaded");
  });
  it("requires a known version when editing administrative content", () => {
    expect(
      catalogWriteSchema.safeParse({
        section: "blog",
        id,
        name: "Post",
        value: "Text",
        enabled: true,
        expectedVersion: 0,
        requestId: id,
      }).success,
    ).toBe(false);
  });
  it("does not accept credential records in the administrative catalog", () => {
    expect(
      catalogWriteSchema.safeParse({
        section: "branding",
        name: "Service role secret",
        value: "not-a-secret",
        enabled: false,
        expectedVersion: 0,
        requestId: id,
      }).success,
    ).toBe(false);
  });
});
