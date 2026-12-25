import { Suspense, lazy, useEffect, useRef, useState } from "react";
import { ClientOnly, Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Dice5, Trophy, Users, History, Lock, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useSocialIdentity } from "@/lib/social/identity";
import { gameNames, gameTypes, roomSchema, type GameType } from "@/lib/games/contracts";
import { getGameRecords } from "@/lib/games/games.functions";
import { gameCommandRetry, type PendingGameCommand } from "@/lib/games/recovery";
import { useMultiplayer } from "@/lib/games/use-multiplayer";
const Board = lazy(() => import("./game-board").then((m) => ({ default: m.GameBoard })));
export function GamesHub({
  roomId,
  invitation,
  game,
  tab,
  page,
}: {
  roomId?: string;
  invitation?: string;
  game?: string;
  tab?: string;
  page?: number;
}) {
  const { id, revision } = useSocialIdentity();
  const live = useMultiplayer(id, revision, roomId);
  const [chosen, setChosen] = useState<GameType>("LUDO");
  const [privateRoom, setPrivateRoom] = useState(true);
  const [limit, setLimit] = useState(4);
  const [join, setJoin] = useState(roomId ?? "");
  const [token, setToken] = useState(invitation ?? "");
  const [friend, setFriend] = useState("");
  const [invite, setInvite] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [rooms, setRooms] = useState<
    { id: string; gameType: GameType; players: number; maxPlayers: number }[]
  >([]);
  const pending = useRef<PendingGameCommand | null>(null);
  const epoch = useRef(0);
  const target = live.room?.id;
  const selected = gameTypes.find((g) => g === game);
  const section = tab === "friends" ? "friends" : tab === "history" ? "history" : "global";
  const p = Math.min(1000, Math.max(0, page ?? 0));
  const read = useServerFn(getGameRecords);
  const nav = useNavigate();
  const records = useQuery({
    queryKey: ["social", "games", revision, id, selected, section, p, live.room?.status],
    queryFn: () =>
      read({
        data: { ...(selected ? { game: selected } : {}), friends: section === "friends", page: p },
      }),
    enabled: !!id,
  });
  useEffect(() => {
    epoch.current++;
    setError("");
    setInvite("");
    setRooms([]);
    setBusy(false);
    pending.current = null;
  }, [revision, id, target]);
  const run = async (fn: () => Promise<void>) => {
    const current = epoch.current;
    setBusy(true);
    setError("");
    try {
      await fn();
    } catch (e) {
      if (current === epoch.current)
        setError(e instanceof Error ? e.message : "Game update failed");
    } finally {
      if (current === epoch.current) setBusy(false);
    }
  };
  const command = async (type: string, extra: Record<string, unknown> = {}) => {
    const currentEpoch = epoch.current;
    const room = live.room;
    if (!room) return;
    pending.current = gameCommandRetry(pending.current, room.id, room.version, type, extra, () =>
      crypto.randomUUID(),
    );
    const response = await live.send("command", {
      roomId: room.id,
      version: pending.current.version,
      requestId: pending.current.requestId,
      type,
      ...extra,
    });
    if (currentEpoch !== epoch.current) return;
    pending.current = null;
    if (response.token) setInvite(response.token);
    if (type === "ACTION") void records.refetch();
  };
  const search = (values: Record<string, unknown>) =>
    void nav({
      to: "/games",
      search: { room: roomId, invite: invitation, game, tab: section, page: p, ...values },
    });
  const ready = live.status === "connected" && !!id;
  return (
    <div className="mx-auto w-full max-w-6xl space-y-6 overflow-auto p-4 sm:p-7">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="mb-1 flex items-center gap-2 text-sm text-primary">
            <Dice5 className="size-4" /> YAARZO GAMES
          </p>
          <h1 className="text-2xl font-semibold">Play together. Stay connected.</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Four games. Your existing Yaarzo identity. Server-verified results.
          </p>
        </div>
        <Button variant="outline" asChild>
          <Link to="/chatroom" search={{}}>
            Back to Chatrooms
          </Link>
        </Button>
      </header>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {gameTypes.map((type, index) => (
          <button
            key={type}
            type="button"
            aria-pressed={chosen === type}
            onClick={() => {
              setChosen(type);
              setLimit(4);
            }}
            className={`rounded-xl border p-5 text-left transition-colors ${chosen === type ? "border-primary bg-primary/10" : "border-border bg-card"}`}
          >
            <Dice5 className="mb-5 size-7 text-primary" />
            <span className="block font-semibold">{gameNames[type]}</span>
            <span className="mt-2 block text-xs text-muted-foreground">
              {
                [
                  "Race your tokens home",
                  "Play your final card",
                  "Build your property empire",
                  "Climb to the finish",
                ][index]
              }
            </span>
          </button>
        ))}
      </div>
      {!id ? (
        <p className="rounded-xl border border-border bg-card p-4">
          {id === undefined ? (
            "Checking your Yaarzo account…"
          ) : (
            <>
              Log in with your Yaarzo account to join multiplayer games.{" "}
              <Link className="text-primary underline" to="/account" search={{ mode: "signin" }}>
                Login
              </Link>
            </>
          )}
        </p>
      ) : null}
      {live.status !== "connected" ? (
        <p role="status" className="rounded-xl border border-border bg-secondary/40 p-4">
          {live.status === "connecting" || live.status === "reconnecting"
            ? "Connecting to multiplayer…"
            : "Live multiplayer needs a connected hosted service. Saved results are checked separately."}
        </p>
      ) : null}
      {error || live.error ? (
        <p role="alert" className="text-destructive">
          {error || live.error}
        </p>
      ) : null}
      {live.room ? (
        <section className="space-y-4 rounded-xl border border-border bg-card p-4">
          <div className="flex flex-wrap justify-between gap-2">
            <h2 className="text-xl font-semibold">
              {gameNames[live.room.gameType]} · {live.room.status.toLowerCase()}
            </h2>
            <span className="text-xs text-muted-foreground">Revision {live.room.version}</span>
          </div>
          <p className="break-all text-xs text-muted-foreground">Room: {live.room.id}</p>
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_260px]">
            <div>
              {live.room.status === "LOBBY" ? (
                <div className="space-y-4">
                  <p>Waiting for players. Everyone must be ready before the host starts.</p>
                  <Button
                    disabled={busy || !ready}
                    onClick={() => void run(() => command("READY", { ready: true }))}
                  >
                    Ready to play
                  </Button>
                  {live.room.hostId === id ? (
                    <Button
                      className="ml-2"
                      disabled={busy || !ready}
                      onClick={() => void run(() => command("START", { bots: 0 }))}
                    >
                      Start match
                    </Button>
                  ) : null}
                  {live.room.hostId === id ? (
                    <div className="flex flex-wrap gap-2">
                      <Input
                        aria-label="Friend Yaarzo ID"
                        placeholder="Friend's Yaarzo ID"
                        value={friend}
                        onChange={(e) => setFriend(e.target.value)}
                      />
                      <Button
                        disabled={busy || !ready || !friend}
                        onClick={() => void run(() => command("INVITE", { target: friend }))}
                      >
                        Invite friend
                      </Button>
                    </div>
                  ) : null}
                  {invite ? (
                    <div>
                      <p className="text-xs">
                        Single-use invitation for this friend. Share privately.
                      </p>
                      <Input
                        readOnly
                        aria-label="Invitation link"
                        value={`/games?room=${live.room.id}&invite=${invite}`}
                      />
                    </div>
                  ) : null}
                </div>
              ) : (
                <ClientOnly fallback={<p>Loading board…</p>}>
                  <Suspense fallback={<p>Loading board…</p>}>
                    <Board
                      key={live.room.id}
                      room={live.room}
                      userId={id ?? ""}
                      busy={busy || !ready}
                      action={(action, payload = {}) =>
                        void run(() => command("ACTION", { action, payload }))
                      }
                    />
                  </Suspense>
                </ClientOnly>
              )}
            </div>
            <aside className="rounded-xl bg-secondary/40 p-4">
              <h3 className="mb-3 flex items-center gap-2 font-semibold">
                <Trophy className="size-4" />
                Live scoreboard
              </h3>
              {live.room.scoreboard.map((row) => (
                <div
                  key={row.id}
                  className="flex justify-between gap-2 border-b border-border py-3 text-sm"
                >
                  <span>
                    {row.rank}. {row.name}
                    {row.winner ? " · Winner" : ""}
                  </span>
                  <span>{row.score}</span>
                </div>
              ))}
              <p className="mt-3 text-xs text-muted-foreground">
                Scores are specific to each game, not XP. Final ranks are saved only at match
                completion.
              </p>
            </aside>
          </div>
        </section>
      ) : (
        <section className="grid gap-4 rounded-xl border border-border bg-card p-4 md:grid-cols-2">
          <div className="space-y-3">
            <h2 className="flex items-center gap-2 font-semibold">
              <Lock className="size-4" />
              Create a room
            </h2>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={privateRoom}
                onChange={(e) => setPrivateRoom(e.target.checked)}
              />
              Private · invitation required
            </label>
            <label className="text-sm">
              Player limit{" "}
              <select
                aria-label="Player limit"
                value={limit}
                onChange={(e) => setLimit(Number(e.target.value))}
                className="rounded border border-border bg-background p-2"
              >
                {(chosen === "LUDO" ? [2, 4, 6] : [2, 3, 4, 5, 6]).map((n) => (
                  <option key={n}>{n}</option>
                ))}
              </select>
            </label>
            <Button
              className="block"
              disabled={!ready || busy}
              onClick={() =>
                void run(async () => {
                  const response = await live.send("create", {
                    gameType: chosen,
                    private: privateRoom,
                    maxPlayers: limit,
                  });
                  const room = response.room ? roomSchema.parse(response.room) : null;
                  if (room) void nav({ to: "/games", search: { room: room.id } });
                })
              }
            >
              Create {gameNames[chosen]} room
            </Button>
          </div>
          <div className="space-y-3">
            <h2 className="flex items-center gap-2 font-semibold">
              <Users className="size-4" />
              Join a room
            </h2>
            <Input
              aria-label="Room ID"
              placeholder="Room ID"
              value={join}
              onChange={(e) => setJoin(e.target.value)}
            />
            <Input
              aria-label="Invitation token"
              placeholder="Private invitation token, if required"
              value={token}
              onChange={(e) => setToken(e.target.value)}
            />
            <Button
              disabled={!ready || busy || !join}
              onClick={() =>
                void run(async () => {
                  const extra = { ...(token ? { token } : {}), payload: {} };
                  pending.current = gameCommandRetry(pending.current, join, 0, "JOIN", extra, () =>
                    crypto.randomUUID(),
                  );
                  const response = await live.send("command", {
                    roomId: join,
                    version: pending.current.version,
                    requestId: pending.current.requestId,
                    type: "JOIN",
                    ...extra,
                  });
                  const room = response.room ? roomSchema.parse(response.room) : null;
                  if (room) void nav({ to: "/games", search: { room: room.id } });
                })
              }
            >
              Join room
            </Button>
            <Button
              variant="ghost"
              disabled={!ready || busy}
              onClick={() =>
                void run(async () => {
                  const response = await live.send("list", {});
                  setRooms(response.rooms ?? []);
                })
              }
            >
              <RefreshCw className="size-4" />
              Find public rooms
            </Button>
            {rooms.map((r) => (
              <Button key={r.id} variant="outline" onClick={() => setJoin(r.id)}>
                Select {gameNames[r.gameType]} room · {r.players}/{r.maxPlayers}
              </Button>
            ))}
          </div>
        </section>
      )}
      <section className="space-y-4 rounded-xl border border-border bg-card p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-xl font-semibold">
            <History className="size-5" />
            Results & leaderboards
          </h2>
          <select
            aria-label="Leaderboard game"
            value={selected ?? ""}
            onChange={(e) => search({ game: e.target.value || undefined, page: 0 })}
            className="rounded border border-border bg-background p-2"
          >
            <option value="">All games · wins</option>
            {gameTypes.map((g) => (
              <option key={g} value={g}>
                {gameNames[g]}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-wrap gap-2">
          {["global", "friends", "history"].map((t) => (
            <Button
              key={t}
              variant={section === t ? "default" : "outline"}
              onClick={() => search({ tab: t, page: 0 })}
            >
              {t === "history"
                ? "My match history"
                : t === "friends"
                  ? "Friends leaderboard"
                  : "Global leaderboard"}
            </Button>
          ))}
        </div>
        {!id ? (
          <p className="text-sm text-muted-foreground">
            Sign in to view saved results and rankings.
          </p>
        ) : records.isPending ? (
          <p role="status" className="text-sm text-muted-foreground">
            Loading game results…
          </p>
        ) : records.isError ? (
          <div className="space-y-2">
            <p role="alert" className="text-sm text-destructive">
              Game results could not be loaded. Your saved history is unchanged.
            </p>
            <Button
              variant="outline"
              disabled={records.isFetching}
              onClick={() => void records.refetch()}
            >
              Retry game results
            </Button>
          </div>
        ) : records.data?.available ? (
          <>
            {section === "history"
              ? records.data.history.map((r) => (
                  <div
                    key={r.match_id}
                    className="flex flex-wrap justify-between gap-2 border-b border-border py-3 text-sm"
                  >
                    <span>
                      {gameNames[r.game_type]} · {r.outcome} · Rank {r.placement}
                    </span>
                    <span>
                      Score {r.score} · {new Date(r.completed_at).toLocaleDateString()}
                    </span>
                  </div>
                ))
              : records.data.rows.map((r) => (
                  <div
                    key={r.user_id}
                    className="flex justify-between gap-3 border-b border-border py-3 text-sm"
                  >
                    <span>
                      {r.rank}. {r.name}
                      {r.user_id === id ? " (you)" : ""}
                    </span>
                    <span>
                      {r.wins} wins · {r.played} matches
                    </span>
                  </div>
                ))}
            {records.data.own ? (
              <p className="text-sm text-primary">
                Your rank: {records.data.own.rank} · {records.data.own.wins} wins ·{" "}
                {records.data.own.played} played · {records.data.own.losses} losses ·{" "}
                {records.data.own.draws} draws
              </p>
            ) : null}
            {!(section === "history" ? records.data.history.length : records.data.rows.length) ? (
              <p className="text-muted-foreground">No completed matches yet.</p>
            ) : null}
          </>
        ) : (
          <p className="text-sm text-muted-foreground">
            Saved game results are unavailable until multiplayer persistence is activated. No sample
            rankings or rewards are shown.
          </p>
        )}
        <div className="flex gap-2">
          <Button variant="outline" disabled={p === 0} onClick={() => search({ page: p - 1 })}>
            Previous
          </Button>
          <Button
            variant="outline"
            disabled={!(section === "history" ? records.data?.historyMore : records.data?.hasMore)}
            onClick={() => search({ page: p + 1 })}
          >
            Next
          </Button>
        </div>
      </section>
    </div>
  );
}
