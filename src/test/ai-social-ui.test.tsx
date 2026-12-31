import { beforeEach, afterEach, describe, it, expect, vi } from "vitest";
import { cleanup, render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { Snapshot } from "@/lib/ai-social/contracts";
const m = vi.hoisted(() => ({
  load: vi.fn(),
  save: vi.fn(),
  generate: vi.fn(),
  test: vi.fn(),
  due: vi.fn(),
  navigate: vi.fn(),
  id: "11111111-1111-4111-8111-111111111111" as string | null,
  tab: "friends",
}));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (v: unknown) => v }));
vi.mock("@tanstack/react-router", () => ({
  Link: ({ children, ...props }: { children: React.ReactNode; to: string }) => (
    <a href={props.to}>{children}</a>
  ),
  useNavigate: () => m.navigate,
  useSearch: () => ({ tab: m.tab, aiTab: m.tab }),
}));
vi.mock("@/lib/social/identity", () => ({ useSocialIdentity: () => ({ id: m.id, revision: 1 }) }));
vi.mock("@/lib/ai-social/social.functions", () => ({
  getAiSocial: m.load,
  changeAiSocial: m.save,
  generateAiSocial: m.generate,
  testAiSocialProviders: m.test,
  runAiSocialSchedules: m.due,
}));
import { AiSocialWorkspace } from "@/components/ai-social/workspace";
const A = "11111111-1111-4111-8111-111111111111",
  P = "22222222-2222-4222-8222-222222222222";
