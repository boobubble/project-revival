import { beforeEach, describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
const m = vi.hoisted(() => ({
  identity: "admin" as string | null,
  load: vi.fn(),
  save: vi.fn(),
  tick: vi.fn(),
}));
vi.mock("@/lib/social/identity", () => ({ useSocialIdentity: () => ({ id: m.identity }) }));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/lib/ai-chatroom/room.functions", () => ({
  getAiRoom: m.load,
  changeAiRoom: m.save,
  tickAiRoom: m.tick,
}));
vi.mock("@/components/ai-social/workspace", () => ({
  Choice: ({
    label,
    value,
    options,
    onChange,
  }: {
    label: string;
    value: string;
    options: string[];
    onChange: (v: string) => void;
  }) => (
    <label>
      {label}
      <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map((o) => (
          <option key={o}>{o}</option>
        ))}
      </select>
    </label>
  ),
}));
import { AiChatroomWorkspace } from "@/components/ai-chatroom/workspace";
import { defaultRoomSettings } from "@/lib/ai-chatroom/contracts";
import { AI_ROOM_PROFILES } from "@/lib/ai-chatroom/profiles";
const snap = () => ({
  settings: defaultRoomSettings,
  profiles: AI_ROOM_PROFILES.map((p) => ({
    ...p,
    memberId: null,
    online: false,
    roomId: null,
    nextTransition: null,
  })),
  rooms: [{ id: "11111111-1111-4111-8111-111111111111", name: "Public Lobby", enabled: false }],
  usage: { requests: 0, cost: 0, inputTokens: 0, outputTokens: 0, p50: null, p95: null },
  activity: [],
});
function open() {
  return render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <AiChatroomWorkspace />
    </QueryClientProvider>,
  );
}
beforeEach(() => {
  vi.resetAllMocks();
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  m.identity = "admin";
  m.load.mockResolvedValue(snap());
  m.save.mockResolvedValue({ saved: true });
});
describe("AI room administration", () => {
  it("denies signed-out users without loading private data", () => {
    m.identity = null;
    open();
    expect(screen.getByText("Administrator sign-in required")).toBeInTheDocument();
    expect(m.load).not.toHaveBeenCalled();
  });
  it("shows the prepared pool honestly when contracts are missing", async () => {
    m.load.mockRejectedValue(new Error("AI room contracts are not installed."));
    open();
    expect(await screen.findByText("Prepared profile pool · 50 AI profiles")).toBeInTheDocument();
    expect(screen.getAllByRole("article")).toHaveLength(50);
    expect(screen.getByRole("button", { name: "Pause all AI activity" })).toBeDisabled();
  });
  it("submits pause and persists real controls", async () => {
    open();
    await screen.findByRole("button", { name: "Save AI room settings" });
    fireEvent.click(screen.getByRole("button", { name: "Pause all AI activity" }));
    await waitFor(() => expect(m.save).toHaveBeenCalledWith({ data: { action: "pause" } }));
  });
  it("rejects 31 online profiles without a backend write", async () => {
    open();
    await screen.findByRole("button", { name: "Save AI room settings" });
    fireEvent.change(screen.getByLabelText("Maximum online (0–30)"), { target: { value: "31" } });
    fireEvent.click(screen.getByRole("button", { name: "Save AI room settings" }));
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(m.save).not.toHaveBeenCalled();
  });
  it("saves profile personality and optional language independently", async () => {
    open();
    await screen.findByRole("button", { name: "Save AI profile" });
    fireEvent.change(screen.getByLabelText("Stable personality"), { target: { value: "Shy" } });
    fireEvent.change(screen.getByLabelText("Optional preferred language"), {
      target: { value: "Hinglish" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save AI profile" }));
    await waitFor(() =>
      expect(m.save).toHaveBeenCalledWith({
        data: {
          action: "profile",
          profile: expect.objectContaining({ personality: "Shy", language: "Hinglish" }),
        },
      }),
    );
  });
});
