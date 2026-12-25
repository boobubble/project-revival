// @vitest-environment node
import { beforeEach, afterEach, expect, it, vi } from "vitest";
const m = vi.hoisted(() => ({ bucket: vi.fn(), otp: vi.fn(), available: vi.fn(), upload: vi.fn(), remove: vi.fn(), download: vi.fn(), getUser: vi.fn(), updateUser: vi.fn(), update: vi.fn(), eq: vi.fn() }));
vi.mock("@supabase/supabase-js", () => ({ createClient: () => ({ auth: { signInWithOtp: m.otp } }) }));
vi.mock("@/lib/auth/identity.server", () => ({ usernameAvailability: m.available }));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: {
  storage: { getBucket: m.bucket, from: () => ({ upload: m.upload, remove: m.remove, download: m.download }) },
  auth: { admin: { getUserById: m.getUser, updateUserById: m.updateUser } },
  from: () => ({ update: m.update }),
} }));
import { avatarProof, beginPasswordlessSignup, finishSignupAvatar } from "@/lib/auth/passwordless.server";
const path = "signup-avatars/11111111-1111-4111-8111-111111111111/picture.png";
const png = new Uint8Array([137,80,78,71,13,10,26,10,0,0,0,0]);
function form(name = "JD", email = "real@example.com") { const f = new FormData(); f.set("username", name); f.set("email", email); return f; }
beforeEach(() => {
  vi.clearAllMocks(); vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "isolated-test-signing-key");
  m.bucket.mockResolvedValue({data:{public:false},error:null}); m.available.mockResolvedValue({available:true}); m.otp.mockResolvedValue({data:{user:null,session:null},error:null});
  m.upload.mockResolvedValue({error:null}); m.remove.mockResolvedValue({error:null}); m.update.mockReturnValue({eq:m.eq}); m.eq.mockResolvedValue({error:null}); m.updateUser.mockResolvedValue({error:null});
});
afterEach(() => vi.unstubAllEnvs());
it("requests real email verification with no password or session fabrication", async () => {
  expect((await beginPasswordlessSignup(form(), "http://localhost:8080")).ok).toBe(true);
  expect(m.otp).toHaveBeenCalledWith({email:"real@example.com",options:{shouldCreateUser:true,emailRedirectTo:"http://localhost:8080",data:{username:"jd",display_name:"jd"}}});
  expect(m.upload).not.toHaveBeenCalled();
});
it.each(["J", "x".repeat(41), "ADMIN"])("rejects %s before contacting Auth", async (name) => {
  expect((await beginPasswordlessSignup(form(name), "http://localhost:8080")).ok).toBe(false); expect(m.otp).not.toHaveBeenCalled();
});
it("rejects duplicate names before email delivery", async () => {
  m.available.mockResolvedValue({available:false}); expect((await beginPasswordlessSignup(form(), "http://localhost:8080")).ok).toBe(false); expect(m.otp).not.toHaveBeenCalled();
});
it("stages an optional image privately and returns no private path or email lookup", async () => {
  const f = form(); f.set("gender","female"); f.set("file",new File([png],"picture.png",{type:"image/png"}));
  const result = await beginPasswordlessSignup(f, "http://localhost:8080");
  expect(result.ok).toBe(true); expect(JSON.stringify(result)).not.toContain("signup-avatars/");
  expect(m.upload.mock.calls[0]?.[0]).toMatch(/^signup-avatars\//);
  expect(m.otp.mock.calls[0]?.[0].options.data).toMatchObject({gender:"female",signup_avatar_proof:expect.any(String)});
});
it("rejects mismatched image content", async () => {
  const f=form(); f.set("file",new File(["not an image"],"picture.png",{type:"image/png"}));
  expect((await beginPasswordlessSignup(f,"http://localhost:8080")).ok).toBe(false); expect(m.otp).not.toHaveBeenCalled();
});
it("does not publish an avatar before email verification", async () => {
  m.getUser.mockResolvedValue({data:{user:{id:"owner",email:"real@example.com",email_confirmed_at:null,user_metadata:{signup_avatar_path:path,signup_avatar_proof:await avatarProof("real@example.com",path)}}},error:null});
  await finishSignupAvatar("owner"); expect(m.download).not.toHaveBeenCalled(); expect(m.update).not.toHaveBeenCalled();
});
it("rejects forged metadata or a proof bound to another email", async () => {
  m.getUser.mockResolvedValue({data:{user:{id:"owner",email:"other@example.com",email_confirmed_at:"now",user_metadata:{signup_avatar_path:path,signup_avatar_proof:await avatarProof("real@example.com",path)}}},error:null});
  await finishSignupAvatar("owner"); expect(m.download).not.toHaveBeenCalled();
});
it("completes only the verified owner's image and removes its private stage", async () => {
  m.getUser.mockResolvedValue({data:{user:{id:"owner",email:"real@example.com",email_confirmed_at:"now",user_metadata:{signup_avatar_path:path,signup_avatar_proof:await avatarProof("real@example.com",path)}}},error:null});
  m.download.mockResolvedValue({data:new Blob([png],{type:"image/png"}),error:null});
  await finishSignupAvatar("owner"); expect(m.upload).toHaveBeenCalledWith("avatars/owner.png",expect.any(Uint8Array),expect.objectContaining({upsert:true}));
  expect(m.eq).toHaveBeenCalledWith("id","owner"); expect(m.remove).toHaveBeenCalledWith([path]);
});

it("fails closed if private signup storage becomes public", async () => {
  m.bucket.mockResolvedValue({data:{public:true},error:null}); const f=form(); f.set("file",new File([png],"picture.png",{type:"image/png"}));
  expect((await beginPasswordlessSignup(f,"http://localhost:8080")).ok).toBe(false); expect(m.upload).not.toHaveBeenCalled(); expect(m.otp).not.toHaveBeenCalled();
});
it("cleans the private picture stage when Auth rejects the email request", async () => {
  m.otp.mockResolvedValue({error:{message:"rate limit"}}); const f=form(); f.set("file",new File([png],"picture.png",{type:"image/png"}));
  expect((await beginPasswordlessSignup(f,"http://localhost:8080")).ok).toBe(false); expect(m.remove).toHaveBeenCalledWith([expect.stringMatching(/^signup-avatars\//)]);
});
