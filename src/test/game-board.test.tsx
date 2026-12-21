import type { ReactNode } from "react";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import { afterEach, it, expect, vi } from "vitest";
import { GameBoard } from "@/components/games/game-board";
import type { GameRoom } from "@/lib/games/contracts";
vi.mock("react-zoom-pan-pinch", () => ({
  TransformWrapper: ({
    children,
  }: {
    children: (tools: {
      zoomIn: () => void;
      zoomOut: () => void;
      resetTransform: () => void;
    }) => ReactNode;
  }) => children({ zoomIn: vi.fn(), zoomOut: vi.fn(), resetTransform: vi.fn() }),
  TransformComponent: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));
afterEach(cleanup);
const base: GameRoom = {
  id: "11111111-1111-4111-8111-111111111111",
  version: 1,
  hostId: "host",
  gameType: "LUDO",
  private: true,
  maxPlayers: 2,
  status: "PLAYING",
  matchId: "match",
  players: [
    { id: "host", name: "Host", isBot: false, ready: true },
    { id: "friend", name: "Friend", isBot: false, ready: true },
  ],
  gameState: {
    activePlayerId: "host",
    subState: "WAITING_FOR_ROLL",
    winnerId: null,
    gameSpecificState: {},
  },
  scoreboard: [],
};
it("Ludo sends a scoped token index, not a client score", () => {
  const action = vi.fn();
  render(
    <GameBoard
      room={{
        ...base,
        gameState: { ...base.gameState!, gameSpecificState: { tokens: { host: [-1, 2, 3, 4] } } },
      }}
      userId="host"
      busy={false}
      action={action}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: "Move token 2 (2)" }));
  expect(action).toHaveBeenCalledWith("MOVE_TOKEN", { tokenIndex: 1 });
});
it("Snakes & Ladders sends only an authoritative roll request", () => {
  const action = vi.fn();
  render(
    <GameBoard
      room={{ ...base, gameType: "SNAKES_LADDERS" }}
      userId="host"
      busy={false}
      action={action}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: "Roll dice" }));
  expect(action).toHaveBeenCalledWith("ROLL_DICE", {});
});
it("UNO submits own card index with selected wild color", () => {
  const action = vi.fn();
  render(
    <GameBoard
      room={{
        ...base,
        gameType: "UNO",
        gameState: {
          ...base.gameState!,
          gameSpecificState: { hands: { host: [{ color: "wild", value: "wild" }], friend: 7 } },
        },
      }}
      userId="host"
      busy={false}
      action={action}
    />,
  );
  fireEvent.change(screen.getByLabelText("Wild color"), { target: { value: "blue" } });
  fireEvent.click(screen.getByRole("button", { name: "wild wild" }));
  expect(action).toHaveBeenCalledWith("PLAY_CARD", { cardIndex: 0, selectedColor: "blue" });
});
it("Monopoly sends the chosen property index and numeric bid", () => {
  const action = vi.fn();
  render(
    <GameBoard
      room={{ ...base, gameType: "MONOPOLY" }}
      userId="host"
      busy={false}
      action={action}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: "Space 3" }));
  fireEvent.click(screen.getByRole("button", { name: "mortgage" }));
  expect(action).toHaveBeenCalledWith("MORTGAGE", { spaceIndex: 3 });
  fireEvent.change(screen.getByLabelText("Auction bid"), { target: { value: "40" } });
  fireEvent.click(screen.getByRole("button", { name: "Bid" }));
  expect(action).toHaveBeenCalledWith("BID", { amount: 40 });
});
it("Completed matches cannot emit another move", () => {
  const action = vi.fn();
  render(
    <GameBoard room={{ ...base, status: "ENDED" }} userId="host" busy={false} action={action} />,
  );
  fireEvent.click(screen.getByRole("button", { name: "Roll dice" }));
  expect(action).not.toHaveBeenCalled();
});
