import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const state = vi.hoisted(() => ({
  kind: "user",
  logout: vi.fn(),
  cancel: vi.fn(),
  clear: vi.fn(),
  navigate: vi.fn(),
}));
vi.mock("@/hooks/use-yaarzo-chat", () => ({
  useYaarzoChat: () => ({ me: { kind: state.kind }, signOut: state.logout }),
}));
vi.mock("@tanstack/react-query", () => ({
  useQueryClient: () => ({ cancelQueries: state.cancel, clear: state.clear }),
}));
vi.mock("@tanstack/react-router", () => ({ useNavigate: () => state.navigate }));
import { ChatProvider, useChat } from "@/components/chat/chat-context";
function Probe() {
  const chat = useChat();
  return <button onClick={() => void chat.signOut()}>Logout</button>;
}
beforeEach(() => {
  state.kind = "user";
  state.logout.mockResolvedValue(true);
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});
describe("secure Chatrooms logout navigation", () => {
  it("cancels and clears private queries before logout and replaces history with the homepage", async () => {
    render(
      <ChatProvider>
        <Probe />
      </ChatProvider>,
    );
    fireEvent.click(screen.getByRole("button"));
    await waitFor(() => expect(state.navigate).toHaveBeenCalledWith({ to: "/", replace: true }));
    expect(state.cancel.mock.invocationCallOrder[0]).toBeLessThan(
      state.clear.mock.invocationCallOrder[0]!,
    );
    expect(state.clear.mock.invocationCallOrder[0]).toBeLessThan(
      state.logout.mock.invocationCallOrder[0]!,
    );
  });
  it("does not pretend a failed logout succeeded", async () => {
    state.logout.mockResolvedValue(false);
    render(
      <ChatProvider>
        <Probe />
      </ChatProvider>,
    );
    fireEvent.click(screen.getByRole("button"));
    await waitFor(() => expect(state.logout).toHaveBeenCalledOnce());
    expect(state.navigate).not.toHaveBeenCalled();
  });
  it("keeps existing guest session exit in the guest-accessible chat", async () => {
    state.kind = "guest";
    render(
      <ChatProvider>
        <Probe />
      </ChatProvider>,
    );
    fireEvent.click(screen.getByRole("button"));
    await waitFor(() => expect(state.logout).toHaveBeenCalledOnce());
    expect(state.navigate).not.toHaveBeenCalled();
  });
});
