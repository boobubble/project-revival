import { usernameSchema } from "@/lib/auth/identity";
import { nicknameSchema } from "./nickname";
import { createServerFn } from "@tanstack/react-start";
import { deleteCookie, setCookie, setResponseHeader } from "@tanstack/react-start/server";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { chatErrorMessage } from "./chat-errors";
import { mergeDevicePresence, type PresenceRow } from "./device-presence";
import { messageSearchInput, searchAuthorizedHistory, SEARCH_PAGE_SIZE } from "./message-search";
import { acknowledgeMutation } from "./mutation-ack";
import { createSendTiming } from "./send-timing";
import { attachmentBrowserUrl } from "./attachment-url";
import { signGuestGatewayTicket } from "./gateway-ticket";
import {
  ATTACHMENT_BUCKET,
  ATTACHMENT_MAX_COUNT,
  attachmentPath,
  signatureMatches,
  ownsAttachmentPath,
  validateAttachment,
  type ChatAttachment,
  type AttachmentMime,
} from "./attachments";
import {
  GUEST_COOKIE,
  fail,
  ipHash,
  newGuestToken,
  resolveActor,
  rpc,
  sha256Hex,
  supabaseAdmin,
  type Result,
} from "./chat.server";

export type ChatMe =
  | { kind: "user"; id: string; name: string }
  | { kind: "guest"; id: string; name: string }
  | { kind: "none" };

export type ChatRoom = {
  id: string;
  name: string;
  description: string | null;
  topic: string | null;
  visibility: "public" | "private";
  isLobby: boolean;
  allowGuests: boolean;
  isMember: boolean;
};

export type ChatReaction = { emoji: string; count: number; mine: boolean };

export type ChatMessage = {
  id: string;
  seq: number;
  senderUserId: string | null;
  senderGuestId: string | null;
  senderName: string;
  senderAvatarUrl: string | null;
  body: string | null;
  kind: string;
  replyToId: string | null;
  createdAt: string;
  editedAt: string | null;
  deletedAt: string | null;
  clientMessageId: string;
  reactions: ChatReaction[];
  attachments?: ChatAttachment[];
};

export type ChatPresence = {
  key: string;
  userId: string | null;
  name: string;
  avatarUrl: string | null;
  gender: string | null;
  status: string;
  isGuest: boolean;
};

export type ChatConversation = {
  id: string;
  otherUserId: string;
  otherName: string;
  lastMessageAt: string | null;
  unread: number;
};

type DbMessage = {
  id: string;
  seq: number;
  sender_user_id: string | null;
  sender_guest_id: string | null;
  sender_name: string;
  sender_avatar_url: string | null;
  body: string | null;
  kind: string;
  reply_to_id: string | null;
  created_at: string;
  edited_at: string | null;
  deleted_at: string | null;
  client_message_id: string;
};

const target = z
  .object({ roomId: z.string().uuid().nullable(), conversationId: z.string().uuid().nullable() })
  .refine(
    (t) => (t.roomId === null) !== (t.conversationId === null),
    "Choose a room or a conversation",
  );

const friendly = <T>(r: Result<T>): Result<T> => (r.ok ? r : fail(chatErrorMessage(r.error)));

async function withReactions(rows: DbMessage[], userId: string | null): Promise<ChatMessage[]> {
  const ids = rows.map((r) => r.id);
  const counts = new Map<string, Map<string, { count: number; mine: boolean }>>();
  const attachments = new Map<string, ChatAttachment[]>();
  // Only enrich senders of rows already authorized by the target's existing RPC.
  const senders = [...new Set(rows.filter((r) => r.kind !== "system").flatMap((r) => r.sender_user_id ? [r.sender_user_id] : []))];
  const profiles = new Map<string, { display_name: string; avatar_url: string | null }>();
  if (senders.length) {
    const current = await supabaseAdmin.from("profiles").select("id,display_name,avatar_url").in("id", senders);
    if (current.error) throw new Error("Message sender profiles could not be loaded.");
    for (const profile of current.data ?? []) profiles.set(profile.id, profile);
  }
  if (ids.length) {
    const imageIds = rows
      .filter((row) => row.kind === "image" && !row.deleted_at)
      .map((row) => row.id);
    const [fileResult, reactionResult] = await Promise.all([
      imageIds.length
        ? supabaseAdmin
            .from("chat_attachments")
            .select("id,message_id,storage_path,mime_type,size_bytes")
            .in("message_id", imageIds)
        : Promise.resolve({ data: [], error: null }),
      supabaseAdmin
        .from("chat_message_reactions")
        .select("message_id,user_id,emoji")
        .in("message_id", ids),
    ]);
    const { data: files, error: filesError } = fileResult;
    if (filesError) throw new Error("Message attachments could not be loaded");
    if (reactionResult.error) throw new Error("Message reactions could not be loaded");
    for (const file of files ?? []) {
      const list = attachments.get(file.message_id) ?? [];
      list.push({
        id: file.id,
        path: file.storage_path,
        mime: file.mime_type,
        size: file.size_bytes,
      });
      attachments.set(file.message_id, list);
    }
    for (const r of reactionResult.data ?? []) {
      const m = counts.get(r.message_id) ?? new Map();
      const e = m.get(r.emoji) ?? { count: 0, mine: false };
      e.count += 1;
      if (userId && r.user_id === userId) e.mine = true;
      m.set(r.emoji, e);
      counts.set(r.message_id, m);
    }
  }
  return rows.map((r) => ({
    id: r.id,
    seq: Number(r.seq),
    senderUserId: r.sender_user_id,
    senderGuestId: r.sender_guest_id,
    senderName: (r.sender_user_id && r.kind !== "system" ? profiles.get(r.sender_user_id)?.display_name : null) ?? r.sender_name,
    senderAvatarUrl: r.sender_user_id && r.kind !== "system" && profiles.has(r.sender_user_id) ? profiles.get(r.sender_user_id)!.avatar_url : r.sender_avatar_url,
    body: r.deleted_at ? null : r.body,
    kind: r.kind,
    replyToId: r.reply_to_id,
    createdAt: r.created_at,
    editedAt: r.edited_at,
    deletedAt: r.deleted_at,
    clientMessageId: r.client_message_id,
    attachments: r.deleted_at ? [] : (attachments.get(r.id) ?? []),
    reactions: [...(counts.get(r.id) ?? new Map()).entries()].map(([emoji, v]) => ({
      emoji,
      ...v,
    })),
  }));
}

