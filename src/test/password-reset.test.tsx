import { fireEvent, render, screen, waitFor, cleanup } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  recovery: true,
  getUser: vi.fn(),
  updateUser: vi.fn(),
  signOut: vi.fn(),
}));

vi.mock("@/components/chat/auth-state", () => ({
  useChatAuthState: () => ({
    recovery: state.recovery,
    recoveryUserId: "verified-user",
    revision: 0,
    callbackError: false,
  }),
}));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: { getUser: state.getUser, updateUser: state.updateUser, signOut: state.signOut },
  },
}));
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: { component: () => React.ReactNode }) => ({ options }),
  Link: ({ children }: { children: React.ReactNode }) => <span>{children}</span>,
}));

import { Route } from "@/routes/reset-password";

describe("password reset form", () => {
  beforeEach(() => {
    state.recovery = true;
    state.getUser.mockResolvedValue({ data: { user: { id: "verified-user" } }, error: null });
    state.updateUser.mockResolvedValue({ error: null });
    state.signOut.mockResolvedValue({ error: null });
  });
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("never offers a reset to an ordinary signed-in session", () => {
    state.recovery = false;
    const Page = Route.options.component;
    if (!Page) throw new Error("Missing recovery page");
    render(<Page />);
    expect(screen.queryByLabelText("New password")).toBeNull();
    expect(state.getUser).not.toHaveBeenCalled();
  });

  it("requires a verified recovery user", async () => {
    state.getUser.mockResolvedValue({ data: { user: null }, error: { message: "Expired" } });
    const Page = Route.options.component;
    if (!Page) throw new Error("Missing recovery page");
    render(<Page />);
    await waitFor(() => expect(state.getUser).toHaveBeenCalled());
    expect(screen.queryByLabelText("New password")).toBeNull();
  });

  it("updates only the new password and signs out after success", async () => {
    const Page = Route.options.component;
    if (!Page) throw new Error("Missing recovery page");
    render(<Page />);
    fireEvent.change(await screen.findByLabelText("New password"), {
      target: { value: "SafeNewPassword42" },
    });
    fireEvent.change(screen.getByLabelText("Confirm password"), {
      target: { value: "SafeNewPassword42" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save password" }));
    await waitFor(() =>
      expect(state.updateUser).toHaveBeenCalledWith({ password: "SafeNewPassword42" }),
    );
    await waitFor(() => expect(state.signOut).toHaveBeenCalledOnce());
  });

  it("rejects a different account from the provider recovery event", async () => {
    state.getUser.mockResolvedValue({ data: { user: { id: "other-user" } }, error: null });
    const Page = Route.options.component;
    if (!Page) throw new Error("Missing recovery page");
    render(<Page />);
    await waitFor(() => expect(state.getUser).toHaveBeenCalled());
    expect(screen.queryByLabelText("New password")).toBeNull();
    expect(state.updateUser).not.toHaveBeenCalled();
  });

  it("does not submit mismatched passwords", async () => {
    const Page = Route.options.component;
    if (!Page) throw new Error("Missing recovery page");
    render(<Page />);
    fireEvent.change(await screen.findByLabelText("New password"), {
      target: { value: "SafeNewPassword42" },
    });
    fireEvent.change(screen.getByLabelText("Confirm password"), {
      target: { value: "DifferentPassword42" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save password" }));
    expect(state.updateUser).not.toHaveBeenCalled();
  });
});
