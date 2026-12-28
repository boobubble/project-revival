import { beforeEach, afterEach, expect, it, vi } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
const m = vi.hoisted(() => ({
  providers: vi.fn(),
  generate: vi.fn(),
  resume: vi.fn(),
  get: vi.fn(),
  save: vi.fn(),
  models: vi.fn(),
  search: { campaign: undefined as string | undefined },
  navigate: vi.fn(),
}));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (v: unknown) => v }));
vi.mock("@tanstack/react-router", () => ({
  getRouteApi: () => ({ useSearch: () => m.search, useNavigate: () => m.navigate }),
  Link: ({ children }: { children: React.ReactNode }) => <a>{children}</a>,
}));
vi.mock("@/lib/seo-studio/article.functions", () => ({
  getArticleProviders: m.providers,
  generateArticle: m.generate,
  resumeArticle: m.resume,
  saveArticleProviderModels: m.models,
}));
vi.mock("@/lib/seo-studio/studio.functions", () => ({ getStudio: m.get, saveStudio: m.save }));
import {
  ArticleGenerator,
  ArticleEditor,
  ArticleProviderSettings,
} from "@/components/seo-studio/article-generator";
import type { StudioTask } from "@/lib/seo-studio/schemas";
const task: StudioTask = {
  id: "11111111-1111-4111-8111-111111111111",
  campaign_id: "22222222-2222-4222-8222-222222222222",
  agent: 7,
  objective: "Writer",
  priority: "P2",
  evidence: "",
  expected_deliverable: "Copy",
  acceptance_criteria: "Human review",
  dependencies: [],
  deliverable: "Original draft",
  status: "Review",
  version: 3,
  cms_content_id: null,
  created_at: "today",
  updated_at: "today",
};
function mount(element: React.ReactNode) {
  return render(
    <QueryClientProvider
      client={
        new QueryClient({
          defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
        })
      }
    >
      {element}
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
  Object.defineProperty(HTMLElement.prototype, "scrollIntoView", {
    configurable: true,
    value: vi.fn(),
  });
  m.search.campaign = undefined;
  m.providers.mockResolvedValue(
    ["openai", "anthropic"].map((provider) => ({
      provider,
      models: [`approved-${provider}`],
      configuredModels: [`approved-${provider}`],
      defaultModel: `approved-${provider}`,
      version: 0,
      status: "Not Tested",
      detail: "Configured; not tested",
    })),
  );
  m.generate.mockResolvedValue({ campaign: task.campaign_id, message: "Saved for review" });
  m.save.mockResolvedValue({ saved: true });
});
afterEach(cleanup);
it("passes topic, country, language and exact OpenAI selection from one brief", async () => {
  mount(<ArticleGenerator identity="admin" />);
  await screen.findByText("OpenAI · Not Tested");
  fireEvent.change(screen.getByRole("textbox", { name: "Article Topic / Primary Keyword" }), {
    target: { value: "Useful communities" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Generate SEO Content" }));
  await screen.findByText("Saved for review");
  expect(m.generate).toHaveBeenCalledWith({
    data: expect.objectContaining({
      topic: "Useful communities",
      provider: "openai",
      model: "approved-openai",
      country: "IN",
      language: "English",
    }),
  });
  expect(m.save).not.toHaveBeenCalled();
});
it("submits the exact Anthropic model after switching away from OpenAI", async () => {
  mount(<ArticleGenerator identity="admin" />);
  await screen.findByText("OpenAI · Not Tested");
  fireEvent.keyDown(screen.getByRole("combobox", { name: "AI Provider" }), {
    key: "ArrowDown",
  });
  fireEvent.click(await screen.findByRole("option", { name: "Anthropic" }));
  await screen.findByText("Anthropic · Not Tested");
  expect(screen.getByRole("combobox", { name: "AI Model" })).toHaveTextContent(
    "approved-anthropic",
  );
  fireEvent.change(screen.getByRole("textbox", { name: "Article Topic / Primary Keyword" }), {
    target: { value: "Useful communities" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Generate SEO Content" }));
  await screen.findByText("Saved for review");
  expect(m.generate).toHaveBeenCalledExactlyOnceWith({
    data: expect.objectContaining({
      topic: "Useful communities",
      provider: "anthropic",
      model: "approved-anthropic",
      country: "IN",
      language: "English",
    }),
  });
  expect(m.save).not.toHaveBeenCalled();
  expect(m.resume).not.toHaveBeenCalled();
});
it("shows missing provider setup and disables inference", async () => {
  m.providers.mockResolvedValue([
    {
      provider: "openai",
      models: [],
      configuredModels: [],
      defaultModel: "",
      version: 0,
      status: "Not Configured",
      detail: "Missing key",
    },
  ]);
  mount(<ArticleGenerator identity="admin" />);
  await screen.findByText("OpenAI · Not Configured");
  expect(screen.getByRole("button", { name: "Generate SEO Content" })).toBeDisabled();
  expect(m.generate).not.toHaveBeenCalled();
});
it("editing saves an exact-version draft, never approval or publication", async () => {
  mount(<ArticleEditor task={task} identity="admin" />);
  fireEvent.change(screen.getByRole("textbox", { name: "Article content" }), {
    target: { value: "Revised draft" },
  });
  fireEvent.change(screen.getByRole("textbox", { name: "SEO title" }), {
    target: { value: "Search title" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Save Draft" }));
  await screen.findByText("Saved for review. Previous approvals do not apply to edited content.");
  expect(m.save).toHaveBeenCalledWith({
    data: {
      action: "deliverable",
      data: { task_id: task.id, version: 3, deliverable: expect.stringContaining("Revised draft") },
    },
  });
  expect(m.save.mock.calls[0]?.[0].data.data.deliverable).toContain("Search title");
});
it("requires revision instructions and records a human revision instead of replaying AI", async () => {
  mount(<ArticleEditor task={task} identity="admin" />);
  const button = screen.getByRole("button", { name: "Request Revision / Regenerate Article" });
  expect(button).toBeDisabled();
  fireEvent.change(screen.getByRole("textbox", { name: "Revision instructions" }), {
    target: { value: "Use verified evidence" },
  });
  fireEvent.click(button);
  await screen.findByText("Saved for review. Previous approvals do not apply to edited content.");
  expect(m.save).toHaveBeenCalledWith({
    data: {
      action: "decision",
      data: expect.objectContaining({
        decision: "Revision Required",
        version: 3,
        reason: "Use verified evidence",
      }),
    },
  });
  expect(m.generate).not.toHaveBeenCalled();
  expect(m.resume).not.toHaveBeenCalled();
});
it("provider model changes require explicit authorization", async () => {
  mount(<ArticleProviderSettings identity="admin" />);
  await screen.findByText("OpenAI · Not Tested");
  expect(screen.getByRole("button", { name: "Save openai model settings" })).toBeDisabled();
  expect(m.models).not.toHaveBeenCalled();
});
