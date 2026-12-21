import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useSystemRuntime } from "@/components/admin/system-runtime";
import { CHAT_GATEWAY_ENDPOINT } from "@/lib/chat/gateway";
import { useChatAuthState } from "@/components/chat/auth-state";
import { Button } from "@/components/ui/button";
import { initialAuthTestState, startSecureAuthTest } from "@/lib/dev/secure-auth-test";

const SLOW_SESSION_STATUS =
  "Still checking the current session. The preview is waiting for the saved sign-in; this page keeps waiting.";

export default function SecureAuthTestPage() {
  const { revision } = useChatAuthState();
  const runtime = useSystemRuntime();
  const [state, setState] = useState(initialAuthTestState);
  const [sessionStatus, setSessionStatus] = useState("Checking current session.");
  const [attempt, setAttempt] = useState(0);
  const stopRef = useRef<(() => void) | null>(null);
  const stop = useCallback(() => {
    stopRef.current?.();
    stopRef.current = null;
  }, []);
  useEffect(() => {
    // Reuse existing identity events; do not modify or duplicate the auth flow.
    stop();
    setState(initialAuthTestState);
    setSessionStatus("Checking current session.");
    let active = true;
    // The editor preview reads the saved sign-in through the editor, which can
    // take longer than this notice. Keep waiting so a slow answer is still shown.
    const timer = setTimeout(() => {
      if (active) setSessionStatus(SLOW_SESSION_STATUS);
    }, 5000);
    void (async () => {
      try {
        const { data, error } = await supabase.auth.getSession();
        if (!active) return;
        setSessionStatus(
          error
            ? "Session could not be read. Check the session again to retry."
            : data.session?.user.id && data.session.access_token
              ? "Signed in. Ready to start the authentication test."
              : "Signed out. Sign in through the existing login page, then return here.",
        );
      } catch {
        if (active)
          setSessionStatus("Session could not be read. Check the session again to retry.");
      } finally {
        clearTimeout(timer);
      }
    })();
    return () => {
      active = false;
      clearTimeout(timer);
      stop();
    };
  }, [revision, attempt, stop]);

  function runTest() {
    if (!import.meta.env.DEV) return;
    stop();
    stopRef.current = startSecureAuthTest({
      endpoint: runtime.websocket?.url ?? CHAT_GATEWAY_ENDPOINT,
      readSession: async () => {
        const { data, error } = await supabase.auth.getSession();
        const session = data.session;
        if (error || !session?.user.id || !session.access_token) return null;
        return { userId: session.user.id, accessToken: session.access_token };
      },
      createSocket: (endpoint) => new WebSocket(endpoint),
      onState: setState,
    });
  }

  return (
    <main
      data-secure-auth-diagnostic="page"
      style={{ visibility: "visible" }}
      className="min-h-screen bg-background px-6 py-12 text-foreground"
    >
      <div className="mx-auto max-w-xl space-y-6">
        <div>
          <p className="text-sm font-medium text-muted-foreground">
            Development only · isolated diagnostic
          </p>
          <h1 className="mt-2 text-2xl font-bold">Secure WebSocket authentication test</h1>
          <p className="mt-3 text-sm text-muted-foreground">
            Use your already signed-in account. This test does not connect production chat.
          </p>
        </div>
        <p aria-live="polite">Session: {sessionStatus}</p>
        <div
          role="status"
          aria-live="polite"
          className="space-y-3 rounded-xl border border-border bg-card p-5"
        >
          <p>Connection: {state.connection}</p>
          <p>Authentication: {state.authentication}</p>
          <p>{state.message}</p>
          {state.responseType ? <p>Response type: {state.responseType}</p> : null}
          {state.userId ? <p className="break-all">Returned userId: {state.userId}</p> : null}
        </div>
        <div className="flex flex-wrap gap-3">
          <Button onClick={runTest} disabled={state.authentication === "pending"}>
            Start authentication test
          </Button>
          <Button
            variant="outline"
            onClick={() => {
              stop();
              setState({ ...initialAuthTestState, connection: "closed", message: "Test stopped." });
            }}
          >
            Close connection
          </Button>
          <Button variant="outline" onClick={() => setAttempt((value) => value + 1)}>
            Check session again
          </Button>
        </div>
      </div>
    </main>
  );
}
