import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/lib/auth/passwordless.functions", () => ({ completeSignupPicture: auth.complete }));
vi.mock("@/lib/auth/guest-conversion.functions", () => ({ completeGuestConversion: auth.convert }));
const auth = vi.hoisted(() => ({
  complete: vi.fn(async () => ({ ok: true })),
  convert: vi.fn(async () => ({ linked: true })),
  callback: null as
    | null
    | ((
        event: string,
        session: {
          user: {
            id: string;
            email_confirmed_at?: string;
            user_metadata?: Record<string, unknown>;
          };
        } | null,
      ) => void),
}));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: {
      onAuthStateChange: (callback: typeof auth.callback) => {
        auth.callback = callback;
        return { data: { subscription: { unsubscribe: vi.fn() } } };
      },
    },
  },
}));
import { ChatAuthState, useChatAuthState } from "@/components/chat/auth-state";

function Probe() {
  const { recovery, recoveryUserId } = useChatAuthState();
  return <output>{recovery ? recoveryUserId : "denied"}</output>;
}
function RevisionProbe() {
  const { revision } = useChatAuthState();
  return <output>{revision}</output>;
}
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  window.history.replaceState(null, "", "/");
});
describe("provider-bound password recovery", () => {
  it("keeps null restored and recovery sessions unauthenticated without account work", () => {
    vi.useFakeTimers();
    auth.complete.mockClear();
    auth.convert.mockClear();
    render(
      <ChatAuthState>
        <Probe />
      </ChatAuthState>,
    );
    act(() => {
      auth.callback?.("INITIAL_SESSION", null);
      auth.callback?.("PASSWORD_RECOVERY", null);
      auth.callback?.("SIGNED_OUT", null);
      vi.runAllTimers();
    });
    expect(screen.getByRole("status").textContent).toBe("denied");
    expect(auth.complete).not.toHaveBeenCalled();
    expect(auth.convert).not.toHaveBeenCalled();
  });
  it("does not reset chat for duplicate sign-in or token refresh of the restored account", () => {
    vi.useFakeTimers();
    render(
      <ChatAuthState>
        <RevisionProbe />
      </ChatAuthState>,
    );
    act(() => {
      auth.callback?.("INITIAL_SESSION", { user: { id: "restored-user" } });
      auth.callback?.("SIGNED_IN", { user: { id: "restored-user" } });
      auth.callback?.("TOKEN_REFRESHED", { user: { id: "restored-user" } });
      vi.runAllTimers();
    });
    expect(screen.getByRole("status").textContent).toBe("0");
    act(() => {
      auth.callback?.("SIGNED_OUT", null);
      vi.runAllTimers();
    });
    expect(screen.getByRole("status").textContent).toBe("1");
  });
  it("rejects a forged recovery fragment even with an ordinary session", () => {
    window.history.replaceState(null, "", "/reset-password#type=recovery");
    render(
      <ChatAuthState>
        <Probe />
      </ChatAuthState>,
    );
    act(() => auth.callback?.("SIGNED_IN", { user: { id: "ordinary" } }));
    expect(screen.getByRole("status").textContent).toBe("denied");
  });
  it("binds recovery to the provider user and clears it on account switch", () => {
    render(
      <ChatAuthState>
        <Probe />
      </ChatAuthState>,
    );
    act(() => auth.callback?.("PASSWORD_RECOVERY", { user: { id: "recovery-user" } }));
    expect(screen.getByRole("status").textContent).toBe("recovery-user");
    act(() => auth.callback?.("SIGNED_IN", { user: { id: "different-user" } }));
    expect(screen.getByRole("status").textContent).toBe("denied");
  });
});

it("completes staged signup pictures after provider verification, including link reload", async () => {
  vi.useFakeTimers();
  auth.complete.mockClear();
  render(
    <ChatAuthState>
      <RevisionProbe />
    </ChatAuthState>,
  );
  await act(async () => {
    auth.callback?.("INITIAL_SESSION", {
      user: { id: "picture-owner", user_metadata: { signup_avatar_path: "private-stage" } },
    });
    auth.callback?.("SIGNED_IN", {
      user: { id: "picture-owner", user_metadata: { signup_avatar_path: "private-stage" } },
    });
    await vi.runAllTimersAsync();
  });
  expect(auth.complete).toHaveBeenCalledOnce();
  expect(screen.getByRole("status")).toHaveTextContent("1");
});
it("transfers guest history once after a verified account session, not unverified sessions", async () => {
  vi.useFakeTimers();
  auth.convert.mockClear();
  render(
    <ChatAuthState>
      <RevisionProbe />
    </ChatAuthState>,
  );
  await act(async () => {
    auth.callback?.("SIGNED_IN", { user: { id: "unconfirmed" } });
    await vi.runAllTimersAsync();
  });
  expect(auth.convert).not.toHaveBeenCalled();
  await act(async () => {
    auth.callback?.("SIGNED_IN", { user: { id: "confirmed", email_confirmed_at: "2026-12-25" } });
    auth.callback?.("TOKEN_REFRESHED", {
      user: { id: "confirmed", email_confirmed_at: "2026-12-25" },
    });
    await vi.runAllTimersAsync();
  });
  expect(auth.convert).toHaveBeenCalledOnce();
});