export const getChatMe = createServerFn({ method: "GET" }).handler(async (): Promise<ChatMe> => {
  const a = await resolveActor();
  if (a.kind === "user") return { kind: "user", id: a.userId, name: a.name };
  if (a.kind === "guest") return { kind: "guest", id: a.guestId, name: a.name };
  return { kind: "none" };
});

export const getChatAttachmentAvailability = createServerFn({ method: "GET" }).handler(async () => {
  const actor = await resolveActor();
  if (actor.kind !== "user") return { available: false };
  const { attachmentStorageReady } = await import("./attachment-access.server");
  return { available: await attachmentStorageReady() };
});

export const uploadChatAttachment = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => {
    if (!(input instanceof FormData)) throw new Error("Choose a file to upload");
    return input;
  })
  .handler(
    async ({ data }): Promise<Result<{ path: string; mime: AttachmentMime; size: number }>> => {
      const actor = await resolveActor();
      if (actor.kind !== "user") return fail(chatErrorMessage("guests_cannot_attach"));
      const file = data.get("file");
      if (!(file instanceof File)) return fail("Choose a file to upload.");
      const invalid = validateAttachment(file.type, file.size);
      if (invalid) return fail(invalid);
      const parsed = target.safeParse({
        roomId: data.get("roomId") || null,
        conversationId: data.get("conversationId") || null,
      });
      if (!parsed.success) return fail(chatErrorMessage("invalid_target"));
      const allowed = await rpc<DbMessage[]>("chat_list_messages", {
        _room_id: parsed.data.roomId,
        _conversation_id: parsed.data.conversationId,
        _user_id: actor.userId,
        _guest_id: null,
        _limit: 1,
      });
      if (!allowed.ok) return fail(chatErrorMessage("forbidden"));
      const { attachmentStorageReady } = await import("./attachment-access.server");
      if (!(await attachmentStorageReady()))
        return fail(chatErrorMessage("attachment_storage_unavailable"));
      const bytes = new Uint8Array(await file.arrayBuffer());
      if (!signatureMatches(bytes, file.type)) return fail("The file does not match its type.");
      const path = attachmentPath(actor.userId, crypto.randomUUID(), file.type);
      const { error } = await supabaseAdmin.storage
        .from(ATTACHMENT_BUCKET)
        .upload(path, bytes, { contentType: file.type, upsert: false });
      if (error) return fail("File upload failed. Please try again.");
      return { ok: true, data: { path, mime: file.type as AttachmentMime, size: file.size } };
    },
  );

export const discardChatAttachment = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => z.object({ path: z.string().max(200) }).parse(input))
  .handler(async ({ data }) => {
    const actor = await resolveActor();
    const { removeUnassociatedUpload } = await import("./attachment-access.server");
    return { removed: await removeUnassociatedUpload(actor, data.path) };
  });

