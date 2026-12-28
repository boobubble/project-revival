import { beforeEach, describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { StudioSnapshot } from "@/lib/seo-studio/schemas";
import originals from "@/lib/seo-studio/skills/builtin.json";
const m = vi.hoisted(() => ({
  identity: {
    id: "11111111-1111-4111-8111-111111111111" as string | null | undefined,
    revision: 1,
  },
  search: {
    studioTab: "Dashboard",
    campaign: "22222222-2222-4222-8222-222222222222",
    studioPage: 0,
  },
  get: vi.fn(),
  save: vi.fn(),
  run: vi.fn(),
  navigate: vi.fn(),
  skills: vi.fn(),
}));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (v: unknown) => v }));
vi.mock("@tanstack/react-router", () => ({
  getRouteApi: () => ({ useSearch: () => m.search, useNavigate: () => m.navigate }),
  Link: ({ children, to, ...rest }: { children: React.ReactNode; to: string }) => (
    <a href={to}>{children}</a>
  ),
}));
vi.mock("@/lib/social/identity", () => ({ useSocialIdentity: () => m.identity }));
vi.mock("@/lib/seo-studio/studio.functions", () => ({
  getStudio: m.get,
  saveStudio: m.save,
  runStudioAgent: m.run,
}));
vi.mock("@/lib/seo-studio/article.functions", () => ({
  getArticleProviders: vi.fn(), generateArticle: vi.fn(), resumeArticle: vi.fn(), saveArticleProviderModels: vi.fn(),
}));
vi.mock("@/components/seo-studio/connection", () => ({
  StudioConnection: () => <section>ChatGPT Connection Status: Not Connected</section>,
}));
vi.mock("@/components/seo-studio/cms-status", () => ({
  StudioCmsStatus: () => <section>CMS draft status</section>,
}));
vi.mock("@/lib/seo-studio/skills.functions", () => ({
  getSkillLibrary: m.skills,
  saveSkillLibrary: vi.fn(),
}));
import { SeoStudio } from "@/components/seo-studio/studio";
const campaign = m.search.campaign,
  task = "33333333-3333-4333-8333-333333333333";
function fixture(): StudioSnapshot {
  return {
    campaigns: [
      {
        id: campaign,
        name: "Department launch",
        objective: "Complete setup",
        country: "IN",
        language: "English",
        priority: "P2",
        status: "Assigned",
        created_at: "2026-12-22",
        updated_at: "2026-12-22",
      },
    ],
    tasks: [
      {
        id: task,
        campaign_id: campaign,
        objective: "Write an approved brief",
        agent: 7,
        priority: "P2",
        evidence: "Source unavailable",
        expected_deliverable: "Full draft",
        acceptance_criteria: "Verify claims",
        dependencies: [],
        deliverable: "Complete copy",
        version: 2,
        status: "Review",
        cms_content_id: null,
        created_at: "2026-12-22",
        updated_at: "2026-12-22",
      },
    ],
    runs: [],
    records: [],
    registry: [],
    decisions: [],
    settings: { execution_enabled: false, owner_instruction: "" },
    counts: { campaigns: 1, runs: 0, completed: 0, review: 1 },
  };
}
function mount() {
  const query = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={query}>
      <SeoStudio />
    </QueryClientProvider>,
  );
}
beforeEach(() => {
  cleanup();
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  vi.clearAllMocks();
  m.identity.id = "11111111-1111-4111-8111-111111111111";
  m.search.studioTab = "Dashboard";
  m.get.mockResolvedValue(fixture());
  m.save.mockResolvedValue({ saved: true });
  m.run.mockResolvedValue({ saved: true });
  m.skills.mockResolvedValue({
    skills: originals,
    originals,
    history: [],
    installed: true,
    detail: "Saved active revisions govern every new run.",
  });
});
describe("SEO Studio administrator workflows (mocked sessions)", () => {
  it("loads Skill Library independently of failed Studio records without a campaign or AI run", async () => {
    m.search.studioTab = "Skill Library";
    m.get.mockRejectedValue(new Error("Studio unavailable"));
    mount();
    await screen.findByRole("heading", { name: "Admin Skill Library" });
    for (const skill of originals)
      expect(screen.getByRole("heading", { name: `${skill.name} v1` })).toBeInTheDocument();
    expect(m.get).not.toHaveBeenCalled();
    expect(m.skills).toHaveBeenCalledWith({ data: { page: 0 } });
    expect(m.run).not.toHaveBeenCalled();
    expect(m.save).not.toHaveBeenCalled();
  });
  it("does not load private records when signed out", async () => {
    m.identity.id = null;
    mount();
    expect(
      screen.getByRole("heading", { name: "Administrator sign-in required" }),
    ).toBeInTheDocument();
    expect(m.get).not.toHaveBeenCalled();
  });
  it("keeps specialist execution disabled until explicitly enabled", async () => {
    m.search.studioTab = "Content Writer";
    mount();
    expect(await screen.findByRole("button", { name: "Run specialist" })).toBeDisabled();
    expect(m.run).not.toHaveBeenCalled();
  });
  it("does not hand off an unapproved draft", async () => {
    m.search.studioTab = "Content Writer";
    mount();
    await screen.findByRole("button", { name: "Create CMS draft" });
    fireEvent.change(screen.getByRole("textbox", { name: `Draft title ${task}` }), {
      target: { value: "Title" },
    });
    fireEvent.change(screen.getByRole("textbox", { name: `Draft slug ${task}` }), {
      target: { value: "new-draft" },
    });
    expect(screen.getByRole("button", { name: "Create CMS draft" })).toBeDisabled();
  });
  it("creates a campaign only after explicit form submission", async () => {
    m.search.studioTab = "Campaigns";
    mount();
    await screen.findByRole("textbox", { name: "Campaign name" });
    fireEvent.change(screen.getByRole("textbox", { name: "Campaign name" }), {
      target: { value: "New department" },
    });
    fireEvent.change(screen.getByRole("textbox", { name: "Campaign objective" }), {
      target: { value: "Coordinate setup" },
    });
    expect(m.save).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Create campaign" }));
    await screen.findByText("Saved. History and approvals remain intact.");
    expect(m.save).toHaveBeenCalledWith({
      data: {
        action: "campaign",
        data: {
          name: "New department",
          objective: "Coordinate setup",
          country: "IN",
          language: "English",
          priority: "P2",
        },
      },
    });
  });
  it.each([
    "Dashboard",
    "Site Plans",
    "Campaigns",
    "Agent Runs",
    "Keyword Research",
    "Competitor Intelligence",
    "URL Architecture",
    "Content Strategy",
    "Content Writer",
    "Technical Audits",
    "Approval and Reviews",
    "Site Kit",
    "Shared Registers",
    "Department Settings",
  ])("loads the %s section without launching AI", async (tab) => {
    m.search.studioTab = tab;
    mount();
    await screen.findByRole("combobox", { name: "Active campaign" });
    expect(m.run).not.toHaveBeenCalled();
    expect(m.save).not.toHaveBeenCalled();
  });
});
