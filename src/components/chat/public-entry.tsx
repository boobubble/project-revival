import { useEffect, useState } from "react";
import { Navigate } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { useChatAuthState } from "./auth-state";

/** Public entry redirect only; private handlers retain their own authorization. */
export function PublicEntry({ children }: { children: React.ReactNode }) {
  const { revision } = useChatAuthState();
  const [result, setResult] = useState<{ revision: number; signedIn: boolean } | null>(null);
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
  if (!result || result.revision !== revision)
    return (
      <div
        role="status"
        className="flex min-h-dvh items-center justify-center bg-background text-muted-foreground"
      >
        Opening Yaarzo…
      </div>
    );
  return result.signedIn ? <Navigate to="/chatroom" search={{}} replace /> : children;
}
