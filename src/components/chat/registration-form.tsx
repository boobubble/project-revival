import { useEffect, useState, type FormEvent } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { checkUsername } from "@/lib/auth/identity.functions";
import { createPasswordlessAccount } from "@/lib/auth/passwordless.functions";
import { passwordlessRegistrationSchema, usernameSchema } from "@/lib/auth/identity";
import { sendEmailSignIn } from "@/lib/auth/account-actions";
import { validateProfileImage } from "@/lib/chat/profile-assets";
import { supabase } from "@/integrations/supabase/client";

/** One passwordless signup flow shared by landing, account and consent screens. */
export function RegistrationForm() {
  const check = useServerFn(checkUsername);
  const create = useServerFn(createPasswordlessAccount);
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [gender, setGender] = useState<"male" | "female" | "other">("other");
  const [picture, setPicture] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [availability, setAvailability] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [waiting, setWaiting] = useState(false);
  const [complete, setComplete] = useState(false);
  useEffect(() => {
    if (!picture) { setPreview(null); return; }
    const url = URL.createObjectURL(picture);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [picture]);
  const available = async () => {
    const parsed = usernameSchema.safeParse(username);
    if (!parsed.success) { setAvailability(parsed.error.issues[0]?.message ?? "Check your username."); return false; }
    const result = await check({ data: parsed.data });
    setAvailability(result.available ? "Username is available." : "This username is unavailable. Choose another.");
    return result.available;
  };
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy || waiting || complete) return;
    const checkedName = usernameSchema.safeParse(username);
    if (!checkedName.success) { setNote(null); setAvailability(checkedName.error.issues[0]?.message ?? "Check your username."); return; }
    const parsed = passwordlessRegistrationSchema.safeParse({ username, email, gender });
    if (!parsed.success) { setNote(parsed.error.issues[0]?.message ?? "Check your account details."); return; }
    setBusy(true); setNote(null);
    try {
      if (!(await available())) return;
      const form = new FormData();
      form.set("username", parsed.data.username); form.set("email", parsed.data.email); form.set("gender", gender);
      if (picture) form.set("file", picture);
      const result = await create({ data: form });
      setNote(result.message); setWaiting(result.ok);
    } catch { setNote("Your verification email could not be sent. Please retry."); }
    finally { setBusy(false); }
  };
  const verify = async () => {
    if (busy) return;
    if (!/^\d{6,10}$/.test(code.trim())) { setNote("Enter the code from your email, or open its secure sign-in link."); return; }
    setBusy(true);
    try {
      const { data, error } = await supabase.auth.verifyOtp({ email: email.trim(), token: code.trim(), type: "email" });
      if (error || !data.session) setNote("The code is invalid or expired. Open the latest email link or try again.");
      else { setComplete(true); setNote("Email verified. Your account is ready."); }
    } catch { setNote("Verification could not finish. Please retry."); }
    finally { setBusy(false); }
  };
  const field = "h-10 bg-background/55 text-sm";
  const label = "mb-1 block text-xs font-semibold text-muted-foreground";
  const disabled = busy || waiting || complete;
  return <form onSubmit={submit} className="space-y-3" noValidate aria-label="Create your account">
    <div><label htmlFor="auth-register-username" className={label}>Username</label>
      <Input id="auth-register-username" value={username} onChange={(e) => { setUsername(e.target.value); setAvailability(null); setNote(null); }}
        className={field} autoComplete="username" required minLength={2} maxLength={40} pattern="[A-Za-z0-9_]+" disabled={disabled} aria-describedby="username-help" aria-invalid={availability !== null && availability !== "Username is available."}
        onBlur={() => { if (username && !disabled) void available().catch(() => setAvailability("Availability could not be checked. Please retry.")); }} />
      <p id="username-help" className="mt-1 text-xs text-muted-foreground">2–40 letters, numbers or underscores. Usernames are not case-sensitive.</p>
      {availability ? <p role="status" className="text-xs text-muted-foreground">{availability}</p> : null}</div>
    <div><label htmlFor="auth-register-email" className={label}>Email Address</label>
      <Input id="auth-register-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" className={field} required maxLength={254} disabled={disabled} /></div>
    <div><label htmlFor="auth-register-gender" className={label}>Gender (optional)</label>
      <Select value={gender} onValueChange={(v) => { if (v === "male" || v === "female" || v === "other") setGender(v); }} disabled={disabled}>
        <SelectTrigger id="auth-register-gender" className={field}><SelectValue /></SelectTrigger>
        <SelectContent><SelectItem value="other">Prefer not to say / Other</SelectItem><SelectItem value="male">Male</SelectItem><SelectItem value="female">Female</SelectItem></SelectContent>
      </Select></div>
    <div><label htmlFor="auth-register-picture" className={label}>Profile Picture (optional)</label>
      <Input id="auth-register-picture" type="file" accept="image/png,image/jpeg,image/webp" className={field} disabled={disabled}
        onChange={(e) => { const file = e.target.files?.[0]; if (!file) { setPicture(null); return; } const invalid = validateProfileImage(file.type, file.size); if (invalid) { setNote(invalid); e.target.value = ""; setPicture(null); } else { setNote(null); setPicture(file); } }} />
      <div className="mt-2 flex items-center gap-3"><div className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-full border border-border bg-secondary text-lg font-bold text-primary">
        {preview ? <img src={preview} alt="Profile picture preview" className="size-full object-cover" /> : <span aria-label="Default avatar">{username.trim().slice(0, 1).toUpperCase() || "Y"}</span>}</div>
        <p className="text-xs text-muted-foreground">PNG, JPEG or WebP, up to 3 MB. Saved to your profile only after email verification.</p></div></div>
    {note ? <p role="status" className="text-xs leading-5 text-alert">{note}</p> : null}
    <Button type="submit" disabled={disabled} className="accent-button h-10 w-full text-sm">{busy && !waiting ? "Sending verification…" : "Create Account"}</Button>
    {waiting && !complete ? <div className="space-y-2 rounded-md border border-border p-3">
      <label htmlFor="auth-register-code" className={label}>Email verification code (if provided)</label>
      <Input id="auth-register-code" value={code} onChange={(e) => setCode(e.target.value)} inputMode="numeric" autoComplete="one-time-code" maxLength={10} className={field} />
      <Button type="button" variant="outline" disabled={busy} onClick={() => void verify()} className="w-full">Verify email</Button>
      <Button type="button" variant="link" disabled={busy} onClick={async () => { setBusy(true); try { setNote(await sendEmailSignIn(email)); } catch { setNote("The verification email could not be resent. Please retry."); } finally { setBusy(false); } }}>Resend verification email</Button>
      <Button type="button" variant="link" disabled={busy} onClick={() => { setWaiting(false); setNote(null); }}>Back to account details</Button>
    </div> : null}
  </form>;
}
