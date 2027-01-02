vi.mock("@/components/ai-chatroom/workspace", () => ({ AiChatroomWorkspace: () => null }));
vi.mock("@/components/ai-social/workspace", () => ({ AiSocialWorkspace: () => null }));
vi.mock("@/lib/social/radio.functions", () => ({
  listRadioStations: vi.fn(async () => []),
  saveRadioStation: vi.fn(),
}));
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const fns = vi.hoisted(() => {
  const names = [
    "getSeoDashboard",
    "listSeoContents",
    "getSeoContent",
    "getSeoEditorContext",
    "getSeoRevision",
    "getSeoApprovalQueue",
    "getSeoReviewSchedule",
    "getSeoSitemapOverview",
    "listSeoCategories",
    "listSeoMediaLibrary",
    "createSeoContent",
    "saveSeoRevision",
    "updateSeoSettings",
    "submitSeoRevision",
    "decideSeoRevision",
    "publishSeoRevision",
    "unpublishSeoContent",
    "restoreSeoContent",
    "rollbackSeoContent",
    "completeSeoReview",
    "saveSeoCategory",
    "deleteSeoCategory",
    "uploadSeoMedia",
    "updateSeoMedia",
    "archiveSeoMedia",
  ] as const;
  return Object.fromEntries(names.map((name) => [name, vi.fn()])) as Record<
    (typeof names)[number],
    ReturnType<typeof vi.fn>
  >;
});
vi.mock("@/lib/seo/seo.functions", () => fns);
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@tanstack/react-router", () => ({
  Link: ({
    children,
    to,
    params,
    className,
    ...rest
  }: {
    children: ReactNode;
    to: string;
    params?: Record<string, string>;
    className?: string;
    "aria-current"?: "page";
  }) => (
    <a
      href={to.replace(/\$(\w+)/g, (_, key: string) => params?.[key] ?? "")}
      {...(className ? { className } : {})}
      {...(rest["aria-current"] ? { "aria-current": rest["aria-current"] } : {})}
    >
      {children}
    </a>
  ),
}));
vi.mock("@/lib/social/identity", () => ({
  useSocialIdentity: () => ({ id: "11111111-1111-4111-8111-111111111111", revision: 1 }),
}));
vi.mock("@/components/branding/brand-logo", () => ({ BrandLogo: () => null }));
vi.mock("@/components/branding/branding-settings", () => ({ BrandingSettings: () => null }));
vi.mock("@/components/admin/theme-settings", () => ({ ThemeSettings: () => null }));
vi.mock("@/components/admin/social-login-settings", () => ({ SocialLoginSettings: () => null }));
vi.mock("@/components/social/workspace", () => ({ CommunityWorkspace: () => null }));
vi.mock("@/components/chat/room-manager", () => ({ RoomManager: () => null }));
vi.mock("@/components/social/profile-picker", () => ({ ProfilePicker: () => null }));
vi.mock("@/lib/social/admin.functions", () => ({
  getAdminWorkspace: vi.fn(),
  adminAction: vi.fn(),
}));
vi.mock("@/components/social/admin-catalog", () => ({
  AdminCatalog: ({ section }: { section: string }) => <p>Generic catalog: {section}</p>,
}));

vi.mock("@/components/seo/keyword-workspace", () => ({
  KeywordDashboard: () => null,
  KeywordWorkspace: () => null,
}));
vi.mock("@/components/seo-studio/studio", () => ({ SeoStudio: () => null }));
import { AdminWorkbench } from "@/components/social/admin-workspace";
import { SeoApprovalQueue } from "@/components/seo/seo-approval-queue";
import { SeoArticle } from "@/components/seo/seo-article";
import { categoryDescendants } from "@/components/seo/seo-categories";
import { SeoContentMedia } from "@/components/seo/seo-content-media";
import { SeoRevisionHistory } from "@/components/seo/seo-revision-history";
import { SeoValidationPanel } from "@/components/seo/seo-validation-panel";
import { emptySeoDocument } from "@/lib/seo/seo.document";
import type { SeoDocument } from "@/lib/seo/seo.types";

