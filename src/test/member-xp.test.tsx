import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({
  id: "11111111-1111-4111-8111-111111111111" as string | null,
  revision: 1,
  load: vi.fn(),
}));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/lib/social/identity", () => ({
  useSocialIdentity: () => ({ id: mocks.id, revision: mocks.revision }),
}));
vi.mock("@/lib/social/xp.functions", () => ({ getVisibleXp: mocks.load }));
import { MemberXp } from "@/components/social/member-xp";
const target = "22222222-2222-4222-8222-222222222222";
beforeEach(() => {
  vi.clearAllMocks();
  mocks.id = "11111111-1111-4111-8111-111111111111";
  mocks.revision = 1;
});
afterEach(cleanup);
describe("identity-scoped chat XP", () => {
  it("refreshes the displayed total after the existing social cache is invalidated", async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    mocks.load
      .mockResolvedValueOnce([{ id: target, xp: 0 }])
      .mockResolvedValueOnce([{ id: target, xp: 5250 }]);
    render(
      <QueryClientProvider client={client}>
        <MemberXp userId={target} compact />
      </QueryClientProvider>,
    );
    expect(await screen.findByText("Level 1 · 0 XP")).toBeVisible();
    await client.invalidateQueries({ queryKey: ["social", mocks.id, mocks.revision] });
    expect(await screen.findByText("Level 5 · 5,250 XP")).toBeVisible();
  });
  it("never displays the previous account's cached XP after an identity transition", async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    mocks.load
      .mockResolvedValueOnce([{ id: target, xp: 5250 }])
      .mockResolvedValueOnce([{ id: target, xp: null }]);
    const view = render(
      <QueryClientProvider client={client}>
        <MemberXp userId={target} compact />
      </QueryClientProvider>,
    );
    await screen.findByText("Level 5 · 5,250 XP");
    mocks.id = "33333333-3333-4333-8333-333333333333";
    mocks.revision = 2;
    view.rerender(
      <QueryClientProvider client={client}>
        <MemberXp userId={target} compact />
      </QueryClientProvider>,
    );
    expect(screen.queryByText("Level 5 · 5,250 XP")).toBeNull();
    await waitFor(() => expect(mocks.load).toHaveBeenCalledTimes(2));
    expect(screen.getByText("XP unavailable")).toBeVisible();
  });
  it("does not fetch registered XP for a guest or signed-out reader", () => {
    mocks.id = null;
    const client = new QueryClient();
    render(
      <QueryClientProvider client={client}>
        <MemberXp userId={target} />
      </QueryClientProvider>,
    );
    expect(mocks.load).not.toHaveBeenCalled();
    expect(screen.getByText("XP unavailable")).toBeVisible();
  });
});
