import test from "node:test";
import assert from "node:assert/strict";
import { generateKeyPair, SignJWT } from "jose";
import { createAccountVerifier } from "./authentication.js";
const id = "11111111-1111-4111-8111-111111111111";
const url = "https://fixture.supabase.co";
const { publicKey, privateKey } = await generateKeyPair("ES256");
const auth = { getUser: async () => ({ data: { user: { id } }, error: null }) };
const verify = createAccountVerifier(url, auth, publicKey);
const base = (claims = {}) =>
  new SignJWT({ role: "authenticated", ...claims })
    .setProtectedHeader({ alg: "ES256" })
    .setSubject(id)
    .setIssuer(`${url}/auth/v1`)
    .setAudience("authenticated")
    .setIssuedAt();
const token = (claims) => base(claims).setExpirationTime("5m").sign(privateKey);
test("valid signature, issuer, audience, role and online account are required", async () => {
  assert.equal((await verify(await token())).userId, id);
  await assert.rejects(verify("malformed"));
  await assert.rejects(verify(await token({ role: "anon" })));
  await assert.rejects(verify(await token({ is_anonymous: true })));
  await assert.rejects(
    verify(
      await base().setIssuer("https://wrong/auth/v1").setExpirationTime("5m").sign(privateKey),
    ),
  );
});
test("expired, missing-expiration, wrong audience, tampered and revoked sessions fail closed", async () => {
  await assert.rejects(verify(await base().setExpirationTime(1).sign(privateKey)));
  await assert.rejects(verify(await base().sign(privateKey)));
  await assert.rejects(
    verify(await base().setAudience("other").setExpirationTime("5m").sign(privateKey)),
  );
  const signed = await token();
  const parts = signed.split(".");
  parts[1] = Buffer.from(JSON.stringify({ sub: id, role: "admin" })).toString("base64url");
  await assert.rejects(verify(parts.join(".")));
  const revoked = createAccountVerifier(
    url,
    { getUser: async () => ({ data: null, error: {} }) },
    publicKey,
  );
  await assert.rejects(revoked(signed));
});
test("legacy signing mode still requires online Supabase verification and validated claims", async () => {
  const signed = await token();
  let calls = 0;
  const remote = createAccountVerifier(
    url,
    {
      getUser: async (value) => {
        calls++;
        return value === signed
          ? { data: { user: { id } }, error: null }
          : { data: null, error: {} };
      },
    },
    publicKey,
    "auth-server",
  );
  assert.equal((await remote(signed)).userId, id);
  assert.equal(calls, 1);
  await assert.rejects(remote("forged"));
  assert.throws(() => createAccountVerifier(url, auth, publicKey, "none"));
});