const scope = ["seo", "11111111-1111-4111-8111-111111111111", 1] as const;
const CONTENT = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const REVISION = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const OLDER = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const MEDIA = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const CHECKSUM = "abcdef0123456789".repeat(4);
function wrap(node: ReactNode) {
  return render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      {node}
    </QueryClientProvider>,
  );
}
const row = {
  id: CONTENT,
  contentType: "landing_page" as const,
  slug: "free-chatrooms-india",
  status: "in_review" as const,
  categoryId: null,
  languageCode: "en",
  countryCode: "IN",
  publishedRevisionId: null,
  reviewRevisionId: REVISION,
  originalPublishedAt: null,
  lastMeaningfulUpdateAt: null,
  nextReviewAt: null,
  lastReviewedAt: null,
  createdAt: "2026-12-01T00:00:00Z",
  updatedAt: "2026-12-02T00:00:00Z",
  title: "Free chatrooms in India",
  noindex: false,
  latestRevisionId: REVISION,
  latestRevisionNumber: 3,
  reviewDecision: null,
  categoryName: null,
};
const document = (): SeoDocument => ({
  ...emptySeoDocument(),
  title: "Free chatrooms in India",
  h1: "Free chatrooms in India",
});
const queueItem = (decision: "approved" | null) => ({
  content: { ...row, reviewDecision: decision },
  decision,
  revision: {
    id: REVISION,
    revisionNumber: 3,
    checksum: CHECKSUM,
    changeSummary: "New intro",
    createdByName: "Rashmi",
    createdAt: "2026-12-02T00:00:00Z",
  },
  document: document(),
  baseline: null,
  issues: [],
});

beforeEach(() => {
  vi.clearAllMocks();
  fns.listSeoContents.mockResolvedValue({ rows: [row], hasMore: false });
  fns.getSeoDashboard.mockResolvedValue({
    counts: {
      landingPages: 0,
      blogPosts: 0,
      draft: 0,
      inReview: 0,
      published: 0,
      pendingApprovals: 0,
      upcomingReviews: 0,
      mediaTotal: 0,
      mediaUnused: 0,
    },
    validation: { pagesWithErrors: 0, pagesWithWarnings: 0, rows: [] },
    upcoming: [],
    pending: [],
  });
  fns.listSeoCategories.mockResolvedValue([]);
  fns.listSeoMediaLibrary.mockResolvedValue({ rows: [], hasMore: false });
  fns.getSeoApprovalQueue.mockResolvedValue([]);
  fns.getSeoReviewSchedule.mockResolvedValue([]);
  fns.getSeoSitemapOverview.mockResolvedValue({ included: [], excluded: [] });
  fns.getSeoEditorContext.mockResolvedValue({
    index: { contents: [], media: [], categories: [] },
    categories: [],
  });
});
afterEach(cleanup);

