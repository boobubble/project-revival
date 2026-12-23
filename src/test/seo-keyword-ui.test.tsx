import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, it, expect, vi } from "vitest";
import { keywordSchema } from "@/lib/seo/keywords.schemas";
const m = vi.hoisted(() => ({
  load: vi.fn(),
  save: vi.fn(),
  create: vi.fn(),
  tasks: vi.fn(),
  navigate: vi.fn(),
  download: vi.fn(),
  search: { campaign: "22222222-2222-4222-8222-222222222222" },
  editor: vi.fn(),
}));
vi.mock("@/lib/seo/keywords.functions", () => ({
  getKeywords: m.load,
  saveKeyword: m.save,
  startKeywordCampaign: m.create,
  getKeywordTasks: m.tasks,
}));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@tanstack/react-router", () => ({
  useSearch: () => m.search,
  useNavigate: () => m.navigate,
  Link: ({ children }: { children: React.ReactNode }) => <span>{children}</span>,
}));
vi.mock("@/lib/seo/seo.functions", () => ({ getSeoEditorContext: m.editor }));
vi.mock("@/lib/seo-studio/studio.functions", () => ({ runStudioAgent: vi.fn() }));
vi.mock("@/components/seo-studio/connection", () => ({
  StudioConnection: () => <p>Not Connected</p>,
}));
vi.mock("@/lib/seo-studio/export", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  downloadStudio: m.download,
}));
import { KeywordWorkspace } from "@/components/seo/keyword-workspace";
const C = "22222222-2222-4222-8222-222222222222";
const k = keywordSchema.parse({
  id: "11111111-1111-4111-8111-111111111111",
  campaign_id: C,
  keyword: "chat online",
  country: "IN",
  language: "en",
  intent: "informational",
  topic: "chat",
  audience: "adults",
  priority: "P1",
  source: "Manual observation",
  researched_at: "2026-12-22",
  evidence: [
    {
      url: "https://example.org/research",
      retrieved_at: "2026-12-22",
      note: "Search topic observed",
    },
  ],
  version: 1,
  status: "draft",
  verification: "unverified",
  target_url: "",
  cms_content_id: null,
  cluster_id: null,
  cluster_role: "secondary",
  task_id: null,
  task_version: null,
  run_id: null,
  created_at: "2026-12-22",
  review_reason: "",
});
const data = {
  keywords: [k],
  total: 1,
  campaigns: [{ id: C, name: "Saved campaign", country: "IN", language: "en" }],
  clusters: [],
  rankings: [],
  history: [],
  counts: {
    researched: 1,
    approved: 0,
    highPriority: 1,
    unmapped: 0,
    awaitingReview: 0,
    opportunities: 0,
    clusters: 0,
    rankings: 0,
  },
  execution_enabled: false,
};
function open(section = "keyword-bank") {
  return render(
    <QueryClientProvider
      client={
        new QueryClient({
          defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
        })
      }
    >
      <KeywordWorkspace scope={["seo", "admin", 1]} section={section} />
    </QueryClientProvider>,
  );
}
beforeEach(() => {
  vi.clearAllMocks();
  m.load.mockResolvedValue(data);
  m.tasks.mockResolvedValue([]);
  m.editor.mockResolvedValue({ index: { contents: [] } });
  m.save.mockResolvedValue("{}");
  m.create.mockResolvedValue({ id: C });
});
afterEach(cleanup);
it("shows unavailable metrics and exports selected real rows safely", async () => {
  open();
  await screen.findByRole("button", { name: "chat online" });
  expect(screen.getAllByText("Unavailable").length).toBeGreaterThan(0);
  fireEvent.click(screen.getByLabelText("Select chat online"));
  fireEvent.click(screen.getByRole("button", { name: "Export selected CSV" }));
  expect(m.download).toHaveBeenCalledWith(
    expect.stringContaining("chat online"),
    "yaarzo-keywords.csv",
    "text/csv;charset=utf-8",
  );
  expect(m.download.mock.calls[0]?.[0]).toContain("Unavailable");
});
it("updates search in the URL and sends campaign-isolated queries", async () => {
  open();
  await screen.findByRole("button", { name: "chat online" });
  expect(m.load).toHaveBeenCalledWith({
    data: expect.objectContaining({ campaign: C, status: "approved" }),
  });
  fireEvent.change(screen.getByLabelText("Search saved keywords"), {
    target: { value: "long tail" },
  });
  expect(m.navigate).toHaveBeenCalled();
  const update = m.navigate.mock.calls[0]?.[0].search;
  expect(update({ campaign: C })).toMatchObject({
    campaign: C,
    keywordSearch: "long tail",
    keywordPage: 0,
  });
});
it("bulk submission sends the exact version and reason", async () => {
  open();
  await screen.findByRole("button", { name: "chat online" });
  fireEvent.click(screen.getByLabelText("Select chat online"));
  fireEvent.change(screen.getByLabelText("Bulk submission reason"), {
    target: { value: "Sources checked" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Submit selected for review" }));
  await waitFor(() =>
    expect(m.save).toHaveBeenCalledWith({
      data: {
        action: "submit",
        data: { campaign_id: C, id: k.id, version: 1, reason: "Sources checked" },
      },
    }),
  );
});
it("does not offer approval of unsubmitted research", async () => {
  open();
  fireEvent.click(await screen.findByRole("button", { name: "chat online" }));
  expect(screen.getByRole("button", { name: "Agent 01 approve version" })).toBeDisabled();
  expect(screen.getByText("Search topic observed")).toBeInTheDocument();
});
it("saves sourced research without fabricating metrics", async () => {
  open("keyword-research");
  await screen.findByRole("button", { name: "Save keyword research" });
  for (const [label, value] of Object.entries({
    Keyword: "new chat keyword",
    "Search topic": "chat",
    "Target audience": "adults",
    "Research date": "2026-12-22",
    "Public source URL": "https://example.org/source",
    "Evidence note": "Manually observed",
    "Research save reason": "New source research",
  })) {
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
  }
  fireEvent.click(screen.getByRole("button", { name: "Save keyword research" }));
  await waitFor(() =>
    expect(m.save).toHaveBeenCalledWith({
      data: expect.objectContaining({
        action: "import",
        data: expect.objectContaining({
          campaign_id: C,
          keywords: [expect.objectContaining({ keyword: "new chat keyword", metrics: {} })],
        }),
      }),
    }),
  );
});
it("saves research campaigns without starting an agent run", async () => {
  open("keyword-research");
  await screen.findByRole("button", { name: "Save research campaign" });
  fireEvent.change(screen.getByLabelText("Campaign name"), {
    target: { value: "Country research" },
  });
  fireEvent.change(screen.getByLabelText("Seed keywords (comma separated)"), {
    target: { value: "chat, meet friends" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Save research campaign" }));
  await waitFor(() =>
    expect(m.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        name: "Country research",
        seed_keywords: ["chat", "meet friends"],
        country: "IN",
        language: "en",
      }),
    }),
  );
  expect(screen.getByText(/Research execution is OFF/)).toBeInTheDocument();
});
it("the Keyword Bank remains approved-only even with a draft status in the URL", async () => {
  m.search = Object.assign(m.search, { keywordStatus: "draft" });
  open();
  await screen.findByRole("button", { name: "chat online" });
  expect(m.load).toHaveBeenCalledWith({ data: expect.objectContaining({ status: "approved" }) });
  delete (m.search as { keywordStatus?: string }).keywordStatus;
});