export const getChatAttachmentUrl = createServerFn({ method: "GET" })
  .inputValidator((input: unknown) => z.object({ path: z.string().max(200) }).parse(input))
  .handler(async ({ data }): Promise<Result<{ url: string }>> => {
    const actor = await resolveActor();
    const { canReadAttachment, attachmentStorageReady } =
      await import("./attachment-access.server");
    if (!(await canReadAttachment(actor, data.path))) return fail(chatErrorMessage("forbidden"));
    if (!(await attachmentStorageReady()))
      return fail(chatErrorMessage("attachment_storage_unavailable"));
    const signed = await supabaseAdmin.storage
      .from(ATTACHMENT_BUCKET)
      .createSignedUrl(data.path, 30);
    const browserBase =
      import.meta.env["VITE_SUPABASE_URL"] || "https://eryvhdthinvdhsbmvwyj.supabase.co";
    if (signed.error || !signed.data?.signedUrl || !browserBase)
      return fail("Image unavailable. Please try again.");
    return { ok: true, data: { url: attachmentBrowserUrl(signed.data.signedUrl, browserBase) } };
  });

export const guestJoin = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) =>
    z
      .object({
        nickname: z.string().trim().min(2).max(24),
        gender: z.enum(["male", "female", "other"]),
      })
      .parse(d),
  )
  .handler(async ({ data }): Promise<Result<ChatMe>> => {
    const token = newGuestToken();
    const r = await rpc<{ id: string; nickname: string; expires_at: string }[]>(
      "chat_create_guest_session",
      {
        _token_hash: await sha256Hex(token),
        _nickname: data.nickname,
        _gender: data.gender,
        _ip_hash: await ipHash(),
      },
    );
    if (!r.ok) return fail(chatErrorMessage(r.error));
    const row = r.data[0];
    if (!row) return fail(chatErrorMessage(null));
    const maxAge = Math.max(
      60,
      Math.floor((new Date(row.expires_at).getTime() - Date.now()) / 1000),
    );
    setCookie(GUEST_COOKIE, token, {
      httpOnly: true,
      secure: true,
      sameSite: "none",
      path: "/",
      maxAge,
    });
    return { ok: true, data: { kind: "guest", id: row.id, name: row.nickname } };
  });

export const guestLeave = createServerFn({ method: "POST" }).handler(async () => {
  const { getCookie } = await import("@tanstack/react-start/server");
  const token = getCookie(GUEST_COOKIE);
  if (token && /^[0-9a-f]{64}$/.test(token)) {
    const result = await rpc("chat_revoke_guest_session", { _token_hash: await sha256Hex(token) });
    if (!result.ok) return fail("Sign-out failed. Please retry.");
  }
  deleteCookie(GUEST_COOKIE, { path: "/", secure: true, sameSite: "none" });
  return { ok: true as const };
});

export const createGuestGatewayTicket = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => z.object({}).strict().parse(input))
  .handler(async (): Promise<Result<{ ticket: string; expiresAt: number }>> => {
    const actor = await resolveActor(false);
    if (actor.kind !== "guest") return fail("Guest session is unavailable.");
    try {
      const { readApplicationSecret } = await import("@/lib/system/configuration.server");
      const secret =
        (await readApplicationSecret("CHAT_GATEWAY_TICKET_SECRET")) ??
        process.env["CHAT_GATEWAY_TICKET_SECRET"];
      if (!secret || secret.length < 32) return fail("Guest gateway is not configured.");
      const ticket = await signGuestGatewayTicket(actor.guestId, secret);
      return { ok: true, data: ticket };
    } catch {
      return fail("Guest gateway is not configured.");
    }
  });

export const listChatRooms = createServerFn({ method: "GET" }).handler(
  async (): Promise<Result<ChatRoom[]>> => {
    const a = await resolveActor();
    const { data: rooms, error } = await supabaseAdmin
      .from("chat_rooms")
      .select("id,name,description,topic,visibility,is_lobby,allow_guests,sort_order")
      .is("archived_at", null)
      .order("sort_order");
    if (error) return fail(chatErrorMessage(error.message));
    let memberOf = new Set<string>();
    if (a.kind === "user") {
      const { data } = await supabaseAdmin
        .from("chat_room_members")
        .select("room_id")
        .eq("user_id", a.userId);
      memberOf = new Set((data ?? []).map((m) => m.room_id));
    }
    return {
      ok: true,
      data: (rooms ?? [])
        // Private rooms are listed only to their members; guests see guest-enabled public rooms.
        .filter((r) => r.visibility === "public" || memberOf.has(r.id))
        .filter((r) => a.kind !== "guest" || r.allow_guests)
        .map((r) => ({
          id: r.id,
          name: r.name,
          description: r.description,
          topic: r.topic,
          visibility: r.visibility,
          isLobby: r.is_lobby,
          allowGuests: r.allow_guests,
          isMember: memberOf.has(r.id),
        })),
    };
  },
);

