import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useChatAuthState } from "@/components/chat/auth-state";
export function useSocialIdentity(enabled = true) {
  const { revision } = useChatAuthState();
  const [state, setState] = useState<{ revision: number; id: string | null }>();
  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    void supabase.auth
      .getUser()
      .then(({ data, error }) => {
        if (alive) setState({ revision, id: error ? null : (data.user?.id ?? null) });
      })
      .catch(() => {
        if (alive) setState({ revision, id: null });
      });
    return () => {
      alive = false;
    };
  }, [revision, enabled]);
  return { revision, id: !enabled ? null : state?.revision === revision ? state.id : undefined };
}