describe("SEO admin workspace", () => {
  it("opens the dedicated workspace for SEO sections and lists that section's content", async () => {
    wrap(<AdminWorkbench section="landing-pages" title="Landing Pages" />);
    expect(screen.getByTestId("seo-admin-workspace")).toBeInTheDocument();
    expect(screen.queryByText(/Generic catalog/)).not.toBeInTheDocument();
    expect(
      await screen.findByRole("button", { name: "Open Free chatrooms in India" }),
    ).toBeInTheDocument();
    expect(fns.listSeoContents).toHaveBeenCalledWith({
      data: expect.objectContaining({ contentType: "landing_page", status: null, page: 0 }),
    });
    const nav = screen.getByRole("navigation", { name: "SEO sections" });
    expect(
      within(nav)
        .getAllByRole("link")
        .map((link) => link.getAttribute("href")),
    ).toEqual([
      "/admin/seo",
      "/admin/keyword-research",
      "/admin/keyword-bank",
      "/admin/keyword-clusters",
      "/admin/competitor-keywords",
      "/admin/keyword-mapping",
      "/admin/ranking-tracker",
      "/admin/keyword-opportunities",
      "/admin/landing-pages",
      "/admin/blog",
      "/admin/categories",
      "/admin/seo-media",
      "/admin/seo-approvals",
      "/admin/seo-reviews",
      "/admin/sitemap",
    ]);
    expect(within(nav).getByRole("link", { name: "Landing pages" })).toHaveAttribute(
      "aria-current",
      "page",
    );
  });
  it.each([
    ["seo", "SEO dashboard", "No problems found."],
    ["landing-pages", "Landing pages", "Free chatrooms in India"],
    ["blog", "Blog manager", "Free chatrooms in India"],
    ["categories", "Categories", "No categories yet."],
    ["seo-media", "Media library", "No images match."],
    ["seo-approvals", "Approval queue", "No revisions are waiting for review."],
    ["seo-reviews", "Review schedule", "No published pages match these filters."],
    ["sitemap", "Sitemap", "No SEO pages are published yet."],
  ] as const)("opens the %s administrator screen", async (section, title, confirmation) => {
    wrap(<AdminWorkbench section={section} title={title} />);
    expect(screen.getByRole("heading", { name: title })).toBeInTheDocument();
    if (section === "landing-pages" || section === "blog") {
      expect(
        await screen.findByRole("button", { name: `Open ${confirmation}` }),
      ).toBeInTheDocument();
    } else {
      expect(await screen.findByText(confirmation, { exact: true })).toBeInTheDocument();
    }
    expect(screen.queryByRole("heading", { name: "Administrator sign-in required" })).toBeNull();
    cleanup();
  });
  it("keeps the generic catalog for sections that are not SEO", () => {
    for (const section of ["badges", "plans", "stickers"]) {
      wrap(<AdminWorkbench section={section} />);
      expect(screen.getByText(`Generic catalog: ${section}`)).toBeInTheDocument();
      expect(screen.queryByTestId("seo-admin-workspace")).not.toBeInTheDocument();
      cleanup();
    }
    expect(fns.listSeoContents).not.toHaveBeenCalled();
  });
  it("shows an access message instead of data when the server refuses a non-administrator", async () => {
    fns.listSeoContents.mockRejectedValue(new Error("Administrator access is required."));
    wrap(<AdminWorkbench section="blog" />);
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Administrator access is required to manage SEO content.",
    );
    expect(
      screen.queryByRole("button", { name: "Open Free chatrooms in India" }),
    ).not.toBeInTheDocument();
  });
  it("shows live validation in the editor and creates a draft with a normalized address", async () => {
    fns.createSeoContent.mockResolvedValue({
      ok: true,
      data: { contentId: CONTENT, revisionId: REVISION, revisionNumber: 1, checksum: CHECKSUM },
    });
    fns.getSeoContent.mockReturnValue(new Promise(() => {}));
    wrap(<AdminWorkbench section="landing-pages" />);
    fireEvent.click(await screen.findByRole("button", { name: /New landing page/ }));
    const checks = await screen.findByRole("list", { name: "Validation results" });
    expect(within(checks).getByText("Add a title.")).toBeInTheDocument();
    expect(within(checks).getByText("Add the main heading (H1).")).toBeInTheDocument();
    expect(within(checks).getByText("Add a web address (slug).")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Title"), {
      target: { value: "Free Chatrooms in India!" },
    });
    await waitFor(() =>
      expect(
        within(screen.getByRole("list", { name: "Validation results" })).queryByText(
          "Add a title.",
        ),
      ).not.toBeInTheDocument(),
    );
    fireEvent.click(screen.getByRole("button", { name: "Create draft" }));
    await waitFor(() => expect(fns.createSeoContent).toHaveBeenCalledTimes(1));
    expect(fns.createSeoContent.mock.calls[0]?.[0].data).toMatchObject({
      contentType: "landing_page",
      slug: "free-chatrooms-in-india",
      languageCode: "en",
      countryCode: null,
    });
    expect(fns.submitSeoRevision).not.toHaveBeenCalled();
  });
});

