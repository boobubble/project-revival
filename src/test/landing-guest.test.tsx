import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";

const state = vi.hoisted(() => ({
  me: { kind: "none", name: "Guest" } as { kind: string; name: string },
  join: vi.fn(),
  navigate: vi.fn(),
  signin: vi.fn(),
  signup: vi.fn(),
}));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/lib/auth/identity.functions", () => ({ checkUsername: vi.fn(), signInUsername: vi.fn() }));
vi.mock("@tanstack/react-router", () => ({
  Link: ({ to, children, ...props }: { to: string; children: ReactNode }) => (
    <a href={to} {...(props as object)}>
      {children}
    </a>
  ),
  useNavigate: () => state.navigate,
}));
vi.mock("@/components/branding/brand-logo", () => ({ BrandLogo: () => <span>Yaarzo</span> }));
vi.mock("@/components/theme/theme-provider", () => ({ ThemeIcon: () => <button>Theme</button> }));
vi.mock("@/components/chat/social-login-buttons", () => ({ SocialLoginButtons: () => null }));
vi.mock("@/components/chat/chat-context", () => ({
  ChatProvider: ({ children }: { children: ReactNode }) => <>{children}</>,
  useChat: () => ({ me: state.me, meLoaded: true, joinAsGuest: state.join }),
}));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { auth: { signInWithPassword: state.signin, signUp: state.signup } },
}));
import { YaarzoLanding } from "@/components/landing/yaarzo-landing";
import { guestNickname } from "@/lib/auth/account-actions";

beforeEach(() => {
  state.me = { kind: "none", name: "Guest" };
  state.join.mockResolvedValue(null);
  state.signin.mockResolvedValue({ error: null });
  state.signup.mockResolvedValue({ data: { session: null }, error: null });
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("landing entry popup", () => {
  it("offers only Join Yaarzo and Login, with no separate guest button", () => {
    render(<YaarzoLanding />);
    expect(screen.getAllByRole("button", { name: "Join Yaarzo" })).toHaveLength(2);
    expect(screen.getAllByRole("button", { name: "Login" })).toHaveLength(1);
    expect(screen.queryByText("Continue as Guest")).toBeNull();
    expect(screen.queryByRole("dialog")).toBeNull();
  });
  it.each(["Join Yaarzo", "Login"])("%s opens the popup on the Login tab", (name) => {
    render(<YaarzoLanding />);
    fireEvent.click(screen.getAllByRole("button", { name })[0]!);
    expect(screen.getByRole("dialog")).toBeVisible();
    expect(screen.getByRole("tab", { name: "Login" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByLabelText("Password")).toBeVisible();
    expect(state.navigate).not.toHaveBeenCalled();
  });
  it("shows the guest ID first and starts a guest session only on submit", async () => {
    render(<YaarzoLanding />);
    fireEvent.click(screen.getAllByRole("button", { name: "Login" })[0]!);
    fireEvent.click(screen.getByRole("tab", { name: "Continue as Guest" }));
    const id = screen.getByTestId("guest-id").textContent ?? "";
    expect(id).toMatch(/^\d{4}$/);
    expect(state.join).not.toHaveBeenCalled();
    expect(state.navigate).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Continue as Guest" }));
    expect(screen.getByRole("status")).toHaveTextContent("2–19 letters");
    expect(state.join).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText("Guest name"), { target: { value: "Rahul" } });
    fireEvent.click(screen.getByRole("button", { name: "Continue as Guest" }));
    await waitFor(() =>
      expect(state.navigate).toHaveBeenCalledWith({ to: "/chatroom", search: {} }),
    );
    expect(state.join).toHaveBeenCalledTimes(1);
    expect(state.join).toHaveBeenCalledWith(`Rahul_${id}`, "other");
  });
  it("does not create a second guest session when one exists", () => {
    state.me = { kind: "guest", name: "Rahul_1234" };
    render(<YaarzoLanding />);
    fireEvent.click(screen.getAllByRole("button", { name: "Login" })[0]!);
    fireEvent.click(screen.getByRole("tab", { name: "Continue as Guest" }));
    fireEvent.click(screen.getByRole("button", { name: "Continue to Chatrooms" }));
    expect(state.join).not.toHaveBeenCalled();
    expect(state.navigate).toHaveBeenCalledWith({ to: "/chatroom", search: {} });
  });
  it("registers inside the popup and refuses mismatched passwords", async () => {
    render(<YaarzoLanding />);
    fireEvent.click(screen.getAllByRole("button", { name: "Login" })[0]!);
    fireEvent.click(screen.getByRole("button", { name: "Create Account" }));
    fireEvent.change(screen.getByLabelText("Display Name"), { target: { value: "Rahul" } });
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "r@example.com" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "secret12" } });
    fireEvent.change(screen.getByLabelText("Confirm Password"), { target: { value: "secret13" } });
    fireEvent.click(screen.getByRole("button", { name: "Create Account" }));
    expect(screen.getByRole("status")).toHaveTextContent("Passwords do not match");
    expect(state.signup).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText("Confirm Password"), { target: { value: "secret12" } });
    fireEvent.click(screen.getByRole("button", { name: "Create Account" }));
    await waitFor(() => expect(state.signup).toHaveBeenCalledTimes(1));
    expect(await screen.findByRole("status")).toHaveTextContent("Check your email");
    fireEvent.click(screen.getByRole("button", { name: "Back to Login" }));
    expect(screen.getByRole("tab", { name: "Login" })).toHaveAttribute("aria-selected", "true");
  });
  it("logs in with the existing email sign-in", async () => {
    render(<YaarzoLanding />);
    fireEvent.click(screen.getAllByRole("button", { name: "Login" })[0]!);
    fireEvent.change(screen.getByLabelText("Email or Username"), { target: { value: "r@example.com" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "secret12" } });
    fireEvent.click(screen.getAllByRole("button", { name: "Login" }).at(-1)!);
    await waitFor(() =>
      expect(state.signin).toHaveBeenCalledWith({ email: "r@example.com", password: "secret12" }),
    );
  });
});

describe("guest names", () => {
  it("joins the name and ID within the existing nickname rule", () => {
    expect(guestNickname(" Rahul ", "4821")).toEqual({ ok: true, nickname: "Rahul_4821" });
    expect(guestNickname("a", "4821").ok).toBe(false);
    expect(guestNickname("bad#name", "4821").ok).toBe(false);
    expect(guestNickname("x".repeat(20), "4821").ok).toBe(false);
  });
});
