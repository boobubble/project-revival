import { useCallback, useEffect, useRef, useState } from "react";
import { acceptGameRoom } from "./recovery";
import type { Socket } from "socket.io-client";
import { supabase } from "@/integrations/supabase/client";
import { roomSchema, replySchema, type GameRoom, type GameReply } from "./contracts";
import { useSystemRuntime } from "@/components/admin/system-runtime";
export function useMultiplayer(id: string | null | undefined, revision: number, resumeId?: string) {
  const runtime = useSystemRuntime();
  const configuredUrl = runtime.multiplayer ? (runtime.multiplayer.enabled ? runtime.multiplayer.url : null) : import.meta.env["VITE_YAARZO_MULTIPLAYER_URL"] as string | undefined;
  const socket = useRef<Socket | null>(null);
  const generation = useRef(0);
  const targetRevision = useRef(0);
  const resume = useRef(resumeId);
  const rememberedRoom = useRef<string | undefined>(undefined);
  const [state, setState] = useState<{
    revision: number;
    room: GameRoom | null;
    status: string;
    error: string;
  }>({ revision, room: null, status: "unavailable", error: "" });
  const current =
    state.revision === revision ? state : { revision, room: null, status: "connecting", error: "" };
  const accept = useCallback((value: unknown) => {
    const parsed = roomSchema.safeParse(value);
    if (parsed.success)
      setState((old) => ({
        ...old,
        room: acceptGameRoom(old.room, parsed.data, rememberedRoom.current),
      }));
  }, []);
  useEffect(() => {
    const epoch = ++generation.current;
    let live = true;
    const url = configuredUrl;
    setState({ revision, room: null, status: url && id ? "connecting" : "unavailable", error: "" });
    if (!url || !id) return;
    void (async () => {
      const { io } = await import("socket.io-client");
      if (!live) return;
      const s = io(url, {
        autoConnect: false,
        auth: (done) => {
          void supabase.auth
            .getSession()
            .then(({ data }) => done({ token: data.session?.access_token ?? "" }));
        },
      });
      socket.current = s;
      s.on("connect", () => {
        if (!live) return;
        setState((old) => ({ ...old, status: "connected", error: "" }));
        const roomId = rememberedRoom.current ?? resume.current;
        const selection = targetRevision.current;
        if (roomId)
          s.timeout(8000).emit("resume", roomId, (error: Error | null, value: unknown) => {
            if (!live || epoch !== generation.current || selection !== targetRevision.current)
              return;
            const parsed = replySchema.safeParse(value);
            if (!error && parsed.success && parsed.data.ok) {
              rememberedRoom.current = roomId;
              accept(parsed.data.room);
            } else setState((old) => ({ ...old, room: null, error: "Room unavailable" }));
          });
      });
      s.on("room", (room: unknown) => {
        if (live) accept(room);
      });
      s.on("room_error", (error: string) => {
        if (live) setState((old) => ({ ...old, error, room: null, status: "unavailable" }));
      });
      s.on("disconnect", () => {
        if (live) setState((old) => ({ ...old, status: "reconnecting" }));
      });
      s.on("connect_error", () => {
        if (live)
          setState((old) => ({
            ...old,
            status: "unavailable",
            error: "Multiplayer service could not be reached. Your Yaarzo account is unchanged.",
          }));
      });
      s.connect();
    })().catch(() => {
      if (live)
        setState((old) => ({ ...old, status: "unavailable", error: "Multiplayer unavailable" }));
    });
    return () => {
      live = false;
      generation.current = epoch + 1;
      rememberedRoom.current = undefined;
      socket.current?.disconnect();
      socket.current = null;
    };
  }, [id, revision, accept, configuredUrl]);
  useEffect(() => {
    resume.current = resumeId;
    const selection = ++targetRevision.current;
    if (!resumeId || rememberedRoom.current === resumeId) return;
    rememberedRoom.current = resumeId;
    setState((old) => ({ ...old, room: null }));
    const s = socket.current;
    if (!s?.connected) return;
    s.timeout(8000).emit("resume", resumeId, (error: Error | null, value: unknown) => {
      if (selection !== targetRevision.current || s !== socket.current) return;
      const reply = replySchema.safeParse(value);
      if (!error && reply.success && reply.data.ok) accept(reply.data.room);
      else setState((old) => ({ ...old, error: "Room could not be resumed", room: null }));
    });
  }, [resumeId, accept]);
  const send = useCallback(
    async (event: string, input: unknown) => {
      const s = socket.current;
      const epoch = generation.current;
      const selection = targetRevision.current;
      if (!s?.connected) throw Error("Multiplayer service unavailable");
      const reply = await new Promise<GameReply>((resolve, reject) =>
        s.timeout(8000).emit(event, input, (error: Error | null, response: unknown) => {
          if (error) {
            reject(Error("No acknowledgment; reconnect and retry the same request"));
            return;
          }
          const parsed = replySchema.safeParse(response);
          if (parsed.success) resolve(parsed.data);
          else reject(Error("Invalid multiplayer response"));
        }),
      );
      if (
        epoch !== generation.current ||
        s !== socket.current ||
        selection !== targetRevision.current
      )
        throw Error("Account or room changed");
      if (!reply.ok) throw Error(reply.error ?? "Game update failed");
      if (reply.room) {
        const parsed = roomSchema.parse(reply.room);
        rememberedRoom.current = parsed.id;
        accept(parsed);
      }
      return reply;
    },
    [accept],
  );
  return { ...current, send };
}
