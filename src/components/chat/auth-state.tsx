import { useServerFn } from "@tanstack/react-start";
import { completeSignupPicture } from "@/lib/auth/passwordless.functions";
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
  const completePicture = useServerFn(completeSignupPicture);
  const [pictureError, setPictureError] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);
  const [recoveryUserId, setRecoveryUserId] = useState<string | null>(null);
  const [callbackError, setCallbackError] = useState(false);

  useEffect(() => {
    setCallbackError(hasAuthCallbackError(window.location.hash, window.location.search));
    let active = true;
    let identity: string | null | undefined;
    const completing = new Set<string>();
    const timers = new Set<ReturnType<typeof setTimeout>>();
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      const nextIdentity = session?.user.id ?? null;
      const changedIdentity = identity !== nextIdentity;
      identity = nextIdentity;
      if (session?.user.user_metadata?.["signup_avatar_path"] && !completing.has(session.user.id)) {
        completing.add(session.user.id);
        const userId = session.user.id;
        const timer = setTimeout(() => {
          timers.delete(timer);
          void completePicture().then(() => { if (!active || identity !== userId) return; setPictureError(null); setRevision((value) => value + 1); }).catch(() => {
            if (!active || identity !== userId) return;
            completing.delete(userId);
            setPictureError("Your account is verified, but the picture could not be saved. Try again in profile settings.");
          });
        }, 0);
        timers.add(timer);
      }
      // Only a provider-processed recovery event authorizes this page; a URL
      // fragment is user-controlled and never establishes recovery ownership.
      if (event === "PASSWORD_RECOVERY") setRecoveryUserId(session?.user.id ?? null);
      else if (event === "SIGNED_OUT") { setRecoveryUserId(null); setPictureError(null); }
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
      active = false;
      data.subscription.unsubscribe();
      for (const timer of timers) clearTimeout(timer);
    };
  }, [completePicture]);

  return (
    <AuthState.Provider
      value={{ revision, recovery: recoveryUserId !== null, recoveryUserId, callbackError }}
    >
      {pictureError ? <p role="alert" className="px-4 py-3 text-sm text-alert">{pictureError}</p> : null}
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
