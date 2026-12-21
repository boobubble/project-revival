import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const mock = vi.hoisted(() => ({ load: vi.fn(), check: vi.fn(), oauth: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/lib/social-login.functions", () => ({
  getSocialLoginAvailability: mock.load,
  checkSocialLoginInitiation: mock.check,
}));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { auth: { signInWithOAuth: mock.oauth } },
}));
import { SocialLoginButtons } from "@/components/chat/social-login-buttons";
beforeEach(() => {
  vi.clearAllMocks();
  mock.check.mockResolvedValue({ allowed: true });
  mock.oauth.mockResolvedValue({ error: null });
});
afterEach(cleanup);
describe("social login controls", () => {
  it("shows only actual enabled providers and starts the existing OAuth flow through a public return page", async () => {
    mock.load.mockResolvedValue({
      checked: true,
      providers: [
        { id: "google", enabled: true },
        { id: "facebook", enabled: false },
      ],
    });
    render(<SocialLoginButtons />);
    fireEvent.click(await screen.findByRole("button", { name: "Continue with Google" }));
    await waitFor(() =>
      expect(mock.oauth).toHaveBeenCalledWith({
        provider: "google",
        options: { redirectTo: `${window.location.origin}/account` },
      }),
    );
    expect(mock.check).toHaveBeenCalledWith({ data: "google" });
    expect(screen.queryByRole("button", { name: "Continue with Facebook" })).toBeNull();
  });
  it("rejects initiation if a provider was disabled after the form loaded", async () => {
    mock.load.mockResolvedValue({ checked: true, providers: [{ id: "discord", enabled: true }] });
    mock.check.mockResolvedValue({ allowed: false });
    render(<SocialLoginButtons />);
    fireEvent.click(await screen.findByRole("button", { name: "Continue with Discord" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("no longer available");
    expect(mock.oauth).not.toHaveBeenCalled();
  });
  it("handles provider initiation failure without displaying raw credentials or provider responses", async () => {
    mock.load.mockResolvedValue({ checked: true, providers: [{ id: "apple", enabled: true }] });
    mock.oauth.mockResolvedValue({ error: { message: "private provider response" } });
    render(<SocialLoginButtons />);
    fireEvent.click(await screen.findByRole("button", { name: "Continue with Apple" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Social login could not start");
    expect(screen.queryByText("private provider response")).toBeNull();
  });
});