export const listChatMessages = createServerFn({ method: "GET" })
  .inputValidator((d: unknown) =>
    z
      .object({
        target,
        afterSeq: z.number().int().nullable(),
        beforeSeq: z.number().int().nullable(),
      })
      .parse(d),
  )
  .handler(async ({ data }): Promise<Result<ChatMessage[]>> => {
    const a = await resolveActor(false);
    if (a.kind === "none") return fail(chatErrorMessage("not_signed_in"));
    const r = await rpc<DbMessage[]>("chat_list_messages", {
      _room_id: data.target.roomId,
      _conversation_id: data.target.conversationId,
      _user_id: a.userId,
      _guest_id: a.guestId,
      _before_seq: data.beforeSeq,
      _after_seq: data.afterSeq,
      _limit: 50,
    });
    if (!r.ok) return friendly(r);
    return { ok: true, data: await withReactions(r.data ?? [], a.userId) };
  });

export const searchChatMessages = createServerFn({ method: "GET" })
  .inputValidator((input: unknown) => messageSearchInput.parse(input))
  .handler(
    async ({
      data,
    }): Promise<
      Result<{ messages: ChatMessage[]; nextBeforeSeq: number | null; scanned: number }>
    > => {
      const actor = await resolveActor(false);
      if (actor.kind === "none") return fail(chatErrorMessage("not_signed_in"));
      try {
        const result = await searchAuthorizedHistory(
          async (beforeSeq) => {
            const page = await rpc<DbMessage[]>("chat_list_messages", {
              _room_id: data.target.roomId,
              _conversation_id: data.target.conversationId,
              _user_id: actor.userId,
              _guest_id: actor.guestId,
              _before_seq: beforeSeq,
              _after_seq: null,
              _limit: SEARCH_PAGE_SIZE,
            });
            if (!page.ok) throw new Error(chatErrorMessage(page.error));
            return page.data ?? [];
          },
          data.query,
          data.beforeSeq,
        );
        return {
          ok: true,
          data: {
            messages: await withReactions(result.rows, actor.userId),
            nextBeforeSeq: result.nextBeforeSeq,
            scanned: result.scanned,
          },
        };
      } catch {
        return fail("Messages could not be searched. Check your access and try again.");
      }
    },
  );

export const listChatMessageUpdates = createServerFn({ method: "GET" })
  .inputValidator((input: unknown) =>
    z
      .object({
        target,
        messageIds: z.array(z.string().uuid()).min(1).max(100),
      })
      .parse(input),
  )
  .handler(async ({ data }): Promise<Result<ChatMessage[]>> => {
    const actor = await resolveActor(false);
    const { readMessageUpdates } = await import("./message-updates.server");
    const result = await readMessageUpdates(actor, data.target, data.messageIds);
    if (!result.ok) return fail(chatErrorMessage(result.error));
    return { ok: true, data: await withReactions(result.data, actor.userId) };
  });

export const sendChatMessage = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) =>
    z
      .object({
        target,
        clientMessageId: z.string().uuid(),
        body: z.string().max(2000),
        replyToId: z.string().uuid().nullable(),
        attachmentPaths: z.array(z.string().max(200)).max(ATTACHMENT_MAX_COUNT).default([]),
      })
      .parse(d),
  )
  .handler(async ({ data }): Promise<Result<ChatMessage>> => {
    const timing = createSendTiming();
    try {
      const a = await timing.measure("actor", () => resolveActor(false));
      if (a.kind === "none") return fail(chatErrorMessage("not_signed_in"));
      if (
        data.attachmentPaths.length &&
        (a.kind !== "user" ||
          data.attachmentPaths.some((path) => !ownsAttachmentPath(path, a.userId)))
      )
        return fail(chatErrorMessage("forbidden"));
      const r = await timing.measure("persist", () =>
        rpc<DbMessage>("chat_send_message", {
          _room_id: data.target.roomId,
          _conversation_id: data.target.conversationId,
          _user_id: a.userId,
          _guest_id: a.guestId,
          _client_message_id: data.clientMessageId,
          _body: data.body,
          _reply_to_id: data.replyToId,
          _attachments: data.attachmentPaths.map((storage_path) => ({ storage_path })),
        }),
      );
      if (!r.ok) return friendly(r);
      const row = r.data;
      const persisted: ChatMessage = {
        id: row.id,
        seq: Number(row.seq),
        senderUserId: row.sender_user_id,
        senderGuestId: row.sender_guest_id,
        senderName: row.sender_name,
        senderAvatarUrl: row.sender_avatar_url,
        body: row.deleted_at ? null : row.body,
        kind: row.kind,
        replyToId: row.reply_to_id,
        createdAt: row.created_at,
        editedAt: row.edited_at,
        deletedAt: row.deleted_at,
        clientMessageId: row.client_message_id,
        reactions: [],
        attachments: data.attachmentPaths.map((path) => ({ id: path, path, mime: "", size: 0 })),
      };
      // A text send is already acknowledged by the authoritative V5 row.
      // Reactions are reconciled by authorized reads; don't delay sending on it.
      if (!data.attachmentPaths.length) return { ok: true, data: persisted };
      const msg = await timing.measure("enrich", () =>
        acknowledgeMutation(persisted, async () => {
          const [enriched] = await withReactions([row], a.userId);
          return enriched ?? persisted;
        }),
      );
      return { ok: true, data: msg };
    } finally {
      // Includes application identity work and the hosted RPC round trip,
      // NOT database-only execution or wire serialization time.
      setResponseHeader("Server-Timing", timing.header());
    }
  });

