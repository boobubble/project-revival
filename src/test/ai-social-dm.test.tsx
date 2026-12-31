import { beforeEach, afterEach, it, expect, vi } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
const A = "11111111-1111-4111-8111-111111111111",
  B = "22222222-2222-4222-8222-222222222222",
  C = "33333333-3333-4333-8333-333333333333",
  S = "44444444-4444-4444-8444-444444444444";
const m = vi.hoisted(() => ({
  load: vi.fn(),
  save: vi.fn(),
  generate: vi.fn(),
  refresh: vi.fn(),
  automatic: false,
  enabled: false,
  messages: [] as {
    id: string;
    seq: number;
    senderUserId: string;
    kind: string;
    deletedAt: null;
    body: string;
  }[],
}));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (v: unknown) => v }));
vi.mock("@/components/chat/chat-context", () => ({
  useChat: () => ({
    me: { kind: "user", id: "11111111-1111-4111-8111-111111111111" },
    messages: m.messages,
    canSend: true,
    refreshMessages: m.refresh,
  }),
}));
vi.mock("@/components/ai-social/workspace", () => ({ Choice: () => null }));
vi.mock("@/lib/ai-social/social.functions", () => ({
  getAiSocial: m.load,
  changeAiSocial: m.save,
  generateAiSocial: m.generate,
}));
import { AiDmAssistant } from "@/components/ai-social/dm-assistant";
function mount() {
  return render(
    <QueryClientProvider
      client={
        new QueryClient({
          defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
        })
      }
    >
      <AiDmAssistant conversationId={C} />
    </QueryClientProvider>,
  );
}
beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  m.messages = [{ id: S, seq: 1, senderUserId: B, kind: "text", deletedAt: null, body: "Hello" }];
  m.load.mockResolvedValue({
    master: true,
    configs: [{ feature: "dm", enabled: true, provider: "scalemax" }],
    consents: [],
  });
  m.save.mockResolvedValue({ saved: true });
  m.generate.mockResolvedValue({ status: "completed", sent: false, variations: ["Hello friend."] });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
it("never processes an incoming DM without saved opt-in", async () => {
  mount();
  await screen.findByText("AI DM Assistant · Off");
  expect(m.generate).not.toHaveBeenCalled();
  expect(screen.getByRole("button", { name: "Suggest AI reply" })).toBeDisabled();
});
it("requires specific processing consent before enabling automation", async () => {
  mount();
  const button = await screen.findByRole("button", { name: "Enable AI assistance" });
  expect(button).toBeDisabled();
  fireEvent.click(
    screen.getByRole("checkbox", { name: "Consent to processing this conversation" }),
  );
  fireEvent.click(screen.getByRole("checkbox", { name: "Automatic labeled AI replies" }));
  fireEvent.click(button);
  await waitFor(() =>
    expect(m.save).toHaveBeenCalledWith({
      data: { action: "consent", conversationId: C, enabled: true, automatic: true, consent: true },
    }),
  );
});
it("automatic replies bind to the incoming source exactly once", async () => {
  m.load.mockResolvedValue({
    master: true,
    configs: [{ feature: "dm", enabled: true, provider: "scalemax" }],
    consents: [
      { conversationId: C, enabled: true, automatic: true, participantConsent: true },
    ],
  });
  mount();
  await waitFor(() => expect(m.generate).toHaveBeenCalledTimes(1));
  expect(m.generate).toHaveBeenCalledWith({
    data: expect.objectContaining({
      feature: "dm",
      sourceId: S,
      requestId: S,
      conversationId: C,
      consent: true,
    }),
  });
  await screen.findByText("Hello friend.");
  expect(m.generate).toHaveBeenCalledTimes(1);
});
it("does not reply to another AI-generated message", async () => {
  m.messages[0]!.body = "[AI-assisted reply] Hello";
  m.load.mockResolvedValue({
    master: true,
    configs: [{ feature: "dm", enabled: true }],
    consents: [
      { conversationId: C, enabled: true, automatic: true, participantConsent: true },
    ],
  });
  mount();
  await screen.findByText("AI DM Assistant · Opted in");
  expect(m.generate).not.toHaveBeenCalled();
});
it("opt-out remains available without fresh consent", async () => {
  m.load.mockResolvedValue({
    master: true,
    configs: [{ feature: "dm", enabled: true }],
    consents: [
      { conversationId: C, enabled: true, automatic: false, participantConsent: true },
    ],
  });
  mount();
  fireEvent.click(await screen.findByRole("button", { name: "Disable AI assistance" }));
  await waitFor(() =>
    expect(m.save).toHaveBeenCalledWith({
      data: {
        action: "consent",
        conversationId: C,
        enabled: false,
        automatic: false,
        consent: false,
      },
    }),
  );
});
it("keeps DM context disabled until the other member consents", async () => {
  m.load.mockResolvedValue({
    master: true,
    configs: [{ feature: "dm", enabled: true, provider: "scalemax" }],
    consents: [
      { conversationId: C, enabled: true, automatic: true, participantConsent: false },
    ],
  });
  mount();
  await screen.findByText("Waiting for the other member’s explicit consent; no DM context is sent.");
  expect(m.generate).not.toHaveBeenCalled();
  expect(screen.getByRole("button", { name: "Suggest AI reply" })).toBeDisabled();
});
it("allows a manual retry with a fresh request after a failed delivery", async () => {
  m.load.mockResolvedValue({
    master: true,
    configs: [{ feature: "dm", enabled: true, provider: "scalemax" }],
    consents: [
      { conversationId: C, enabled: true, automatic: false, participantConsent: true },
    ],
  });
  m.generate
    .mockResolvedValueOnce({ status: "failed", retryable: true, sent: false })
    .mockResolvedValueOnce({ status: "completed", sent: false, variations: ["Retried"] });
  mount();
  const button = await screen.findByRole("button", { name: "Suggest AI reply" });
  fireEvent.click(button);
  await screen.findByText("AI delivery failed. You can retry manually; no automatic replay occurred.");
  fireEvent.click(button);
  await waitFor(() => expect(m.generate).toHaveBeenCalledTimes(2));
  const first = m.generate.mock.calls[0]?.[0].data;
  const second = m.generate.mock.calls[1]?.[0].data;
  expect(first.requestId).toBe(S);
  expect(second.requestId).not.toBe(first.requestId);
});
it("does not automatically replay provider failures", async () => {
  m.load.mockResolvedValue({
    master: true,
    configs: [{ feature: "dm", enabled: true }],
    consents: [
      { conversationId: C, enabled: true, automatic: true, participantConsent: true },
    ],
  });
  m.generate.mockRejectedValue(new Error("AI provider: timeout"));
  mount();
  expect(await screen.findByRole("alert")).toHaveTextContent("timeout");
  expect(m.generate).toHaveBeenCalledTimes(1);
});
