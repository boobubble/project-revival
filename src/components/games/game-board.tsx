import { useState } from "react";
import { TransformWrapper, TransformComponent } from "react-zoom-pan-pinch";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { MONOPOLY_BOARD } from "@/lib/games/monopoly-board";
import type { GameRoom } from "@/lib/games/contracts";
const object = (v: unknown): Record<string, unknown> =>
  v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
const number = (v: unknown) => (typeof v === "number" ? v : 0);
export function GameBoard({
  room,
  userId,
  busy,
  action,
}: {
  room: GameRoom;
  userId: string;
  busy: boolean;
  action: (type: string, payload?: Record<string, unknown>) => void;
}) {
  const [color, setColor] = useState("red");
  const [amount, setAmount] = useState("1");
  const [space, setSpace] = useState(0);
  const [target, setTarget] = useState("");
  const [offer, setOffer] = useState("0");
  const [request, setRequest] = useState("0");
  const [offerProperties, setOfferProperties] = useState("");
  const [requestProperties, setRequestProperties] = useState("");
  const state = room.gameState;
  if (!state) return null;
  const data = state.gameSpecificState;
  const positions = object(data["positions"]);
  const tokens = object(data["tokens"]);
  const hands = object(data["hands"]);
  const myHand = Array.isArray(hands[userId]) ? (hands[userId] as unknown[]) : [];
  const turn = state.activePlayerId === userId;
  const disabled = busy || room.status !== "PLAYING";
  const move = (type: string, payload: Record<string, unknown> = {}) => action(type, payload);
  const grid =
    room.gameType === "SNAKES_LADDERS"
      ? 100
      : room.gameType === "MONOPOLY"
        ? MONOPOLY_BOARD.length
        : room.maxPlayers === 6
          ? 84
          : 58;
  const snakes = object(data["snakes"]);
  const ladders = object(data["ladders"]);
  const cells = Array.from({ length: grid }, (_, i) =>
    room.gameType === "SNAKES_LADDERS"
      ? 100 - Math.floor(i / 10) * 10 - (Math.floor(i / 10) % 2 === 0 ? i % 10 : 9 - (i % 10))
      : i,
  );
  const properties = object(data["properties"]);
  return (
    <section className="space-y-4" aria-label={`${room.gameType} game board`}>
      <p className="text-sm text-muted-foreground">
        {room.status === "ENDED"
          ? "Match complete"
          : `${room.players.find((p) => p.id === state.activePlayerId)?.name ?? "Player"}'s turn`}{" "}
        · {state.subState.replaceAll("_", " ")} · Dice:{" "}
        {number(data["lastRoll"]) || String(data["diceRoll"] ?? "—")}
      </p>
      {room.gameType === "UNO" ? (
        <div className="rounded-xl border border-border bg-secondary/40 p-5">
          <p className="mb-4">
            Top card:{" "}
            {String(
              object((Array.isArray(data["discardPile"]) ? data["discardPile"] : []).at(-1))[
                "color"
              ] ?? "",
            )}{" "}
            {String(
              object((Array.isArray(data["discardPile"]) ? data["discardPile"] : []).at(-1))[
                "value"
              ] ?? "",
            )}{" "}
            · Current color: {String(data["currentColor"] ?? "")}
          </p>
          <label className="text-sm">
            Wild color{" "}
            <select
              aria-label="Wild color"
              className="rounded border border-border bg-background p-2"
              value={color}
              onChange={(e) => setColor(e.target.value)}
            >
              {["red", "blue", "green", "yellow"].map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
          <div className="mt-4 flex flex-wrap gap-2">
            {myHand.map((raw, index) => {
              const card = object(raw);
              return (
                <Button
                  key={index}
                  variant="outline"
                  disabled={disabled || !turn}
                  onClick={() => move("PLAY_CARD", { cardIndex: index, selectedColor: color })}
                >
                  {String(card["color"])} {String(card["value"])}
                </Button>
              );
            })}
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button disabled={disabled || !turn} onClick={() => move("DRAW_CARD")}>
              Draw / pass
            </Button>
            <Button variant="outline" disabled={disabled} onClick={() => move("DECLARE_UNO")}>
              Declare UNO
            </Button>
            {room.players
              .filter((p) => p.id !== userId)
              .map((p) => (
                <Button
                  key={p.id}
                  variant="outline"
                  disabled={disabled}
                  onClick={() => move("CHALLENGE_UNO", { targetPlayerId: p.id })}
                >
                  Challenge {p.name}
                </Button>
              ))}
          </div>
        </div>
      ) : (
        <TransformWrapper
          minScale={0.75}
          maxScale={3}
          wheel={{ step: 0.05 }}
          doubleClick={{ disabled: true }}
        >
          {({ zoomIn, zoomOut, resetTransform }) => (
            <>
              <div className="flex gap-2">
                <Button size="sm" variant="outline" onClick={() => zoomIn()}>
                  Zoom in
                </Button>
                <Button size="sm" variant="outline" onClick={() => zoomOut()}>
                  Zoom out
                </Button>
                <Button size="sm" variant="ghost" onClick={() => resetTransform()}>
                  Reset board
                </Button>
              </div>
              <div className="overflow-hidden rounded-xl border border-border bg-secondary/30">
                <TransformComponent
                  wrapperStyle={{ width: "100%", minHeight: 360 }}
                  contentStyle={{ width: "100%" }}
                >
                  <div
                    className={`grid w-full min-w-[420px] gap-1 p-3 ${room.gameType === "SNAKES_LADDERS" ? "grid-cols-10" : "grid-cols-8"}`}
                  >
                    {cells.map((cell) => (
                      <button
                        type="button"
                        key={cell}
                        aria-label={`Space ${cell}`}
                        onClick={() => setSpace(cell)}
                        className={`min-h-12 rounded border p-1 text-xs ${space === cell ? "border-primary bg-primary/15" : "border-border bg-card"}`}
                      >
                        <span>
                          {room.gameType === "MONOPOLY" ? MONOPOLY_BOARD[cell]?.name : cell}
                        </span>
                        {snakes[String(cell)] ? (
                          <span className="block text-destructive">
                            ↓ {String(snakes[String(cell)])}
                          </span>
                        ) : null}
                        {ladders[String(cell)] ? (
                          <span className="block text-primary">
                            ↑ {String(ladders[String(cell)])}
                          </span>
                        ) : null}
                        {room.players.map((p) => {
                          const ts = Array.isArray(tokens[p.id]) ? (tokens[p.id] as unknown[]) : [];
                          const n =
                            room.gameType === "LUDO"
                              ? ts.filter((t) => t === cell).length
                              : positions[p.id] === cell
                                ? 1
                                : 0;
                          return n ? (
                            <span
                              key={p.id}
                              className="block truncate font-semibold text-primary"
                              title={p.name}
                            >
                              {p.name.slice(0, 2)}
                              {n > 1 ? ` ×${n}` : ""}
                            </span>
                          ) : null;
                        })}
                        {room.gameType === "MONOPOLY" &&
                        object(properties[String(cell)])["ownerId"] ? (
                          <span className="block truncate">
                            {
                              room.players.find(
                                (p) => p.id === object(properties[String(cell)])["ownerId"],
                              )?.name
                            }
                          </span>
                        ) : null}
                      </button>
                    ))}
                  </div>
                </TransformComponent>
              </div>
            </>
          )}
        </TransformWrapper>
      )}
      {room.gameType !== "UNO" ? (
        <div className="flex flex-wrap gap-2">
          <Button disabled={disabled || !turn} onClick={() => move("ROLL_DICE")}>
            Roll dice
          </Button>
          {room.gameType === "LUDO"
            ? Array.from({ length: 4 }, (_, index) => (
                <Button
                  key={index}
                  variant="outline"
                  disabled={disabled || !turn}
                  onClick={() => move("MOVE_TOKEN", { tokenIndex: index })}
                >
                  Move token {index + 1} (
                  {String((Array.isArray(tokens[userId]) ? tokens[userId] : [])[index] ?? "base")})
                </Button>
              ))
            : null}
        </div>
      ) : null}
      {room.gameType === "MONOPOLY" ? (
        <div className="space-y-3 rounded-xl border border-border p-4">
          <p className="text-sm">
            Selected property: {MONOPOLY_BOARD[space]?.name}. Cash is match-only, not Yaarzo XP.
          </p>
          <div className="flex flex-wrap gap-2">
            {["BUY_PROPERTY", "END_TURN", "PAY_JAIL_FINE", "DECLARE_BANKRUPTCY", "FOLD"].map(
              (type) => (
                <Button key={type} variant="outline" disabled={disabled} onClick={() => move(type)}>
                  {type.toLowerCase().replaceAll("_", " ")}
                </Button>
              ),
            )}
            {["MORTGAGE", "UNMORTGAGE", "SELL_PROPERTY", "BUILD_HOUSE", "SELL_HOUSE"].map(
              (type) => (
                <Button
                  key={type}
                  variant="outline"
                  disabled={disabled}
                  onClick={() => move(type, { spaceIndex: space })}
                >
                  {type.toLowerCase().replaceAll("_", " ")}
                </Button>
              ),
            )}
          </div>
          <div className="flex gap-2">
            <Input
              aria-label="Auction bid"
              type="number"
              min={1}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
            <Button disabled={disabled} onClick={() => move("BID", { amount: Number(amount) })}>
              Bid
            </Button>
          </div>
          <select
            aria-label="Trade with"
            value={target}
            onChange={(e) => setTarget(e.target.value)}
            className="w-full rounded border border-border bg-background p-2"
          >
            <option value="">Trade with…</option>
            {room.players
              .filter((p) => p.id !== userId)
              .map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
          </select>
          <div className="grid gap-2 sm:grid-cols-2">
            <Input
              aria-label="Offer cash"
              type="number"
              min={0}
              value={offer}
              onChange={(e) => setOffer(e.target.value)}
            />
            <Input
              aria-label="Request cash"
              type="number"
              min={0}
              value={request}
              onChange={(e) => setRequest(e.target.value)}
            />
            <Input
              aria-label="Offer property numbers"
              placeholder="Offer property numbers, comma separated"
              value={offerProperties}
              onChange={(e) => setOfferProperties(e.target.value)}
            />
            <Input
              aria-label="Request property numbers"
              placeholder="Request property numbers, comma separated"
              value={requestProperties}
              onChange={(e) => setRequestProperties(e.target.value)}
            />
          </div>
          <div className="flex flex-wrap gap-2">
            {["INITIATE_TRADE", "COUNTER_TRADE", "ACCEPT_TRADE", "REJECT_TRADE"].map((type) => (
              <Button
                key={type}
                variant="outline"
                disabled={disabled}
                onClick={() =>
                  move(type, {
                    targetPlayerId: target,
                    offer: {
                      cash: Number(offer),
                      properties: offerProperties ? offerProperties.split(",").map(Number) : [],
                    },
                    request: {
                      cash: Number(request),
                      properties: requestProperties ? requestProperties.split(",").map(Number) : [],
                    },
                  })
                }
              >
                {type.toLowerCase().replaceAll("_", " ")}
              </Button>
            ))}
          </div>
        </div>
      ) : null}
    </section>
  );
}