export const deleteChatMessage = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => z.object({ messageId: z.string().uuid() }).parse(d))
  .handler(async ({ data }) => {
    const a = await resolveActor();
    if (a.kind === "none") return fail(chatErrorMessage("not_signed_in"));
    return friendly(
      await rpc<null>("chat_delete_message", {
        _user_id: a.userId,
        _guest_id: a.guestId,
        _message_id: data.messageId,
      }),
    );
  });

export const toggleChatReaction = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) =>
    z.object({ messageId: z.string().uuid(), emoji: z.string().min(1).max(16) }).parse(d),
  )
  .handler(async ({ data }) => {
    const a = await resolveActor();
    if (a.kind !== "user") return fail(chatErrorMessage("guests_cannot"));
    return friendly(
      await rpc<boolean>("chat_toggle_reaction", {
        _user_id: a.userId,
        _message_id: data.messageId,
        _emoji: data.emoji,
      }),
    );
  });

export const markChatRead = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => z.object({ target, seq: z.number().int() }).parse(d))
  .handler(async ({ data }) => {
    const a = await resolveActor();
    if (a.kind !== "user") return { ok: true as const, data: null };
    return friendly(
      await rpc<null>("chat_mark_read", {
        _user_id: a.userId,
        _room_id: data.target.roomId,
        _conversation_id: data.target.conversationId,
        _seq: data.seq,
      }),
    );
  });

/** Identity comes exclusively from the verified bearer or authorized guest cookie. */
export const endChatPresence = createServerFn({ method: "POST" }).handler(async () => {
  const actor = await resolveActor(false);
  if (actor.kind === "none") return { ok: true as const, data: null };
  return friendly(await rpc<null>("chat_end_presence", { _user_id: actor.userId, _guest_id: actor.guestId }));
});

export const listOfflineChatMembers = createServerFn({ method: "GET" })
  .inputValidator((input: unknown) => z.object({ roomId: z.string().uuid(), search: z.string().max(100).default(""), offset: z.number().int().min(0).max(10000).default(0) }).parse(input))
  .handler(async ({ data }): Promise<Result<ChatPresence[]>> => {
    const actor = await resolveActor(false);
    if (actor.kind === "none") return fail(chatErrorMessage("not_signed_in"));
    const result = await rpc<{ user_id: string; display_name: string; username: string | null; avatar_url: string | null; gender: string | null }[]>("chat_offline_members", {
      _room_id: data.roomId, _user_id: actor.userId, _guest_id: actor.guestId, _search: data.search, _offset: data.offset,
    });
    if (!result.ok) return friendly(result);
    return { ok: true, data: result.data.map((row) => ({ key: `u:${row.user_id}`, userId: row.user_id, name: row.username ?? row.display_name, avatarUrl: row.avatar_url, gender: row.gender, status: "offline", isGuest: false })) };
  });

export const chatHeartbeat = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) =>
    // devicePresence is absent in requests from earlier builds: they keep the original list.
    z.object({ roomId: z.string().uuid(), devicePresence: z.boolean().optional() }).parse(d),
  )
  .handler(async ({ data }): Promise<Result<ChatPresence[]>> => {
    const a = await resolveActor(false);
    if (a.kind === "none") return fail(chatErrorMessage("not_signed_in"));
    const hb = await rpc<null>("chat_heartbeat", {
      _user_id: a.userId,
      _guest_id: a.guestId,
      _room_id: data.roomId,
      _status: "online",
    });
    if (!hb.ok) return friendly(hb);
    const r = await rpc<
      {
        presence_key: string;
        user_id: string | null;
        display_name: string;
        avatar_url: string | null;
        gender: string | null;
        status: string;
        is_guest: boolean;
      }[]
    >("chat_list_presence", { _room_id: data.roomId, _user_id: a.userId, _guest_id: a.guestId });
    if (!r.ok) return friendly(r);
    // Per-device leases replace the signed-in part of the list only when the application
    // asked for them (gateway chat activated) AND the database switch is on. In every other
    // case, including an unmigrated or switched-off database, the original list is kept.
    let scopedRows: PresenceRow[] | null = null;
    if (a.userId && data.devicePresence === true) {
      const scoped = await rpc<PresenceRow[]>("chat_list_device_presence", {
        _room_id: data.roomId,
        _user_id: a.userId,
      });
      if (scoped.ok) scopedRows = scoped.data ?? [];
    }
    r.data = mergeDevicePresence(r.data ?? [], scopedRows);
    return {
      ok: true,
      data: (r.data ?? []).map((p) => ({
        key: p.presence_key,
        userId: p.user_id,
        name: p.display_name,
        avatarUrl: p.avatar_url,
        gender: p.gender,
        status: p.status,
        isGuest: p.is_guest,
      })),
    };
  });

