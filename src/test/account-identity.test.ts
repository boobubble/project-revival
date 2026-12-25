import { describe, expect, it, vi, beforeEach } from "vitest";
const mock = vi.hoisted(() => ({ signin: vi.fn(), signup: vi.fn(), session: vi.fn(), logout: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { auth: { signInWithPassword: mock.signin, signUp: mock.signup, setSession: mock.session, signOut: mock.logout } } }));
import { identifierSchema, registrationSchema, usernameSchema } from "@/lib/auth/identity";
import { registerWithEmail, signInWithIdentifier, signOutAccount } from "@/lib/auth/account-actions";
beforeEach(() => { vi.clearAllMocks(); mock.signin.mockResolvedValue({ error: null }); mock.signup.mockResolvedValue({ data: { session: null }, error: null }); mock.session.mockResolvedValue({ error: null }); });
describe("account identity rules", () => {
  it("normalizes case and whitespace", () => expect(usernameSchema.parse(" Rashmi_123 ")).toBe("rashmi_123"));
  it.each(["a", "x".repeat(41), "bad name", "bad@name", "<script>", "ADMIN", "Moderator", "Yaarzo"])("rejects invalid or reserved username %s", (name) => expect(usernameSchema.safeParse(name).success).toBe(false));
  it.each(["JD", "x".repeat(40), "Bond_8878"])("accepts username boundary %s", (name) => expect(usernameSchema.safeParse(name).success).toBe(true));
  it("requires a real recovery email for username signup", () => expect(registrationSchema.safeParse({ email: "", username: "rashmi", password: "secret12", displayName: "Rashmi" }).success).toBe(false));
  it("accepts only an unambiguous email or username identifier", () => { expect(identifierSchema.safeParse("rashmi_123").success).toBe(true); expect(identifierSchema.safeParse("r@example.com").success).toBe(true); expect(identifierSchema.safeParse("bad@name").success).toBe(false); });
  it("keeps email signup unconfirmed and sends normalized profile data", async () => {
    expect(await registerWithEmail("r@example.com", "secret12", "Rashmi", "RASHMI", "female")).toMatch(/Check your email/);
    expect(mock.signup).toHaveBeenCalledWith({ email: "r@example.com", password: "secret12", options: { data: { display_name: "Rashmi", username: "rashmi", gender: "female" }, emailRedirectTo: window.location.origin } });
    expect(mock.session).not.toHaveBeenCalled();
  });
  it("does not call Auth for invalid signup", async () => { expect(await registerWithEmail("invalid", "short", "Rashmi")).toBeTruthy(); expect(mock.signup).not.toHaveBeenCalled(); });
  it("keeps email login on the existing provider path", async () => { const username = vi.fn(); expect(await signInWithIdentifier("r@example.com", "secret12", username)).toBeNull(); expect(username).not.toHaveBeenCalled(); expect(mock.signin).toHaveBeenCalled(); });
  it("establishes a username session only after successful credentials", async () => {
    const username = vi.fn().mockResolvedValue({ ok: false, message: "Sign-in failed." });
    expect(await signInWithIdentifier("rashmi", "secret12", username)).toBe("Sign-in failed."); expect(mock.session).not.toHaveBeenCalled();
    username.mockResolvedValue({ ok: true, access_token: "test-access", refresh_token: "test-refresh" });
    expect(await signInWithIdentifier("rashmi", "secret12", username)).toBeNull(); expect(mock.session).toHaveBeenCalledWith({ access_token: "test-access", refresh_token: "test-refresh" });
  });
});

describe("logout-to-account-entry recovery", () => {
 it("clears local auth even if the old refresh token cannot be revoked", async () => {
  mock.logout.mockResolvedValueOnce({ error: { message: "Invalid Refresh Token" } }).mockResolvedValueOnce({ error: null });
  expect(await signOutAccount()).toBeNull();
  expect(mock.logout).toHaveBeenLastCalledWith({ scope: "local" });
  expect(await registerWithEmail("new@example.com", "secret12", "New member")).toMatch(/Check your email/);
  expect(await signInWithIdentifier("original@example.com", "secret12", vi.fn())).toBeNull();
 });
 it("reports failure when local sign-out also fails", async () => {
  mock.logout.mockRejectedValue(new Error("offline"));
  expect(await signOutAccount()).toMatch(/could not finish/);
 });
 it("does not report duplicate-email signup as a successful new account", async () => {
  mock.signup.mockResolvedValue({data:{session:null,user:{identities:[]}},error:null});
  expect(await registerWithEmail("existing@example.com","secret12","Existing")).toMatch(/already exists/);
 });
});
