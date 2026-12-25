vi.mock("@/lib/auth/guest-conversion.functions", () => ({ completeGuestConversion: vi.fn(async () => ({ linked: false })) }));
vi.mock("@/lib/social/dashboard-visibility.functions", () => ({ loadDashboardVisibility: vi.fn(async () => ({ group: true, radio: true, competition: true, highlights: true, community: true })), saveDashboardVisibility: vi.fn() }));
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const state = vi.hoisted(() => ({
  me: { kind: "none", name: "Guest" },
  meLoaded: true,
  signup: vi.fn(),
  signin: vi.fn(),
  join: vi.fn(),
  logout: vi.fn(),
}));
vi.mock("@/components/chat/chat-context", () => ({
  useChat: () => ({
    me: state.me,
    meLoaded: state.meLoaded,
    joinAsGuest: state.join,
    signOut: state.logout,
  }),
}));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { auth: { signUp: state.signup, signInWithPassword: state.signin } },
}));
vi.mock("@/components/chat/chat-tools", () => ({
  ProfileSettings: () => <span>Profile settings</span>,
}));
vi.mock("@/components/chat/chat-theme-context", () => ({
  useChatTheme: () => ({ theme: "boobubble_default_chat" }),
}));
vi.mock("@/components/branding/brand-logo", () => ({ BrandLogo: () => <span>Yaarzo</span> }));
vi.mock("@/components/social/member-xp", () => ({ MemberXp: () => null, useMemberXp: () => ({ data: undefined }) }));
vi.mock("@/lib/auth/identity.functions", () => ({ checkUsername: vi.fn(async () => ({ available: true })), signInUsername: vi.fn() }));
vi.mock("@/lib/auth/passwordless.functions", () => ({ createPasswordlessAccount: state.signup, completeSignupPicture: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/lib/social-login.functions", () => ({
  getSocialLoginAvailability: vi.fn(async () => ({
    checked: true,
    providers: [],
    callbackUrl: null,
  })),
  checkSocialLoginInitiation: vi.fn(),
}));
vi.mock("@/lib/chat/chat.functions", () => ({
  endChatPresence: async () => ({ ok: true, data: null }),
  listOfflineChatMembers: async () => ({ ok: true, data: [] }),
  discardChatAttachment: vi.fn(),
  getChatAttachmentAvailability: vi.fn(),
  uploadChatAttachment: vi.fn(),
}));
import { ProfileAccount } from "@/components/chat/chat-parts";
beforeEach(() => {
  state.me = { kind: "none", name: "Guest" };
  state.meLoaded = true;
  state.signup.mockResolvedValue({ ok: true, message: "Check your email to verify your account." });
  state.signin.mockResolvedValue({ error: null });
  state.join.mockResolvedValue(null);
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});
describe("existing account form presentations", () => {
  it("withholds guest forms while account identity is loading", () => {
    state.meLoaded = false;
    render(<ProfileAccount initialMode="signup" />);
    expect(screen.getByRole("status")).toHaveTextContent("Checking account");
    expect(screen.queryByLabelText("Email")).toBeNull();
    expect(screen.queryByRole("button", { name: "Create Account" })).toBeNull();
  });
  it("keeps guest joining without any sign-in or duplicate signup action", async () => {
    render(<ProfileAccount />);
    expect(screen.queryByRole("button", { name: /sign in|sign up/i })).toBeNull();
    fireEvent.change(screen.getByLabelText("Nickname"), { target: { value: "Visitor" } });
    fireEvent.click(screen.getByRole("button", { name: "Join as guest" }));
    await waitFor(() => expect(state.join).toHaveBeenCalledWith("Visitor", "other"));
  });
  it("opens registration even during an existing guest session and requires email confirmation", async () => {
    state.me = { kind: "guest", name: "Visitor" };
    render(<ProfileAccount initialMode="signup" />);
    expect(screen.queryByRole("button", { name: /sign in|sign up/i })).toBeNull();
    expect(screen.getAllByRole("button", { name: "Create Account" })).toHaveLength(1);
    expect(screen.queryByLabelText("Password")).toBeNull();
    expect(screen.queryByRole("group", {name:"Registration method"})).toBeNull();
    fireEvent.change(screen.getByLabelText("Username"), { target: { value: "Visitor" } });
    fireEvent.change(screen.getByLabelText("Email Address"), { target: { value: "visitor@example.com" } });
    fireEvent.click(screen.getByRole("button", { name: "Create Account" }));
    await waitFor(() => expect(state.signup).toHaveBeenCalledTimes(1));
    const form = state.signup.mock.calls[0]?.[0].data as FormData;
    expect(form.get("username")).toBe("visitor");
    expect(form.get("email")).toBe("visitor@example.com");
    expect(await screen.findByText("Check your email to verify your account.")).toBeVisible();
    expect(state.signin).not.toHaveBeenCalled();
  });
  it("keeps login on the public presentation using the existing provider", async () => {
    render(<ProfileAccount initialMode="signin" publicAccount />);
    fireEvent.change(screen.getByLabelText("Email or Username"), { target: { value: "visitor@example.com" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "test-password" } });
    fireEvent.submit(screen.getByLabelText("Email or Username").closest("form")!);
    await waitFor(() =>
      expect(state.signin).toHaveBeenCalledWith({
        email: "visitor@example.com",
        password: "test-password",
      }),
    );
  });
  it("shows Logout and profile controls, never guest account forms, to registered users", () => {
    state.me = { kind: "user", name: "Registered" };
    render(<ProfileAccount initialMode="signup" />);
    expect(screen.queryByLabelText("Email")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Logout" }));
    expect(state.logout).toHaveBeenCalledOnce();
    expect(screen.getByText("Profile settings")).toBeVisible();
  });
});
