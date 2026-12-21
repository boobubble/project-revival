import { useState, type FormEvent, type ReactNode } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Eye, EyeOff, RefreshCw } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { BrandLogo } from "@/components/branding/brand-logo";
import { ChatProvider, useChat } from "@/components/chat/chat-context";
import { SocialLoginButtons } from "@/components/chat/social-login-buttons";
import {
  guestNickname,
  newGuestTag,
  registerWithEmail,
  sendPasswordReset,
  signInWithEmail,
} from "@/lib/auth/account-actions";

export type AuthView = "login" | "guest" | "register";
type View = AuthView | "forgot";

const field = "h-10 bg-background/55 text-sm";
const label = "mb-1 block text-xs font-semibold text-muted-foreground";

function Note({ children }: { children: ReactNode }) {
  return (
    <p role="status" className="text-xs leading-5 text-alert">
      {children}
    </p>
  );
}

function PasswordInput({
  id,
  value,
  onChange,
  autoComplete,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  autoComplete: string;
}) {
  const [shown, setShown] = useState(false);
  return (
    <div className="relative">
      <Input
        id={id}
        type={shown ? "text" : "password"}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        autoComplete={autoComplete}
        className={`${field} pr-10`}
        required
        minLength={6}
      />
      <button
        type="button"
        onClick={() => setShown(!shown)}
        aria-label={shown ? "Hide password" : "Show password"}
        aria-pressed={shown}
        className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-muted-foreground hover:text-foreground"
      >
        {shown ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
      </button>
    </div>
  );
}

function LoginForm({ onForgot }: { onForgot: () => void }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setNote(null);
    try {
      // A confirmed session is picked up by the public entry check, which opens Chatrooms.
      const error = await signInWithEmail(email, password);
      if (error) setNote(error);
    } catch {
      setNote("Unable to connect. Please try again.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <form onSubmit={submit} className="space-y-3">
      <div>
        <label htmlFor="auth-login-email" className={label}>
          Email
        </label>
        <Input
          id="auth-login-email"
          type="email"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className={field}
          required
        />
      </div>
      <div>
        <label htmlFor="auth-login-password" className={label}>
          Password
        </label>
        <PasswordInput
          id="auth-login-password"
          value={password}
          onChange={setPassword}
          autoComplete="current-password"
        />
      </div>
      <div className="text-right">
        <Button type="button" variant="link" onClick={onForgot} className="h-auto p-0 text-xs">
          Forgot password?
        </Button>
      </div>
      {note ? <Note>{note}</Note> : null}
      <Button type="submit" disabled={busy} className="accent-button h-10 w-full text-sm">
        {busy ? "Logging in…" : "Login"}
      </Button>
      <SocialLoginButtons />
    </form>
  );
}

function ForgotForm({ onBack }: { onBack: () => void }) {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setNote(null);
    try {
      setNote(await sendPasswordReset(email));
    } catch {
      setNote("Unable to connect. Please try again.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <form onSubmit={submit} className="space-y-3">
      <p className="text-xs leading-5 text-muted-foreground">
        Enter your account email and we will send you a link to set a new password.
      </p>
      <div>
        <label htmlFor="auth-forgot-email" className={label}>
          Email
        </label>
        <Input
          id="auth-forgot-email"
          type="email"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className={field}
          required
        />
      </div>
      {note ? <Note>{note}</Note> : null}
      <Button type="submit" disabled={busy} className="accent-button h-10 w-full text-sm">
        {busy ? "Sending…" : "Send reset link"}
      </Button>
      <Button type="button" variant="link" onClick={onBack} className="h-auto w-full p-0 text-xs">
        Back to Login
      </Button>
    </form>
  );
}

function GuestForm() {
  const { me, meLoaded, joinAsGuest } = useChat();
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [tag, setTag] = useState(newGuestTag);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const enter = () => navigate({ to: "/chatroom", search: {} });

  if (!meLoaded) return <Note>Checking for an existing guest session…</Note>;
  if (me.kind === "guest")
    return (
      <div className="space-y-3">
        <p className="text-sm leading-6 text-foreground">
          You already have a guest session as <strong>{me.name}</strong>.
        </p>
        <Button
          type="button"
          onClick={() => void enter()}
          className="accent-button h-10 w-full text-sm"
        >
          Continue to Chatrooms
        </Button>
      </div>
    );

  const preview = guestNickname(name, tag);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (!preview.ok) {
      setNote(preview.error);
      return;
    }
    setBusy(true);
    setNote(null);
    try {
      const error = await joinAsGuest(preview.nickname, "other");
      if (error) {
        setNote(error);
        setTag(newGuestTag());
      } else await enter();
    } catch {
      setNote("Unable to connect. Please try again.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <form onSubmit={submit} className="space-y-3" noValidate>
      <div>
        <label htmlFor="auth-guest-name" className={label}>
          Guest name
        </label>
        <Input
          id="auth-guest-name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          autoComplete="nickname"
          className={field}
          maxLength={19}
        />
      </div>
      <div className="flex items-center justify-between gap-3 rounded-md border border-border bg-background/40 px-3 py-2">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold text-muted-foreground">Your guest ID</p>
          <p data-testid="guest-id" className="font-mono text-sm font-bold text-primary">
            {tag}
          </p>
          <p className="truncate text-[11px] text-muted-foreground">
            {preview.ok
              ? `You will appear as ${preview.nickname}`
              : "Added to the end of your name"}
          </p>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => setTag(newGuestTag())}
          className="shrink-0 text-xs"
        >
          <RefreshCw className="size-3.5" /> New ID
        </Button>
      </div>
      <p className="text-[11px] leading-4 text-muted-foreground">
        Guests can chat in public rooms. Nothing starts until you press the button below.
      </p>
      {note ? <Note>{note}</Note> : null}
      <Button type="submit" disabled={busy} className="accent-button h-10 w-full text-sm">
        {busy ? "Starting guest session…" : "Continue as Guest"}
      </Button>
    </form>
  );
}

function RegisterForm() {
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (password !== confirm) {
      setNote("Passwords do not match.");
      return;
    }
    setBusy(true);
    setNote(null);
    try {
      const message = await registerWithEmail(email, password, displayName.trim());
      if (message) setNote(message);
    } catch {
      setNote("Unable to connect. Please try again.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <form onSubmit={submit} className="space-y-3">
      <div>
        <label htmlFor="auth-register-name" className={label}>
          Display Name
        </label>
        <Input
          id="auth-register-name"
          value={displayName}
          onChange={(e) => setDisplayName(e.target.value)}
          autoComplete="nickname"
          className={field}
          required
          maxLength={40}
        />
      </div>
      <div>
        <label htmlFor="auth-register-email" className={label}>
          Email
        </label>
        <Input
          id="auth-register-email"
          type="email"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className={field}
          required
        />
      </div>
      <div>
        <label htmlFor="auth-register-password" className={label}>
          Password
        </label>
        <PasswordInput
          id="auth-register-password"
          value={password}
          onChange={setPassword}
          autoComplete="new-password"
        />
      </div>
      <div>
        <label htmlFor="auth-register-confirm" className={label}>
          Confirm Password
        </label>
        <PasswordInput
          id="auth-register-confirm"
          value={confirm}
          onChange={setConfirm}
          autoComplete="new-password"
        />
      </div>
      {note ? <Note>{note}</Note> : null}
      <Button type="submit" disabled={busy} className="accent-button h-10 w-full text-sm">
        {busy ? "Creating account…" : "Create Account"}
      </Button>
      <SocialLoginButtons />
    </form>
  );
}

const titles: Record<View, string> = {
  login: "Welcome to Yaarzo",
  guest: "Welcome to Yaarzo",
  forgot: "Reset your password",
  register: "Create your account",
};

/** One landing popup for login, guest entry and registration; it never navigates on open or tab change. */
export function AuthModal({
  view,
  onViewChange,
}: {
  view: AuthView | null;
  onViewChange: (view: AuthView | null) => void;
}) {
  const [forgot, setForgot] = useState(false);
  const shown: View | null = view === "login" && forgot ? "forgot" : view;
  const change = (next: AuthView | null) => {
    setForgot(false);
    onViewChange(next);
  };
  return (
    <Dialog open={view !== null} onOpenChange={(open) => (open ? undefined : change(null))}>
      {shown ? (
        <DialogContent className="max-h-[calc(100dvh-1.5rem)] max-w-md gap-4 p-5 sm:p-6">
          <div className="flex justify-center">
            <BrandLogo />
          </div>
          <DialogTitle className="text-center text-base">{titles[shown]}</DialogTitle>
          <DialogDescription className="sr-only">
            Login, continue as a guest or create a Yaarzo account.
          </DialogDescription>
          {shown === "login" || shown === "guest" ? (
            <div role="tablist" aria-label="Ways to enter" className="grid grid-cols-2 gap-1">
              {(
                [
                  ["login", "Login"],
                  ["guest", "Continue as Guest"],
                ] as const
              ).map(([id, text]) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={shown === id}
                  data-on={shown === id}
                  onClick={() => change(id)}
                  className="h-9 rounded-md border border-border px-2 text-xs font-bold text-muted-foreground data-[on=true]:border-primary/60 data-[on=true]:bg-secondary data-[on=true]:text-primary"
                >
                  {text}
                </button>
              ))}
            </div>
          ) : null}
          {shown === "login" ? <LoginForm onForgot={() => setForgot(true)} /> : null}
          {shown === "forgot" ? <ForgotForm onBack={() => setForgot(false)} /> : null}
          {shown === "guest" ? (
            <ChatProvider>
              <GuestForm />
            </ChatProvider>
          ) : null}
          {shown === "register" ? <RegisterForm /> : null}
          <p className="border-t border-border pt-3 text-center text-xs text-muted-foreground">
            {shown === "register" ? "Already have an account? " : "New to Yaarzo? "}
            <Button
              type="button"
              variant="link"
              onClick={() => change(shown === "register" ? "login" : "register")}
              className="h-auto p-0 text-xs font-bold"
            >
              {shown === "register" ? "Back to Login" : "Create Account"}
            </Button>
          </p>
        </DialogContent>
      ) : null}
    </Dialog>
  );
}