export const joinChatRoom = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) =>
    z.object({ roomId: z.string().uuid(), password: z.string().max(100).nullable() }).parse(d),
  )
  .handler(async ({ data }) => {
    const a = await resolveActor();
    if (a.kind !== "user") return fail(chatErrorMessage("guests_cannot"));
    return friendly(
      await rpc<string>("chat_join_room", {
        _user_id: a.userId,
        _room_id: data.roomId,
        _password: data.password,
      }),
    );
  });

export const leaveChatRoom = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => z.object({ roomId: z.string().uuid() }).parse(d))
  .handler(async ({ data }) => {
    const a = await resolveActor();
    if (a.kind !== "user") return fail(chatErrorMessage("guests_cannot"));
    const result = await rpc<null>("chat_leave_room", { _user_id: a.userId, _room_id: data.roomId });
    if (result.ok) await rpc<null>("chat_end_presence", { _user_id: a.userId, _guest_id: null });
    return friendly(result);
  });

export const openChatDm = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => z.object({ userId: z.string().uuid() }).parse(d))
  .handler(
    async ({
      data,
    }): Promise<Result<{ conversationId: string; canSend: boolean; reason: string | null }>> => {
      const a = await resolveActor();
      if (a.kind !== "user") return fail(chatErrorMessage("guests_cannot"));
      const r = await rpc<{ conversation_id: string; can_send: boolean; reason: string | null }[]>(
        "chat_open_dm",
        { _from: a.userId, _to: data.userId },
      );
      if (!r.ok) return friendly(r);
      const row = r.data[0];
      if (!row) return fail(chatErrorMessage(null));
      return {
        ok: true,
        data: {
          conversationId: row.conversation_id,
          canSend: row.can_send,
          reason: row.reason ? chatErrorMessage(row.reason) : null,
        },
      };
    },
  );

export const listChatConversations = createServerFn({ method: "GET" }).handler(
  async (): Promise<Result<ChatConversation[]>> => {
    const a = await resolveActor();
    if (a.kind !== "user") return { ok: true, data: [] };
    const { data: mine, error: membershipError } = await supabaseAdmin
      .from("chat_conversation_members")
      .select("conversation_id")
      .eq("user_id", a.userId)
      .is("hidden_at", null);
    if (membershipError) return fail("Conversations are unavailable. Please try again.");
    const ids = (mine ?? []).map((m) => m.conversation_id);
    if (!ids.length) return { ok: true, data: [] };
    const [{ data: others, error: othersError }, { data: convs, error: conversationsError }] =
      await Promise.all([
        supabaseAdmin
          .from("chat_conversation_members")
          .select("conversation_id,user_id")
          .in("conversation_id", ids)
          .neq("user_id", a.userId),
        supabaseAdmin.from("chat_conversations").select("id,last_message_at").in("id", ids),
      ]);
    if (othersError || conversationsError)
      return fail("Conversations are unavailable. Please try again.");
    const otherIds = [...new Set((others ?? []).map((o) => o.user_id))];
    const { data: profiles, error: profilesError } = otherIds.length
      ? await supabaseAdmin.from("profiles").select("id,display_name").in("id", otherIds)
      : { data: [] as { id: string; display_name: string }[], error: null };
    if (profilesError) return fail("Conversation profiles are unavailable. Please try again.");
    const names = new Map((profiles ?? []).map((p) => [p.id, p.display_name]));
    const last = new Map((convs ?? []).map((c) => [c.id, c.last_message_at]));
    const { data: pointers, error: pointersError } = await supabaseAdmin
      .from("chat_read_pointers")
      .select("conversation_id,last_read_seq")
      .eq("user_id", a.userId)
      .in("conversation_id", ids);
    if (pointersError) return fail("Unread counts are unavailable. Please try again.");
    const readSeq = new Map((pointers ?? []).map((p) => [p.conversation_id, p.last_read_seq]));
    const unread = new Map<string, number>();
    let countFailed = false;
    await Promise.all(
      ids.map(async (id) => {
        const { count, error: countError } = await supabaseAdmin
          .from("chat_messages")
          .select("id", { count: "exact", head: true })
          .eq("conversation_id", id)
          .neq("sender_user_id", a.userId)
          .gt("seq", readSeq.get(id) ?? 0)
          .is("deleted_at", null);
        if (countError) countFailed = true;
        unread.set(id, count ?? 0);
      }),
    );
    if (countFailed) return fail("Unread counts are unavailable. Please try again.");
    return {
      ok: true,
      data: (others ?? [])
        .map((o) => ({
          id: o.conversation_id,
          otherUserId: o.user_id,
          otherName: names.get(o.user_id) ?? "Yaarzo user",
          lastMessageAt: last.get(o.conversation_id) ?? null,
          unread: unread.get(o.conversation_id) ?? 0,
        }))
        .sort((x, y) => (y.lastMessageAt ?? "").localeCompare(x.lastMessageAt ?? "")),
    };
  },
);

