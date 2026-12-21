import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useAttachmentQueue } from "@/hooks/use-attachment-queue";

const image = (name: string) => new File(["image"], name, { type: "image/png" });
const uploaded = (path: string) => ({ path, mime: "image/png" as const, size: 5 });
describe("attachment draft queue", () => {
  beforeEach(() => {
    vi.stubGlobal(
      "URL",
      Object.assign(URL, {
        createObjectURL: vi.fn(() => "blob:preview"),
        revokeObjectURL: vi.fn(),
      }),
    );
  });
  afterEach(() => vi.unstubAllGlobals());
  it("keeps successful images and retries only the failed image", async () => {
    const upload = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, error: "Offline" })
      .mockResolvedValueOnce({ ok: true, data: uploaded("two") })
      .mockResolvedValueOnce({ ok: true, data: uploaded("one") });
    const discard = vi.fn().mockResolvedValue(undefined);
    const { result } = renderHook(() =>
      useAttachmentQueue({ scope: "account:room", upload, discard }),
    );
    act(() => result.current.add([image("one.png"), image("two.png")]));
    await waitFor(() =>
      expect(result.current.images.map((i) => i.state)).toEqual(["failed", "ready"]),
    );
    expect(result.current.take()).toBeNull();
    const failed = result.current.images[0];
    if (!failed) throw new Error("Missing failed draft");
    act(() => result.current.retry(failed.id));
    await waitFor(() => expect(result.current.blocked).toBe(false));
    let paths: string[] = [];
    act(() => {
      paths = result.current.take()?.map((i) => i.path) ?? [];
    });
    expect(paths).toEqual(["one", "two"]);
    expect(upload).toHaveBeenCalledTimes(3);
    expect(discard).not.toHaveBeenCalled();
  });
  it("does not attach a late upload to a different account or target", async () => {
    let resolve: ((value: { ok: true; data: ReturnType<typeof uploaded> }) => void) | undefined;
    const upload = vi.fn(
      () =>
        new Promise<{ ok: true; data: ReturnType<typeof uploaded> }>((r) => {
          resolve = r;
        }),
    );
    const discard = vi.fn().mockResolvedValue(undefined);
    const { result, rerender } = renderHook(
      ({ scope }) => useAttachmentQueue({ scope, upload, discard }),
      { initialProps: { scope: "A:room" } },
    );
    act(() => result.current.add([image("one.png")]));
    rerender({ scope: "B:dm" });
    await act(async () => resolve?.({ ok: true, data: uploaded("old-account") }));
    expect(result.current.images).toEqual([]);
    expect(discard).toHaveBeenCalledWith("old-account");
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:preview");
  });
  it("limits the queue to four files and rejects unsupported types", () => {
    const upload = vi.fn().mockResolvedValue({ ok: false, error: "Offline" });
    const discard = vi.fn().mockResolvedValue(undefined);
    const { result } = renderHook(() => useAttachmentQueue({ scope: "A", upload, discard }));
    act(() => result.current.add(Array.from({ length: 5 }, (_, i) => image(`${i}.png`))));
    expect(result.current.images).toHaveLength(0);
    expect(result.current.error).not.toBeNull();
    act(() => result.current.add([new File(["text"], "file.txt", { type: "text/plain" })]));
    expect(result.current.images).toHaveLength(0);
    expect(upload).not.toHaveBeenCalled();
  });
  it("retries all failed uploads without uploading ready images again", async () => {
    const upload = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, error: "Offline" })
      .mockResolvedValueOnce({ ok: true, data: uploaded("ready") })
      .mockResolvedValueOnce({ ok: true, data: uploaded("retried") });
    const { result } = renderHook(() =>
      useAttachmentQueue({
        scope: "A:room",
        upload,
        discard: vi.fn().mockResolvedValue(undefined),
      }),
    );
    act(() => result.current.add([image("one.png"), image("two.png")]));
    await waitFor(() =>
      expect(result.current.images.map((item) => item.state)).toEqual(["failed", "ready"]),
    );
    act(() => result.current.retryAll());
    await waitFor(() =>
      expect(result.current.images.map((item) => item.state)).toEqual(["ready", "ready"]),
    );
    expect(upload).toHaveBeenCalledTimes(3);
  });
  it("clearing a queue fences late upload completion and permits a fresh queue", async () => {
    let finish: ((value: { ok: true; data: ReturnType<typeof uploaded> }) => void) | undefined;
    const upload = vi
      .fn()
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            finish = resolve;
          }),
      )
      .mockResolvedValue({ ok: true, data: uploaded("fresh") });
    const discard = vi.fn().mockResolvedValue(undefined);
    const { result } = renderHook(() => useAttachmentQueue({ scope: "A:room", upload, discard }));
    act(() => result.current.add([image("old.png")]));
    act(() => result.current.clear());
    act(() => result.current.add([image("fresh.png")]));
    await waitFor(() => expect(result.current.images[0]?.attachment?.path).toBe("fresh"));
    await act(async () => finish?.({ ok: true, data: uploaded("old") }));
    expect(result.current.images).toHaveLength(1);
    expect(result.current.images[0]?.attachment?.path).toBe("fresh");
    expect(discard).toHaveBeenCalledWith("old");
  });
});
