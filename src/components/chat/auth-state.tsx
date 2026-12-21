import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { supabase } from "@/integrations/supabase/client";
import { hasAuthCallbackError } from "@/lib/auth-recovery";

const AuthState = createContext({
  revision: 0,
  recovery: false,
  recoveryUserId: null as string | null,
  callbackError: false,
});

export function ChatAuthState({ children }: { children: ReactNode }) {
  const [revision, setRevision] = useState(0);
  const [recoveryUserId, setRecoveryUserId] = useState<string | null>(null);
  const [callbackError, setCallbackError] = useState(false);

  useEffect(() => {
    setCallbackError(hasAuthCallbackError(window.location.hash, window.location.search));
    let identity: string | null | undefined;
    const timers = new Set<ReturnType<typeof setTimeout>>();
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      const nextIdentity = session?.user.id ?? null;
      const changedIdentity = identity !== nextIdentity;
      identity = nextIdentity;
      // Only a provider-processed recovery event authorizes this page; a URL
      // fragment is user-controlled and never establishes recovery ownership.
      if (event === "PASSWORD_RECOVERY") setRecoveryUserId(session?.user.id ?? null);
      else if (event === "SIGNED_OUT") setRecoveryUserId(null);
      else setRecoveryUserId((current) => (current === session?.user.id ? current : null));
      if (
        (["SIGNED_IN", "SIGNED_OUT"].includes(event) && changedIdentity) ||
        ["USER_UPDATED", "PASSWORD_RECOVERY"].includes(event)
      ) {
        // Avoid calling Auth again while Supabase holds its auth callback lock.
        const timer = setTimeout(() => {
          timers.delete(timer);
          setRevision((current) => current + 1);
        }, 0);
        timers.add(timer);
      }
    });
    return () => {
      data.subscription.unsubscribe();
      for (const timer of timers) clearTimeout(timer);
    };
  }, []);

  return (
    <AuthState.Provider
      value={{ revision, recovery: recoveryUserId !== null, recoveryUserId, callbackError }}
    >
      {callbackError ? (
        <p
          role="alert"
          className="border-b border-border bg-background px-4 py-3 text-sm text-alert"
        >
          Authentication could not be completed. The link may be expired, or access was cancelled.
          Please try again.
        </p>
      ) : null}
      {children}
    </AuthState.Provider>
  );
}

export const useChatAuthState = () => useContext(AuthState);
