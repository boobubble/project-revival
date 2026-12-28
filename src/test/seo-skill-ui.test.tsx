import { beforeEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import originals from "@/lib/seo-studio/skills/builtin.json";
const m = vi.hoisted(() => ({ load: vi.fn(), save: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (v: unknown) => v }));
vi.mock("@/lib/seo-studio/skills.functions", () => ({
  getSkillLibrary: m.load,
  saveSkillLibrary: m.save,
}));
import { SkillLibrary } from "@/components/seo-studio/skill-library";
function mount() {
  render(
    <QueryClientProvider
      client={
        new QueryClient({
          defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
        })
      }
    >
      <SkillLibrary identity="isolated-admin" />
    </QueryClientProvider>,
  );
}
beforeEach(() => {
  cleanup();
  vi.clearAllMocks();
  m.load.mockResolvedValue({
    skills: originals,
    originals,
    history: [],
    installed: true,
    detail: "Saved active revisions govern every new run.",
  });
  m.save.mockResolvedValue({ saved: true });
});
it("lists seven skills and displays complete original instructions", async () => {
  mount();
  await screen.findByRole("heading", { name: "Admin Skill Library" });
  for (const s of originals)
    expect(screen.getByRole("button", { name: `Export ${s.name} instructions` })).toBeEnabled();
  expect(screen.getByRole("textbox", { name: "SEO & AEO instructions" })).toHaveValue(
    originals[0]?.instructions,
  );
});
it("shows loading without invented skill records", async () => {
  m.load.mockReturnValue(new Promise(() => {}));
  mount();
  expect(screen.getByRole("status")).toHaveTextContent("Loading Skill Library");
  expect(screen.queryByRole("heading", { name: "SEO & AEO v1" })).not.toBeInTheDocument();
});
it("shows a real empty state without packaged cards", async () => {
  m.load.mockResolvedValue({
    skills: [],
    originals,
    history: [],
    installed: true,
    detail: "No saved skills are available.",
  });
  mount();
  expect(await screen.findByRole("alert")).toHaveTextContent("No installed skills to display");
  expect(
    screen.queryByRole("button", { name: "Export SEO & AEO instructions" }),
  ).not.toBeInTheDocument();
});
it.each([
  ["Administrator access is required.", "Permission denied"],
  ["Network unavailable", "Saved records are unchanged"],
])("distinguishes load failure %s", async (error, message) => {
  m.load.mockRejectedValue(new Error(error));
  mount();
  expect(await screen.findByRole("alert")).toHaveTextContent(message);
  expect(screen.getByRole("button", { name: "Try again" })).toBeEnabled();
  expect(m.save).not.toHaveBeenCalled();
});
it("keeps complete originals read-only while exposing checksums and responsibilities", async () => {
  mount();
  await screen.findByRole("heading", { name: "Admin Skill Library" });
  for (const skill of originals) {
    expect(screen.getByText(`Original SHA-256: ${skill.original_sha256}`)).toBeInTheDocument();
    expect(
      screen.getByText(skill.instructions, {
        exact: true,
        selector: "pre",
        normalizer: (text) => text,
      }),
    ).toBeInTheDocument();
    expect(screen.getByText(`Linked responsibilities for ${skill.name}`)).toBeInTheDocument();
  }
  expect(screen.getAllByText(/Read-only original/)).toHaveLength(7);
});
it("saves edited instructions, active status and multiple assignments with a version", async () => {
  mount();
  await screen.findByRole("textbox", { name: "SEO & AEO instructions" });
  fireEvent.change(screen.getByRole("textbox", { name: "SEO & AEO instructions" }), {
    target: { value: "Full reviewed workflow; retain original guardrails." },
  });
  fireEvent.change(screen.getByRole("textbox", { name: "SEO & AEO change reason" }), {
    target: { value: "Clarify workflow" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Save SEO & AEO revision" }));
  await waitFor(() =>
    expect(m.save).toHaveBeenCalledWith({
      data: expect.objectContaining({
        version: 1,
        instructions: "Full reviewed workflow; retain original guardrails.",
        agents: [1, 2, 3, 4, 5, 6, 7],
      }),
    }),
  );
});
it("restores an old revision as a new version using the current version lock", async () => {
  m.load.mockResolvedValue({
    skills: originals.map((s) => ({ ...s, version: 2 })),
    originals,
    history: [{ ...originals[0], reason: "Original", created_at: "2026-12-24" }],
    installed: true,
    detail: "Installed",
  });
  mount();
  await screen.findByRole("button", { name: "Restore SEO & AEO v1" });
  fireEvent.change(screen.getByRole("textbox", { name: "Skill restore reason" }), {
    target: { value: "Recover reviewed workflow" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Restore SEO & AEO v1" }));
  await waitFor(() =>
    expect(m.save).toHaveBeenCalledWith({
      data: expect.objectContaining({
        version: 2,
        instructions: originals[0]?.instructions,
        reason: "Restore v1: Recover reviewed workflow",
      }),
    }),
  );
});
it("keeps mutation controls disabled before installation", async () => {
  m.load.mockResolvedValue({
    skills: originals,
    originals,
    history: [],
    installed: false,
    detail: "Read-only packaged skills",
  });
  mount();
  await screen.findByText("Read-only packaged skills");
  expect(screen.getByRole("textbox", { name: "SEO & AEO instructions" })).toBeDisabled();
  expect(screen.getByRole("button", { name: "Save SEO & AEO revision" })).toBeDisabled();
  expect(m.save).not.toHaveBeenCalled();
});
it("exports the complete skill as Markdown from a user action", async () => {
  const create = vi.fn(() => "blob:isolated");
  vi.stubGlobal("URL", Object.assign(URL, { createObjectURL: create, revokeObjectURL: vi.fn() }));
  const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
  mount();
  await screen.findByRole("button", { name: "Export SEO & AEO instructions" });
  fireEvent.click(screen.getByRole("button", { name: "Export SEO & AEO instructions" }));
  expect(create).toHaveBeenCalledWith(expect.any(Blob));
  expect(click).toHaveBeenCalledTimes(1);
  click.mockRestore();
});
