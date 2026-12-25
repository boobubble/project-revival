import { useState, type FormEvent } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { SocialLoginButtons } from "./social-login-buttons";
import { checkUsername } from "@/lib/auth/identity.functions";
import { registrationSchema, usernameSchema } from "@/lib/auth/identity";
import { registerWithEmail } from "@/lib/auth/account-actions";
import { useChatAuthState } from "./auth-state";

/** One signup flow shared by landing and chat: username accounts retain a verified recovery email. */
export function RegistrationForm() {
  const { revision } = useChatAuthState();
  return <RegistrationFields key={revision} />;
}

function RegistrationFields() {
  const check = useServerFn(checkUsername);
  const [method, setMethod] = useState<"email" | "username">("email");
  const [displayName, setDisplayName] = useState("");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [gender, setGender] = useState<"male" | "female" | "other">("other");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [checking, setChecking] = useState(false);
  const [availability, setAvailability] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [complete, setComplete] = useState(false);
  const available = async () => {
    const parsed = usernameSchema.safeParse(username);
    if (!parsed.success) { setAvailability(parsed.error.issues[0]?.message ?? "Check your username."); return false; }
    const result = await check({ data: parsed.data });
    setAvailability(result.available ? "Username is available." : "This username is unavailable. Choose another.");
    return result.available;
  };
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy || checking || complete) return;
    if (password !== confirm) { setNote("Passwords do not match."); return; }
    const parsed = registrationSchema.safeParse({ email, password, displayName,
      ...(method === "username" ? { username } : {}), gender });
    if (!parsed.success) { setNote(parsed.error.issues[0]?.message ?? "Check your registration details."); return; }
    setBusy(true); setNote(null);
    try {
      if (method === "username" && !(await available())) return;
      const message = await registerWithEmail(parsed.data.email, password, displayName, parsed.data.username, gender);
      setNote(message ?? "Your account is ready. You can continue to Yaarzo.");
      setComplete(message === null || message.startsWith("Check your email"));
    } catch { setNote("Your account could not be created. Check username availability and try again."); }
    finally { setBusy(false); }
  };
  const field = "h-10 bg-background/55 text-sm";
  const label = "mb-1 block text-xs font-semibold text-muted-foreground";
  return <form onSubmit={submit} className="space-y-3">
    <div className="grid grid-cols-2 gap-2" role="group" aria-label="Registration method">
      {(["email", "username"] as const).map((value) => <Button key={value} type="button"
        variant={method === value ? "default" : "outline"} aria-pressed={method === value} disabled={busy || complete}
        onClick={() => { setMethod(value); setNote(null); }} className="text-xs">
        {value === "email" ? "Continue with Email" : "Continue with Username"}
      </Button>)}
    </div>
    <div><label htmlFor="auth-register-name" className={label}>Display Name</label>
      <Input id="auth-register-name" value={displayName} onChange={(e) => setDisplayName(e.target.value)} autoComplete="nickname" className={field} required maxLength={40} disabled={complete} /></div>
    {method === "username" ? <div>
      <label htmlFor="auth-register-username" className={label}>Username</label>
      <Input id="auth-register-username" value={username} onChange={(e) => { setUsername(e.target.value); setAvailability(null); }}
        className={field} autoComplete="username" required minLength={3} maxLength={20} pattern="[A-Za-z0-9_]+" disabled={busy || checking || complete} aria-describedby="username-help" />
      <p id="username-help" className="mt-1 text-xs text-muted-foreground">3–20 letters, numbers or underscores. Usernames are not case-sensitive.</p>
      <Button type="button" variant="link" className="h-auto p-0 text-xs" disabled={checking || busy || complete}
        onClick={async () => { setChecking(true); try { await available(); } catch { setAvailability("Availability could not be checked. Please retry."); } finally { setChecking(false); } }}>
        {checking ? "Checking…" : "Check availability"}</Button>
      {availability ? <p role="status" className="text-xs text-muted-foreground">{availability}</p> : null}
      <p className="text-xs text-muted-foreground">Use your username to sign in. A real email is required to verify and recover your account; it is not displayed on your profile.</p>
    </div> : null}
    <div><label htmlFor="auth-register-email" className={label}>{method === "username" ? "Verification & recovery email" : "Email"}</label>
      <Input id="auth-register-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" className={field} required maxLength={254} disabled={complete} /></div>
    <div><label htmlFor="auth-register-gender" className={label}>Gender (optional)</label>
      <Select value={gender} onValueChange={(v) => { if (v === "male" || v === "female" || v === "other") setGender(v); }} disabled={complete}>
        <SelectTrigger id="auth-register-gender" className={field}><SelectValue /></SelectTrigger>
        <SelectContent><SelectItem value="other">Prefer not to say / Other</SelectItem><SelectItem value="male">Male</SelectItem><SelectItem value="female">Female</SelectItem></SelectContent>
      </Select></div>
    <div><label htmlFor="auth-register-password" className={label}>Password</label>
      <Input id="auth-register-password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" className={field} required minLength={6} maxLength={128} disabled={complete} /></div>
    <div><label htmlFor="auth-register-confirm" className={label}>Confirm Password</label>
      <Input id="auth-register-confirm" type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" className={field} required minLength={6} maxLength={128} disabled={complete} /></div>
    {note ? <p role="status" className="text-xs leading-5 text-alert">{note}</p> : null}
    <Button type="submit" disabled={busy || checking || complete} className="accent-button h-10 w-full text-sm">{busy ? "Creating account…" : complete ? "Account created" : "Create Account"}</Button>
    <SocialLoginButtons />
  </form>;
}