export const setChatBlock = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) =>
    z.object({ userId: z.string().uuid(), blocked: z.boolean() }).parse(d),
  )
  .handler(async ({ data }) => {
    const a = await resolveActor();
    if (a.kind !== "user") return fail(chatErrorMessage("guests_cannot"));
    return friendly(
      await rpc<null>("chat_set_block", {
        _user_id: a.userId,
        _target: data.userId,
        _blocked: data.blocked,
      }),
    );
  });

export const reportChatMessage = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) =>
    z.object({ messageId: z.string().uuid(), reason: z.string().trim().min(3).max(500) }).parse(d),
  )
  .handler(async ({ data }) => {
    const a = await resolveActor();
    if (a.kind !== "user") return fail(chatErrorMessage("guests_cannot"));
    return friendly(
      await rpc<string>("chat_report", {
        _reporter: a.userId,
        _message_id: data.messageId,
        _target_user: null,
        _target_guest: null,
        _reason: data.reason,
      }),
    );
  });

export const editChatMessage = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) =>
    z.object({ messageId: z.string().uuid(), body: z.string().trim().min(1).max(2000) }).parse(d),
  )
  .handler(async ({ data }) => {
    const a = await resolveActor();
    if (a.kind === "none") return fail(chatErrorMessage("not_signed_in"));
    return friendly(
      await rpc<DbMessage>("chat_edit_message", {
        _user_id: a.userId,
        _guest_id: a.guestId,
        _message_id: data.messageId,
        _body: data.body,
      }),
    );
  });

export const createChatRoom = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) =>
    z
      .object({
        name: z.string().trim().min(2).max(60),
        slug: z.string().regex(/^[a-z0-9-]{2,40}$/),
        description: z.string().max(280),
        private: z.boolean(),
        password: z.string().max(100).nullable(),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    const a = await resolveActor();
    if (a.kind !== "user") return fail(chatErrorMessage("guests_cannot"));
    return friendly(
      await rpc<string>("chat_create_room", {
        _actor: a.userId,
        _name: data.name,
        _slug: data.slug,
        _description: data.description,
        _visibility: data.private ? "private" : "public",
        _allow_guests: null,
        _password: data.password,
      }),
    );
  });

export const getChatPermissions = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        roomId: z.string().uuid().nullable(),
        conversationId: z.string().uuid().nullable().optional(),
      })
      .parse(d),
  )
  .handler(async ({ context, data }) => {
    const staff = await context.supabase.rpc("chat_is_staff");
    const room = data.roomId
      ? await context.supabase.rpc("chat_can_moderate_room", { _room_id: data.roomId })
      : null;
    const sendPermission = data.conversationId
      ? await context.supabase.rpc("chat_can_send_typing", { _topic: `dm:${data.conversationId}` })
      : null;
    if (staff.error || room?.error || sendPermission?.error)
      throw new Error("Chat permissions could not be checked.");
    return {
      canModerate: staff.data === true || room?.data === true,
      canSend: data.conversationId ? sendPermission?.data === true : true,
    };
  });

export const moderateChat = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        roomId: z.string().uuid().nullable(),
        messageId: z.string().uuid(),
        action: z.enum(["warn", "mute", "unmute", "kick", "ban", "unban", "delete_message"]),
        reason: z.string().max(500),
        minutes: z.number().int().positive().max(525600).nullable(),
      })
      .parse(d),
  )
  .handler(async ({ context, data }) => {
    // Verify rank as the caller BEFORE loading privileged operations. The V5 function rechecks rank and targets.
    const { data: message, error } = await context.supabase
      .from("chat_messages")
      .select("room_id,sender_user_id,sender_guest_id")
      .eq("id", data.messageId)
      .maybeSingle();
    if (error || !message || message.room_id !== data.roomId)
      return fail(chatErrorMessage("forbidden"));
    const staff = await context.supabase.rpc("chat_is_staff");
    const room = message.room_id
      ? await context.supabase.rpc("chat_can_moderate_room", { _room_id: message.room_id })
      : null;
    if (staff.data !== true && room?.data !== true) return fail(chatErrorMessage("forbidden"));
    return friendly(
      await rpc<string>("chat_moderate", {
        _actor: context.userId,
        _action: data.action,
        _room_id: message.room_id,
        _target_user: message.sender_user_id,
        _target_guest: message.sender_guest_id,
        _message_id: data.messageId,
        _reason: data.reason || null,
        _duration: data.minutes ? `${data.minutes} minutes` : null,
      }),
    );
  });

