import { supabase } from "@/integrations/supabase/client";
import { passwordlessRegistrationSchema, loginSchema, registrationSchema } from "./identity";

/** Shared email account actions; each returns a message to show, or null on success. */
export async function signInWithEmail(email: string, password: string): Promise<string | null> {
  const checked = loginSchema.safeParse({ identifier: email, password });
  if (!checked.success) return checked.error.issues[0]?.message ?? "Check your sign-in details.";
  const { error } = await supabase.auth.signInWithPassword({ email: checked.data.identifier, password });
  if (!error) return null;
  return error.message === "Invalid login credentials"
    ? "Email or password is incorrect."
    : error.message;
}

type UsernameLoginResult = { ok: false; message: string } | { ok: true; access_token: string; refresh_token: string };
export async function signInWithIdentifier(
  identifier: string,
  password: string,
  usernameLogin: (input: { data: { identifier: string; password: string } }) => Promise<UsernameLoginResult>,
): Promise<string | null> {
  const checked = loginSchema.safeParse({ identifier, password });
  if (!checked.success) return checked.error.issues[0]?.message ?? "Check your sign-in details.";
  if (checked.data.identifier.includes("@")) return signInWithEmail(checked.data.identifier, password);
  const result = await usernameLogin({ data: checked.data });
  if (!result.ok) return result.message;
  const { error } = await supabase.auth.setSession({ access_token: result.access_token, refresh_token: result.refresh_token });
  return error ? "Your session could not be started. Please retry." : null;
}

export async function registerWithEmail(
  email: string,
  password: string,
  displayName: string,
  username?: string,
  gender?: "male" | "female" | "other",
): Promise<string | null> {
  const checked = registrationSchema.safeParse({ email, password, displayName,
    ...(username ? { username } : {}), ...(gender ? { gender } : {}),
  });
  if (!checked.success) return checked.error.issues[0]?.message ?? "Check your registration details.";
  const { data, error } = await supabase.auth.signUp({
    email: checked.data.email,
    password: checked.data.password,
    options: {
      data: { display_name: checked.data.displayName,
        ...(checked.data.username ? { username: checked.data.username } : {}),
        ...(checked.data.gender ? { gender: checked.data.gender } : {}),
      },
      emailRedirectTo: window.location.origin,
    },
  });
  if (error) return error.message === "Database error saving new user"
    ? "Your profile could not be created. Check your username and retry."
    : error.message;
  if (data.user?.identities?.length === 0)
    return "An account already exists for this email. Sign in or reset your password.";
  return data.session
    ? null
    : "Check your email to confirm your account. Once confirmed, open Yaarzo from the homepage.";
}

export async function sendPasswordReset(email: string): Promise<string> {
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${window.location.origin}/reset-password`,
  });
  return error ? error.message : "Check your email for a password reset link.";
}

const GUEST_NAME = /^[A-Za-z0-9_ ]{2,19}$/;

/** Four-digit tag that makes a guest's visible name distinct. Call from the browser only. */
export function newGuestTag(): string {
  const value = new Uint32Array(1);
  crypto.getRandomValues(value);
  return String(1000 + ((value[0] ?? 0) % 9000));
}

/** The name a guest appears under, or a validation message. */
export function guestNickname(
  name: string,
  tag: string,
): { ok: true; nickname: string } | { ok: false; error: string } {
  const trimmed = name.trim();
  if (!GUEST_NAME.test(trimmed))
    return {
      ok: false,
      error: "Use 2–19 letters, numbers, spaces or underscores for your guest name.",
    };
  return { ok: true, nickname: `${trimmed}_${tag}` };
}

/** Always terminate this browser's session, even when a refresh token has expired. */
export async function signOutAccount(): Promise<string | null> {
  try {
    const result = await supabase.auth.signOut();
    if (!result.error) return null;
  } catch { /* Network failure must not leave the old local session attached. */ }
  try {
    const result = await supabase.auth.signOut({ scope: "local" });
    return result.error ? "Sign-out could not finish. Check your connection and retry." : null;
  } catch { return "Sign-out could not finish. Check your connection and retry."; }
}

/** Returning passwordless members use their real email; never create an account from login. */
export async function sendEmailSignIn(email: string): Promise<string> {
  const checked = passwordlessRegistrationSchema.shape.email.safeParse(email);
  if (!checked.success) return "Enter your account email address to receive a sign-in link.";
  const { error } = await supabase.auth.signInWithOtp({ email: checked.data, options: { shouldCreateUser: false, emailRedirectTo: window.location.origin } });
  return error ? "The sign-in email could not be sent. Please retry later." : "Check your email for your secure sign-in link.";
}