const base: Snapshot = {
  ready: true,
  admin: false,
  master: true,
  globalDailyBudget: 10000000,
  globalMonthlyBudget: 100000000,
  version: 1,
  configs: [
    {
      feature: "poetry",
      provider: "scalemax",
      model: "verified-id",
      enabled: true,
      inputPrice: 1000000,
      outputPrice: 1000000,
      dailyBudget: 1000000,
      monthlyBudget: 10000000,
      userDailyLimit: 10,
      maxTokens: 500,
      version: 1,
    },
  ],
  profiles: [],
  drafts: [],
  messages: [],
  conversationId: null,
  consents: [],
  usage: [],
  schedules: [],
  errors: [],
};
function mount(admin = false) {
  const q = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={q}>
      <AiSocialWorkspace admin={admin} />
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
  m.id = A;
  m.tab = "friends";
  m.load.mockResolvedValue(base);
  m.save.mockResolvedValue({ saved: true });
  m.generate.mockResolvedValue({ status: "completed", variations: ["Poem"] });
  Object.defineProperty(HTMLElement.prototype, "scrollIntoView", {
    value: vi.fn(),
    configurable: true,
  });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
describe("AI social integrated UI", () => {
  it("requires member identity without loading private data", () => {
    m.id = null;
    mount();
    expect(screen.getByText("Member sign-in required")).toBeInTheDocument();
    expect(m.load).not.toHaveBeenCalled();
  });
  it("shows explicit unavailable state without demo profiles", async () => {
    m.load.mockRejectedValue(
      new Error("AI Social Engine development contracts are not installed."),
    );
    mount();
    expect(await screen.findByRole("alert")).toHaveTextContent("not installed");
    expect(screen.queryByText("Helpful AI")).not.toBeInTheDocument();
  });
  it("keeps provider discovery independent from missing database contracts", async () => {
    m.tab = "settings";
    m.load.mockRejectedValue(
      new Error("AI Social Engine development contracts are not installed."),
    );
    m.test.mockResolvedValue([
      {
        provider: "openai",
        connected: true,
        models: ["openai-exact"],
        candidate: "",
        candidateVerified: false,
        detail: "Authenticated discovery succeeded.",
      },
      {
        provider: "anthropic",
        connected: false,
        models: [],
        candidate: "",
        candidateVerified: false,
        detail: "AI provider: configuration. No fallback or automatic retry was attempted.",
      },
      {
        provider: "scalemax",
        connected: false,
        models: [],
        candidate: "gpt-6.1-terra",
        candidateVerified: false,
        detail: "AI provider: unavailable. No fallback or automatic retry was attempted.",
      },
    ]);
    mount(true);
    expect(await screen.findByRole("alert")).toHaveTextContent("not installed");
    fireEvent.click(screen.getByRole("button", { name: "Test provider connections" }));
    expect(await screen.findByText("OpenAI · Connected")).toBeInTheDocument();
    expect(screen.getByText("Anthropic · Not Configured")).toBeInTheDocument();
    expect(screen.getByText("ScaleMax · Failed")).toBeInTheDocument();
    expect(screen.getByText("Available model IDs: openai-exact")).toBeInTheDocument();
    expect(screen.getByText(/AI provider: unavailable/)).toBeInTheDocument();
    expect(screen.getByText(/Not verified; no substitute selected/)).toBeInTheDocument();
    expect(m.test).toHaveBeenCalledTimes(1);
    expect(m.save).not.toHaveBeenCalled();
    expect(m.generate).not.toHaveBeenCalled();
  });
  it("shows Testing while provider discovery is in progress", async () => {
    m.tab = "settings";
    m.test.mockImplementation(() => new Promise(() => {}));
    mount(true);
    fireEvent.click(await screen.findByRole("button", { name: "Test provider connections" }));
    expect(await screen.findByRole("button", { name: "Testing connections…" })).toBeDisabled();
    expect(screen.getAllByRole("heading", { name: /· Testing$/ })).toHaveLength(3);
    expect(m.load).toHaveBeenCalledTimes(1);
  });
  it("keeps provider discovery failures visible without changing settings", async () => {
    m.tab = "settings";
    m.test.mockRejectedValue(new Error("Provider discovery failed safely."));
    mount(true);
    fireEvent.click(await screen.findByRole("button", { name: "Test provider connections" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Provider discovery failed safely.");
    expect(screen.getAllByRole("heading", { name: /· Failed$/ })).toHaveLength(3);
    expect(m.save).not.toHaveBeenCalled();
  });
  it("changes sections through the existing router", async () => {
    mount();
    await screen.findByText("No active AI friends. An administrator must create and enable one.");
    fireEvent.click(screen.getByRole("button", { name: "Poetry & Shayari" }));
    expect(m.navigate).toHaveBeenCalledWith({ to: "/ai-social", search: { tab: "poetry" } });
  });
  it("requires consent and submits exact provider-independent poetry inputs", async () => {
    m.tab = "poetry";
    mount();
    const button = await screen.findByRole("button", { name: "Generate draft" });
    fireEvent.change(screen.getByLabelText("Topic or message"), {
      target: { value: "Friendship poem" },
    });
    expect(button).toBeDisabled();
    fireEvent.click(
      screen.getByRole("checkbox", {
        name: "I consent to sending this input and authorized conversation context to the configured AI provider.",
      }),
    );
    fireEvent.click(button);
    await waitFor(() =>
      expect(m.generate).toHaveBeenCalledWith({
        data: expect.objectContaining({
          feature: "poetry",
          prompt: "Friendship poem",
          language: "English",
          consent: true,
          variations: 1,
        }),
      }),
    );
    expect(screen.getByText("Provider: scalemax · verified-id")).toBeInTheDocument();
  });
  it("shows AI badge and authorized canonical friend history", async () => {
    m.load.mockResolvedValue({
      ...base,
      profiles: [
        {
          id: P,
          name: "Helpful AI",
          bio: "Friendly company",
          personality: "Helpful",
          instructions: "",
          enabled: true,
          version: 1,
        },
      ],
      configs: [{ ...base.configs[0]!, feature: "friends" }],
      messages: [{ id: P, body: "[AI friend] Hello", ai: true, createdAt: "2026-12-30" }],
    });
    mount();
    fireEvent.click(
      await screen.findByRole("button", { name: "Helpful AI AI Helpful · Friendly company" }),
    );
    expect(await screen.findByText("[AI friend] Hello", { exact: false })).toBeInTheDocument();
    expect(m.load).toHaveBeenLastCalledWith({ data: { admin: false, persona: P } });
  });
  it("edits a saved draft using exact version and never auto-publishes", async () => {
    m.tab = "drafts";
    m.load.mockResolvedValue({
      ...base,
      drafts: [
        {
          id: P,
          feature: "poetry",
          body: "Original",
          language: "English",
          category: "Friendship",
          status: "approved",
          version: 3,
          author: A,
          createdAt: "2026-12-30",
        },
      ],
    });
    mount(true);
    fireEvent.change(await screen.findByRole("textbox", { name: "AI draft text" }), {
      target: { value: "Revised" },
    });
    expect(screen.getByRole("button", { name: "Share approved draft to feed" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() =>
      expect(m.save).toHaveBeenCalledWith({
        data: { action: "draft", id: P, version: 3, operation: "edit", body: "Revised" },
      }),
    );
  });
  it("shows independent feature provider and budget controls", async () => {
    m.tab = "settings";
    m.load.mockResolvedValue({
      ...base,
      configs: [
        ...base.configs,
        { ...base.configs[0]!, feature: "friends", provider: "openai", model: "other-id" },
      ],
    });
    mount(true);
    expect(await screen.findByRole("combobox", { name: "poetry provider" })).toHaveTextContent(
      "scalemax",
    );
    expect(screen.getByRole("combobox", { name: "friends provider" })).toHaveTextContent("openai");
    const form = screen.getByRole("button", { name: "Save poetry settings" }).closest("form")!;
    fireEvent.change(within(form).getByLabelText("Exact model ID"), {
      target: { value: "new-id" },
    });
    fireEvent.click(within(form).getByRole("button", { name: "Save poetry settings" }));
    await waitFor(() =>
      expect(m.save).toHaveBeenCalledWith({
        data: expect.objectContaining({
          action: "config",
          config: expect.objectContaining({
            feature: "poetry",
            model: "new-id",
            provider: "scalemax",
          }),
        }),
      }),
    );
  });
  it("requires an explicit human approval action for review drafts", async () => {
    m.tab = "drafts";
    m.load.mockResolvedValue({
      ...base,
      drafts: [
        {
          id: P,
          feature: "feed",
          body: "Draft",
          language: "English",
          category: "Community",
          status: "review",
          version: 2,
          author: A,
          createdAt: "2026-12-30",
        },
      ],
    });
    mount(true);
    fireEvent.click(await screen.findByRole("button", { name: "Approve exact version" }));
    await waitFor(() =>
      expect(m.save).toHaveBeenCalledWith({
        data: { action: "draft", id: P, version: 2, operation: "approve", body: "Draft" },
      }),
    );
    expect(
      screen.queryByRole("button", { name: "Share approved draft to feed" }),
    ).not.toBeInTheDocument();
  });
});