export const getChatProfile = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("profiles")
      .select("username,display_name,avatar_url,gender,bio")
      .eq("id", context.userId)
      .single();
    return error ? fail(chatErrorMessage(error.message)) : { ok: true as const, data };
  });

export const saveChatProfile = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        displayName: nicknameSchema,
        username: usernameSchema.nullable(),
        bio: z.string().max(280),
        gender: z.enum(["male", "female", "other"]).nullable(),
      })
      .parse(d),
  )
  .handler(async ({ context, data }) => {
    const { error } = await context.supabase
      .from("profiles")
      .update({
        display_name: data.displayName,
        username: data.username,
        bio: data.bio,
        gender: data.gender,
      })
      .eq("id", context.userId);
    return error
      ? fail("Profile couldn't be saved. Check that your username is available.")
      : { ok: true as const, data: null };
  });

export const getChatUserSettings = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const [settings, blocks, config, defaults] = await Promise.all([
      context.supabase
        .from("chat_user_settings")
        .select("dm_privacy")
        .eq("user_id", context.userId)
        .maybeSingle(),
      context.supabase
        .from("chat_user_blocks")
        .select("blocked_id")
        .eq("blocker_id", context.userId),
      context.supabase.rpc("chat_get_client_settings"),
      supabaseAdmin
        .from("chat_settings")
        .select("dm_default_privacy,dm_allow_nobody_option")
        .eq("id", true)
        .single(),
    ]);
    if (settings.error || blocks.error || config.error || defaults.error)
      throw new Error("Privacy settings are unavailable. Please try again.");
    return {
      privacy: settings.data?.dm_privacy ?? defaults.data?.dm_default_privacy ?? "everyone",
      allowNobody: defaults.data?.dm_allow_nobody_option === true,
      blockedIds: (blocks.data ?? []).map((b) => b.blocked_id),
      config: config.data,
    };
  });

export const setChatDmPrivacy = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ value: z.enum(["everyone", "nobody"]) }).parse(d))
  .handler(async ({ context, data }) =>
    friendly(
      await rpc<null>("chat_set_dm_privacy", { _user_id: context.userId, _value: data.value }),
    ),
  );

export const getChatReceipts = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ target }).parse(d))
  .handler(async ({ context, data }) => {
    let q = context.supabase
      .from("chat_read_pointers")
      .select("user_id,last_read_seq")
      .neq("user_id", context.userId);
    q = data.target.roomId
      ? q.eq("room_id", data.target.roomId)
      : q.eq("conversation_id", data.target.conversationId ?? "");
    const { data: pointers, error } = await q;
    return error ? [] : (pointers ?? []);
  });

export const inviteChatMember = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        roomId: z.string().uuid(),
        userId: z.string().uuid(),
        role: z.enum(["member", "moderator"]),
      })
      .parse(d),
  )
  .handler(async ({ context, data }) => {
    const { data: allowed } = await context.supabase.rpc("chat_can_moderate_room", {
      _room_id: data.roomId,
    });
    if (!allowed) return fail(chatErrorMessage("forbidden"));
    return friendly(
      await rpc<null>("chat_add_room_member", {
        _actor: context.userId,
        _room_id: data.roomId,
        _user_id: data.userId,
        _role: data.role,
      }),
    );
  });

export const listChatSafety = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ roomId: z.string().uuid().nullable() }).parse(d))
  .handler(async ({ context, data }) => {
    // All projections use the caller's RLS client; no staff role supplied by the browser.
    const staff = await context.supabase.rpc("chat_is_staff");
    let logs = context.supabase
      .from("chat_moderation_actions")
      .select("id,action,reason,created_at,expires_at")
      .order("created_at", { ascending: false })
      .limit(50);
    if (data.roomId) logs = logs.eq("room_id", data.roomId);
    const [reports, actions] = await Promise.all([
      context.supabase
        .from("chat_reports")
        .select("id,reason,status,created_at,message_id")
        .order("created_at", { ascending: false })
        .limit(50),
      logs,
    ]);
    if (staff.error || reports.error || actions.error)
      throw new Error("Moderation records could not be loaded. Please retry.");
    return {
      isStaff: staff.data === true,
      reports: reports.data ?? [],
      actions: actions.data ?? [],
    };
  });

export const resolveChatReport = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        reportId: z.string().uuid(),
        status: z.enum(["open", "reviewing", "resolved", "dismissed"]),
      })
      .parse(d),
  )
  .handler(async ({ context, data }) => {
    const { data: staff } = await context.supabase.rpc("chat_is_staff");
    if (!staff) return fail(chatErrorMessage("forbidden"));
    return friendly(
      await rpc<null>("chat_resolve_report", {
        _actor: context.userId,
        _report_id: data.reportId,
        _status: data.status,
      }),
    );
  });
