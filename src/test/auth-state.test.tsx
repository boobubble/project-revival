import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const auth = vi.hoisted(() => ({
  callback: null as null | ((event: string, session: { user: { id: string } } | null) => void),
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
