import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
const mock = vi.hoisted(() => ({ getUrl: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/lib/chat/chat.functions", () => ({
  endChatPresence: async () => ({ ok: true, data: null }),
  listOfflineChatMembers: async () => ({ ok: true, data: [] }), getChatAttachmentUrl: mock.getUrl }));
import { MessageAttachment } from "@/components/chat/message-attachment";
import type { ChatAttachment } from "@/lib/chat/attachments";
const attachment = (path: string): ChatAttachment => ({
  id: path,
  path,
  mime: "image/png",
  size: 1024,
  kind: "image",
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.clearAllMocks();
});
describe("private attachment display lifecycle", () => {
  it("ignores a late signed URL from a different attachment", async () => {
    let finish: ((result: unknown) => void) | undefined;
    mock.getUrl.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    const page = render(<MessageAttachment attachment={attachment("old-path")} />);
    fireEvent.click(screen.getByRole("button", { name: /PNG image/ }));
    page.rerender(<MessageAttachment attachment={attachment("new-path")} />);
    await act(async () => {
      finish?.({ ok: true, data: { url: "https://images.example.test/old-private.png" } });
    });
    expect(screen.queryByRole("img")).toBeNull();
    expect(screen.getByRole("button", { name: /PNG image/ }).hasAttribute("disabled")).toBe(false);
  });
  it("hides the signed image before its 30-second authorization link expires", async () => {
    vi.useFakeTimers();
    mock.getUrl.mockResolvedValue({
      ok: true,
      data: { url: "https://images.example.test/current.png" },
    });
    render(<MessageAttachment attachment={attachment("current-path")} />);
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /PNG image/ }));
    });
    expect(screen.getByRole("img").getAttribute("src")).toBe(
      "https://images.example.test/current.png",
    );
    act(() => vi.advanceTimersByTime(25000));
    expect(screen.queryByRole("img")).toBeNull();
  });
});
