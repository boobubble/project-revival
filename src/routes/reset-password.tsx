import { BrandLogo } from "@/components/branding/brand-logo";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useChatAuthState } from "@/components/chat/auth-state";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/reset-password")({
  head: () => ({
    meta: [
      { title: "Reset Password — Yaarzo" },
      { name: "description", content: "Securely reset your Yaarzo account password." },
      { property: "og:title", content: "Reset Password — Yaarzo" },
      { property: "og:description", content: "Securely reset your Yaarzo account password." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: ResetPassword,
});

function ResetPassword() {
  const { recovery, recoveryUserId, revision, callbackError } = useChatAuthState();
  const [verified, setVerified] = useState(false);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setVerified(false);
    if (recovery && !callbackError) {
      void supabase.auth
        .getUser()
        .then(({ data, error }) => {
          if (!cancelled) setVerified(!error && !!data.user && data.user.id === recoveryUserId);
        })
        .catch(() => {
          if (!cancelled) setVerified(false);
        });
    }
    return () => {
      cancelled = true;
    };
  }, [recovery, recoveryUserId, revision, callbackError]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!verified || done) return;
    if (password !== confirm) return setNote("Passwords do not match.");
    setBusy(true);
    setNote(null);
    try {
      const verifiedUser = await supabase.auth.getUser();
      if (
        verifiedUser.error ||
        !verifiedUser.data.user ||
        verifiedUser.data.user.id !== recoveryUserId
      ) {
        setVerified(false);
        return setNote("Open a new password reset link to continue.");
      }
      // Recovery sessions are exempt from current_password; never send it here.
      const { error } = await supabase.auth.updateUser({ password });
      if (error) setNote(error.message);
      else {
        setDone(true);
        setPassword("");
        setConfirm("");
        window.history.replaceState(null, "", window.location.pathname);
        await supabase.auth.signOut();
      }
    } catch {
      setNote("Unable to connect. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-6 text-foreground">
      <div className="w-full max-w-sm">
        <BrandLogo />
        <h2 className="mt-3 text-lg font-semibold">Reset password</h2>
        {done ? (
          <p role="status" className="mt-4 text-sm text-success">
            Password updated. Sign in with your new password.
          </p>
        ) : verified ? (
          <form onSubmit={submit} className="mt-5 space-y-4">
            <div className="space-y-2">
              <Label htmlFor="new-password">New password</Label>
              <Input
                id="new-password"
                type="password"
                autoComplete="new-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
                minLength={6}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="confirm-password">Confirm password</Label>
              <Input
                id="confirm-password"
                type="password"
                autoComplete="new-password"
                value={confirm}
                onChange={(event) => setConfirm(event.target.value)}
                required
                minLength={6}
              />
            </div>
            {note ? (
              <p role="alert" className="text-sm text-alert">
                {note}
              </p>
            ) : null}
            <Button disabled={busy} type="submit" className="w-full">
              {busy ? "Saving…" : "Save password"}
            </Button>
          </form>
        ) : (
          <p role="status" className="mt-4 text-sm text-muted-foreground">
            Open a valid password reset link from your email to continue.
          </p>
        )}
        <Button asChild variant="outline" className="mt-5">
          <Link to="/">Back to Yaarzo</Link>
        </Button>
      </div>
    </main>
  );
}
