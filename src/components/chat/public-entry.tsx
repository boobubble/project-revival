import { useEffect, useState } from "react";
import { Navigate } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { useChatAuthState } from "./auth-state";

type GateResult = { revision: number; signedIn: boolean };

/**
 * Public entry redirect only; private handlers retain their own authorization.
 *
 * `openWhileVerifying` renders the children immediately so server-rendered
 * marketing content reaches crawlers and first paint; a confirmed signed-in
 * session still redirects to the chatroom as soon as the auth check resolves.
 * Without it, the gate blocks with a splash until the session is verified.
 */
export function PublicEntry({
  children,
  openWhileVerifying = false,
}: {
  children: React.ReactNode;
  openWhileVerifying?: boolean;
}) {
  const { revision } = useChatAuthState();
  const [result, setResult] = useState<GateResult | null>(null);
  useEffect(() => {
    let current = true;
    void supabase.auth.getUser().then(
      ({ data, error }) => {
        if (current) setResult({ revision, signedIn: !error && !!data.user });
      },
      () => {
        if (current) setResult({ revision, signedIn: false });
      },
    );
    return () => {
      current = false;
    };
  }, [revision]);
  const verified = result !== null && result.revision === revision;
  if (verified && result.signedIn)
    return <Navigate to="/chatroom" search={{}} replace />;
  if (!verified && !openWhileVerifying)
    return (
      <div
        role="status"
        className="flex min-h-dvh items-center justify-center bg-background text-muted-foreground"
      >
        Opening Yaarzo…
      </div>
    );
  return <>{children}</>;
}
