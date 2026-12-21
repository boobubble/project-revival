import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const state = vi.hoisted(() => ({ revision: 0, getUser: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { auth: { getUser: state.getUser } },
}));
vi.mock("@/components/chat/auth-state", () => ({
  useChatAuthState: () => ({ revision: state.revision }),
}));
vi.mock("@tanstack/react-router", () => ({
  Navigate: ({ to, replace }: { to: string; replace: boolean }) => (
    <output>{`${to}:${replace}`}</output>
  ),
}));
import { PublicEntry } from "@/components/chat/public-entry";
beforeEach(() => {
  state.revision = 0;
  state.getUser.mockResolvedValue({ data: { user: null }, error: null });
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});
describe("Chatrooms-first public entry", () => {
  it("keeps the public homepage for logged-out visitors", async () => {
    render(
      <PublicEntry>
        <h1>Public homepage</h1>
      </PublicEntry>,
    );
    expect(await screen.findByRole("heading")).toHaveTextContent("Public homepage");
  });
  it("does not flash the homepage while verifying a registered session", async () => {
    let resolve!: (value: unknown) => void;
    state.getUser.mockImplementation(
      () =>
        new Promise((done) => {
          resolve = done;
        }),
    );
    render(
      <PublicEntry>
        <h1>Public homepage</h1>
      </PublicEntry>,
    );
    expect(screen.queryByRole("heading")).toBeNull();
    await act(async () => {
      resolve({ data: { user: { id: "registered" } }, error: null });
    });
    expect(screen.getByRole("status")).toHaveTextContent("/chatroom:true");
  });
  it("never redirects on an unverified or rejected session", async () => {
    state.getUser.mockResolvedValue({
      data: { user: { id: "untrusted" } },
      error: { message: "expired" },
    });
    render(
      <PublicEntry>
        <h1>Public homepage</h1>
      </PublicEntry>,
    );
    expect(await screen.findByRole("heading")).toBeVisible();
  });
  it("responds to login and logout revisions without stale completion", async () => {
    const view = render(
      <PublicEntry>
        <h1>Public homepage</h1>
      </PublicEntry>,
    );
    await screen.findByRole("heading");
    state.getUser.mockResolvedValue({ data: { user: { id: "registered" } }, error: null });
    state.revision++;
    view.rerender(
      <PublicEntry>
        <h1>Public homepage</h1>
      </PublicEntry>,
    );
    expect(await screen.findByText("/chatroom:true")).toBeVisible();
    state.getUser.mockResolvedValue({ data: { user: null }, error: null });
    state.revision++;
    view.rerender(
      <PublicEntry>
        <h1>Public homepage</h1>
      </PublicEntry>,
    );
    expect(await screen.findByRole("heading")).toBeVisible();
  });
});
