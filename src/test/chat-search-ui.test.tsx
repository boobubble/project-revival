import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const mock = vi.hoisted(() => ({
  search: vi.fn(),
  scope: "alice:room",
  target: { roomId: "room", conversationId: null },
}));
vi.mock("@/components/chat/chat-context", () => ({
  useChat: () => ({ target: mock.target, searchMessages: mock.search, searchScope: mock.scope }),
}));
import { MessageSearch } from "@/components/chat/message-search";
beforeEach(() => {
  vi.useFakeTimers();
  mock.scope = "alice:room";
  mock.search.mockResolvedValue({
    ok: true,
    data: { messages: [], nextBeforeSeq: null, scanned: 0 },
  });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.resetAllMocks();
});
describe("search isolation", () => {
  it("debounces requests and ignores an earlier query completion", async () => {
    let finish: ((value: unknown) => void) | undefined;
    mock.search.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    render(<MessageSearch onClose={() => undefined} />);
    fireEvent.change(screen.getByRole("textbox", { name: "Search messages" }), {
      target: { value: "old" },
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(319);
    });
    expect(mock.search).not.toHaveBeenCalled();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1);
    });
    expect(mock.search).toHaveBeenCalledOnce();
    fireEvent.change(screen.getByRole("textbox", { name: "Search messages" }), {
      target: { value: "new" },
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(320);
    });
    await act(async () =>
      finish?.({
        ok: true,
        data: {
          messages: [
            { id: "old", senderName: "Alice", body: "private old result", createdAt: "2026-12-13" },
          ],
          nextBeforeSeq: null,
          scanned: 1,
        },
      }),
    );
    expect(screen.queryByText("private old result")).toBeNull();
  });
  it("rejects an old account completion after the auth revision changes", async () => {
    let finish: ((value: unknown) => void) | undefined;
    mock.search.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    const view = render(<MessageSearch onClose={() => undefined} />);
    fireEvent.change(screen.getByRole("textbox", { name: "Search messages" }), {
      target: { value: "hello" },
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(320);
    });
    mock.scope = "bob:room";
    view.rerender(<MessageSearch onClose={() => undefined} />);
    await act(async () =>
      finish?.({
        ok: true,
        data: {
          messages: [
            { id: "alice", senderName: "Alice", body: "alice secret", createdAt: "2026-12-13" },
          ],
          nextBeforeSeq: null,
          scanned: 1,
        },
      }),
    );
    expect(screen.queryByText("alice secret")).toBeNull();
  });
});