describe("SEO editor panels", () => {
  it("lists blocking problems before suggestions and repeats what the server reported", () => {
    render(
      <SeoValidationPanel
        issues={[
          {
            code: "content_thin",
            severity: "warning",
            field: "blocks",
            message: "The body has 40 words.",
          },
          { code: "title_missing", severity: "error", field: "title", message: "Add a title." },
        ]}
        serverIssues={[
          {
            code: "alt_missing",
            severity: "error",
            field: "media.0",
            message: "The hero image needs a description.",
          },
        ]}
      />,
    );
    expect(screen.getByText("1 to fix before review, 1 suggestion")).toBeInTheDocument();
    const lists = screen.getAllByRole("list", { name: "Validation results" });
    const first = within(lists[0]!).getAllByRole("listitem");
    expect(first.map((item) => item.getAttribute("data-severity"))).toEqual(["error", "warning"]);
    expect(within(lists[1]!).getByText("The hero image needs a description.")).toBeInTheDocument();
  });
  it("saves image role, page-specific description and decorative choice", () => {
    const onChange = vi.fn();
    const link = {
      mediaId: MEDIA,
      role: "hero" as const,
      position: 0,
      altOverride: "",
      decorative: false,
    };
    const media = {
      [MEDIA]: {
        id: MEDIA,
        originalPath: "",
        webpPath: "",
        avifPath: null,
        mimeType: "image/jpeg",
        fileSizeBytes: 1,
        width: 10,
        height: 10,
        altText: "Library text",
        caption: "",
        attribution: "",
        status: "staged" as const,
        createdAt: "",
        usageCount: 0,
        previewUrl: null,
      },
    };
    wrap(
      <SeoContentMedia
        scope={scope}
        document={{ ...document(), media: [link] }}
        media={media}
        onChange={onChange}
        onAddMedia={vi.fn()}
      />,
    );
    const alt = screen.getByLabelText("Description of image 1 on this page");
    expect(alt).toHaveAttribute("placeholder", "Library description: Library text");
    fireEvent.change(alt, { target: { value: "Friends chatting" } });
    expect(onChange).toHaveBeenLastCalledWith([{ ...link, altOverride: "Friends chatting" }]);
    fireEvent.click(screen.getByRole("switch"));
    expect(onChange).toHaveBeenLastCalledWith([{ ...link, decorative: true, altOverride: "" }]);
  });
  it("shows each revision with its author, state and decisions", () => {
    fns.getSeoRevision.mockReturnValue(new Promise(() => {}));
    const meta = {
      contentId: CONTENT,
      checksum: CHECKSUM,
      createdBy: CONTENT,
      createdAt: "2026-12-02T10:30:00Z",
    };
    wrap(
      <SeoRevisionHistory
        scope={scope}
        contentId={CONTENT}
        contentType="landing_page"
        languageCode="en"
        countryCode="IN"
        archived={false}
        revisions={[
          {
            ...meta,
            id: REVISION,
            revisionNumber: 3,
            changeSummary: "New intro",
            createdByName: "Rashmi",
            decision: null,
            isPublished: false,
            inReview: true,
          },
          {
            ...meta,
            id: OLDER,
            revisionNumber: 2,
            changeSummary: "",
            createdByName: null,
            decision: "approved",
            isPublished: true,
            inReview: false,
          },
        ]}
        approvals={[
          {
            id: "a1",
            revisionId: OLDER,
            revisionNumber: 2,
            decision: "approved",
            approverId: CONTENT,
            approverName: "Rashmi",
            notes: "Looks good",
            createdAt: "2026-12-01T09:00:00Z",
          },
        ]}
        history={[
          {
            id: "h1",
            revisionId: OLDER,
            revisionNumber: 2,
            action: "publish",
            actorId: CONTENT,
            actorName: "Rashmi",
            previousStatus: "in_review",
            newStatus: "published",
            createdAt: "2026-12-01T09:05:00Z",
          },
        ]}
      />,
    );
    const items = within(screen.getByRole("list", { name: "Revision history" })).getAllByRole(
      "listitem",
    );
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent("Revision 3");
    expect(items[0]).toHaveTextContent("In review");
    expect(items[0]).toHaveTextContent("Rashmi · 02 Dec 2026, 10:30 UTC");
    expect(items[0]).toHaveTextContent("New intro");
    expect(within(items[0]!).queryByRole("button", { name: /Roll back/ })).not.toBeInTheDocument();
    expect(items[1]).toHaveTextContent("Published");
    expect(items[1]).toHaveTextContent("No change summary");
    expect(
      within(items[1]!).getByRole("button", { name: "Roll back to revision 2" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Revision 2: approved")).toBeInTheDocument();
    expect(screen.getByText("Published · revision 2")).toBeInTheDocument();
  });
  it("rolls back by creating a new revision from the chosen one", async () => {
    fns.getSeoRevision.mockReturnValue(new Promise(() => {}));
    fns.rollbackSeoContent.mockResolvedValue({ ok: true, data: {} });
    const meta = {
      contentId: CONTENT,
      checksum: CHECKSUM,
      createdBy: CONTENT,
      createdAt: "2026-12-02T10:30:00Z",
      changeSummary: "",
      createdByName: null,
      decision: null,
      isPublished: false,
      inReview: false,
    };
    wrap(
      <SeoRevisionHistory
        scope={scope}
        contentId={CONTENT}
        contentType="blog_post"
        languageCode="en"
        countryCode={null}
        archived={false}
        revisions={[
          { ...meta, id: REVISION, revisionNumber: 3 },
          { ...meta, id: OLDER, revisionNumber: 2 },
        ]}
        approvals={[]}
        history={[]}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Roll back to revision 2" }));
    fireEvent.click(await screen.findByRole("button", { name: "Create rollback revision" }));
    await waitFor(() =>
      expect(fns.rollbackSeoContent).toHaveBeenCalledWith({
        data: { contentId: CONTENT, revisionId: OLDER, expectedRevisionNumber: 3 },
      }),
    );
  });
  it("blocks a category from being moved under itself or its descendants", () => {
    const category = (id: string, parentId: string | null) => ({
      id,
      parentId,
      name: id,
      slug: id,
      description: "",
      enabled: true,
      updatedAt: "",
      contentCount: 0,
    });
    const blocked = categoryDescendants(
      [category("a", null), category("b", "a"), category("c", "b"), category("d", null)],
      "a",
    );
    expect([...blocked].sort()).toEqual(["a", "b", "c"]);
  });
});

describe("SEO approval queue", () => {
  it("approves the exact revision shown", async () => {
    fns.getSeoApprovalQueue.mockResolvedValue([queueItem(null)]);
    fns.decideSeoRevision.mockResolvedValue({ ok: true, data: {} });
    wrap(<SeoApprovalQueue scope={scope} onOpen={vi.fn()} />);
    expect(await screen.findByText(/fingerprint/)).toHaveTextContent("abcdef012345");
    expect(screen.queryByRole("button", { name: /Publish revision/ })).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Reviewer notes for Free chatrooms in India"), {
      target: { value: "Checked facts" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Approve revision 3" }));
    await waitFor(() =>
      expect(fns.decideSeoRevision).toHaveBeenCalledWith({
        data: {
          contentId: CONTENT,
          revisionId: REVISION,
          decision: "approved",
          notes: "Checked facts",
        },
      }),
    );
    expect(fns.publishSeoRevision).not.toHaveBeenCalled();
  });
  it("publishes with the revision id and checksum only, never an approval flag", async () => {
    fns.getSeoApprovalQueue.mockResolvedValue([queueItem("approved")]);
    fns.publishSeoRevision.mockResolvedValue({
      ok: false,
      error: "This exact revision has not been approved.",
    });
    wrap(<SeoApprovalQueue scope={scope} onOpen={vi.fn()} />);
    fireEvent.click(await screen.findByRole("button", { name: "Publish revision 3" }));
    await waitFor(() => expect(fns.publishSeoRevision).toHaveBeenCalledTimes(1));
    expect(fns.publishSeoRevision.mock.calls[0]?.[0]).toEqual({
      data: { contentId: CONTENT, revisionId: REVISION, checksum: CHECKSUM, meaningful: true },
    });
    // The server's refusal is shown; the screen does not pretend the page went live.
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "This exact revision has not been approved.",
    );
  });
  it("does not offer approval while a revision has blocking problems", async () => {
    fns.getSeoApprovalQueue.mockResolvedValue([
      {
        ...queueItem(null),
        issues: [
          { code: "title_missing", severity: "error", field: "title", message: "Add a title." },
        ],
      },
    ]);
    wrap(<SeoApprovalQueue scope={scope} onOpen={vi.fn()} />);
    expect(await screen.findByRole("button", { name: "Approve revision 3" })).toBeDisabled();
    expect(screen.getByText("Add a title.")).toBeInTheDocument();
  });
});

describe("published page rendering", () => {
  const data = (overrides = {}) => ({
    contentType: "landing_page" as const,
    languageCode: "ur",
    countryCode: "PK",
    direction: "rtl" as const,
    document: {
      ...document(),
      summary: "Meet people.",
      primaryCta: { label: "Open the chatrooms", href: "/chatroom" },
      blocks: [
        { id: "h", type: "heading" as const, level: 2 as const, text: "Why Yaarzo" },
        {
          id: "p",
          type: "paragraph" as const,
          text: "Read [our friends guide](/blog/friends-guide) and [a hidden draft](/blog/hidden-draft). <b>not markup</b>",
        },
        { id: "i", type: "image" as const, mediaId: MEDIA, caption: "" },
      ],
    },
    media: [
      {
        id: MEDIA,
        role: "body" as const,
        position: 0,
        decorative: false,
        alt: "Friends chatting",
        src: "/api/public/seo-media/x/image.webp",
        avifSrc: null,
        width: 800,
        height: 600,
        caption: "",
        attribution: "",
      },
    ],
    links: [
      {
        id: "1",
        slug: "friends-guide",
        contentType: "blog_post" as const,
        title: "Friends guide",
        summary: "How to.",
        relationType: "contextual" as const,
      },
      {
        id: "2",
        slug: "poetry-nights",
        contentType: "blog_post" as const,
        title: "Poetry nights",
        summary: "Shayari.",
        relationType: "related" as const,
      },
    ],
    publishedAt: "2026-12-01T00:00:00Z",
    updatedAt: "2026-12-01T00:00:00Z",
    category: null,
    ...overrides,
  });
  it("renders one H1, links only to published pages, and related posts before the main button", () => {
    render(<SeoArticle data={data()} />);
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(screen.getByRole("article")).toHaveAttribute("lang", "ur");
    expect(screen.getByRole("article")).toHaveAttribute("dir", "rtl");
    expect(screen.getByRole("link", { name: "our friends guide" })).toHaveAttribute(
      "href",
      "/blog/friends-guide",
    );
    expect(screen.queryByRole("link", { name: "a hidden draft" })).not.toBeInTheDocument();
    expect(screen.getByText(/a hidden draft/)).toBeInTheDocument();
    expect(screen.getByText(/<b>not markup<\/b>/)).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Friends chatting" })).toHaveAttribute(
      "loading",
      "lazy",
    );
    const related = screen.getByRole("link", { name: "Poetry nights" });
    const button = screen.getByRole("link", { name: "Open the chatrooms" });
    expect(related).toHaveAttribute("href", "/blog/poetry-nights");
    expect(button).toHaveAttribute("href", "/chatroom");
    expect(related.compareDocumentPosition(button) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByRole("heading", { level: 2, name: "Related reading" })).toBeInTheDocument();
  });
  it("gives decorative images an empty description and switches links off in previews", () => {
    const base = data();
    const { container } = render(
      <SeoArticle preview data={{ ...base, media: [{ ...base.media[0]!, decorative: true }] }} />,
    );
    expect(container.querySelector("img")).toHaveAttribute("alt", "");
    expect(screen.queryAllByRole("link")).toHaveLength(0);
  });
});
