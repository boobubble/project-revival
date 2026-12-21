import { supabase } from "@/integrations/supabase/client";

/** Shared email account actions; each returns a message to show, or null on success. */
export async function signInWithEmail(email: string, password: string): Promise<string | null> {
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (!error) return null;
  return error.message === "Invalid login credentials"
    ? "Email or password is incorrect."
    : error.message;
}

export async function registerWithEmail(
  email: string,
  password: string,
  displayName: string,
): Promise<string | null> {
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: { display_name: displayName || email.split("@")[0] },
      emailRedirectTo: `${window.location.origin}/chatroom`,
    },
  });
  if (error) return error.message;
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
