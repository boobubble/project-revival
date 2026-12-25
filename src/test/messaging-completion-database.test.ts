// @vitest-environment node
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { beforeAll, afterAll, it, expect } from "vitest";
let db: PGlite;
const A = "11111111-1111-4111-8111-111111111111",
  B = "22222222-2222-4222-8222-222222222222",
  G = "33333333-3333-4333-8333-333333333333",
  H = "44444444-4444-4444-8444-444444444444",
  C = "55555555-5555-4555-8555-555555555555";
const hash = "a".repeat(64);
function definition(name: string) {
  const sql = readFileSync("src/lib/system/installation-package/0002_functions.sql", "utf8");
  const start = sql.indexOf(`CREATE OR REPLACE FUNCTION public.${name}(`);
  if (start < 0) throw new Error(`Missing ${name}`);
  const end = sql.indexOf("CREATE OR REPLACE FUNCTION", start + 1);
  return sql.slice(start, end < 0 ? undefined : end);
}
beforeAll(async () => {
  db = new PGlite();
  await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS; CREATE SCHEMA auth; CREATE SCHEMA chat_private; GRANT USAGE ON SCHEMA auth TO anon,authenticated;
 CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$SELECT nullif(current_setting('test.uid',true),'')::uuid$$;
 CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql AS $$SELECT current_setting('test.role',true)$$;
 CREATE FUNCTION current_user_has_role(text) RETURNS boolean LANGUAGE sql AS $$SELECT auth.uid()='${A}'$$;
 CREATE TABLE auth.users(id uuid PRIMARY KEY,email_confirmed_at timestamptz);
 CREATE TABLE profiles(id uuid PRIMARY KEY,display_name text,username text,avatar_url text,created_at timestamptz DEFAULT now());
 INSERT INTO profiles(id,display_name,username) VALUES('${A}','Admin','Admin'),('${B}','Member','Member');
 INSERT INTO auth.users VALUES('${A}',now()),('${B}',now());
 CREATE TABLE chat_guest_sessions(id uuid PRIMARY KEY,token_hash text UNIQUE,nickname text,gender text,ip_hash text,created_at timestamptz DEFAULT now(),expires_at timestamptz,last_seen_at timestamptz DEFAULT now(),revoked_at timestamptz);
 INSERT INTO chat_guest_sessions(id,token_hash,nickname,expires_at) VALUES('${G}','${hash}','Guest',now()+interval '1 hour'),('${H}','${"b".repeat(64)}','Other Guest',now()+interval '1 hour');
 CREATE TABLE chat_messaging_permissions(target_type text,target_id uuid,lobby_allowed boolean DEFAULT true,dm_allowed boolean DEFAULT true,reason text DEFAULT '',updated_by uuid,updated_at timestamptz DEFAULT now(),version integer DEFAULT 0,PRIMARY KEY(target_type,target_id));
 CREATE TABLE chat_messaging_permission_audit(id uuid DEFAULT gen_random_uuid(),target_type text,target_id uuid,permission text,old_allowed boolean,new_allowed boolean,admin_id uuid,reason text,created_at timestamptz DEFAULT now());
 CREATE TABLE chat_conversation_members(conversation_id uuid,user_id uuid,joined_at timestamptz DEFAULT now(),hidden_at timestamptz,PRIMARY KEY(conversation_id,user_id));
 CREATE TABLE chat_guest_conversation_members(conversation_id uuid,guest_session_id uuid,joined_at timestamptz DEFAULT now(),hidden_at timestamptz,last_read_seq bigint DEFAULT 0,PRIMARY KEY(conversation_id,guest_session_id));
 INSERT INTO chat_guest_conversation_members(conversation_id,guest_session_id) VALUES('${C}','${G}'),('${C}','${H}');
 CREATE TABLE chat_user_presence(guest_session_id uuid);
 CREATE TABLE chat_guest_claims(guest_session_id uuid PRIMARY KEY,user_id uuid,conversations_moved integer);
 CREATE TABLE chat_read_pointers(user_id uuid,conversation_id uuid,last_read_seq bigint,read_at timestamptz DEFAULT now());
 CREATE UNIQUE INDEX chat_read_pointer_key ON chat_read_pointers(user_id,conversation_id) WHERE conversation_id IS NOT NULL;
 CREATE FUNCTION dashboard_claim_guest_visibility(uuid,uuid) RETURNS boolean LANGUAGE sql AS $$SELECT false$$;
 CREATE TABLE chat_restrictions(guest_session_id uuid,revoked_at timestamptz,expires_at timestamptz);
 CREATE TABLE chat_messages(id uuid PRIMARY KEY,sender_user_id uuid,sender_guest_id uuid,conversation_id uuid,room_id uuid,body text,kind text DEFAULT 'text',deleted_at timestamptz);
 INSERT INTO chat_messages(id,sender_guest_id,conversation_id,body) VALUES('${C}','${G}','${C}','Retained guest history');`);
  for (const name of [
    "chat_assert_messaging_permission",
    "chat_admin_set_messaging_permissions",
    "chat_admin_messaging_page",
    "chat_admin_messaging_history",
  ])
    await db.exec(definition(name));
  await db.exec(readFileSync("docs/platform-audit/guest-conversion.sql", "utf8"));
  await db.exec(readFileSync("docs/platform-audit/guest-conversion-history.sql", "utf8"));
}, 30000);
afterAll(() => db.close());
async function permissions(type: string, id: string, lobby: boolean, dm: boolean) {
  const version =
    (
      await db.query<{ version: number }>(
        "SELECT version FROM chat_messaging_permissions WHERE target_type=$1 AND target_id=$2",
        [type, id],
      )
    ).rows[0]?.version ?? 0;
  await db.exec(`SELECT set_config('test.uid','${A}',false)`);
  return db.query("SELECT chat_admin_set_messaging_permissions($1::jsonb)", [
    JSON.stringify([
      {
        target_type: type,
        target_id: id,
        version,
        lobby_allowed: lobby,
        dm_allowed: dm,
        reason: "Test independent controls",
      },
    ]),
  ]);
}
it.each([true, false])("member lobby %s remains independent of direct messaging", async (lobby) => {
  for (const dm of [true, false]) {
    await permissions("user", B, lobby, dm);
    const call = (direct: boolean) =>
      db.query("SELECT chat_assert_messaging_permission($1,$2,$3)", ["user", B, direct]);
    if (lobby) await expect(call(false)).resolves.toBeDefined();
    else await expect(call(false)).rejects.toThrow("lobby_messaging_restricted");
    if (dm) await expect(call(true)).resolves.toBeDefined();
    else await expect(call(true)).rejects.toThrow("dm_messaging_restricted");
  }
});
it.each([true, false])("guest lobby %s remains independent of direct messaging", async (lobby) => {
  for (const dm of [true, false]) {
    await permissions("guest", G, lobby, dm);
    const call = (direct: boolean) =>
      db.query("SELECT chat_assert_messaging_permission($1,$2,$3)", ["guest", G, direct]);
    if (lobby) await expect(call(false)).resolves.toBeDefined();
    else await expect(call(false)).rejects.toThrow("lobby_messaging_restricted");
    if (dm) await expect(call(true)).resolves.toBeDefined();
    else await expect(call(true)).rejects.toThrow("dm_messaging_restricted");
  }
});
it("members cannot change their own permissions or read administration", async () => {
  await db.exec(`SELECT set_config('test.uid','${B}',false); SET ROLE authenticated;`);
  try {
    for (const sql of [
      "SELECT chat_admin_messaging_page()",
      "SELECT chat_admin_set_messaging_permissions('[]')",
      "SELECT chat_admin_messaging_history('user',auth.uid())",
    ])
      await expect(db.query(sql)).rejects.toThrow("Administrator access");
  } finally {
    await db.exec("RESET ROLE");
  }
});
it("bulk changes are atomic and reject stale versions and duplicate identities", async () => {
  await permissions("user", B, true, true);
  await db.exec(`SELECT set_config('test.uid','${A}',false)`);
  const row = {
    target_type: "user",
    target_id: B,
    version: -1,
    lobby_allowed: false,
    dm_allowed: false,
    reason: "stale",
  };
  await expect(
    db.query("SELECT chat_admin_set_messaging_permissions($1::jsonb)", [
      JSON.stringify([row, row]),
    ]),
  ).rejects.toThrow("duplicate_target");
  await expect(
    db.query("SELECT chat_admin_set_messaging_permissions($1::jsonb)", [
      JSON.stringify([{ ...row, version: 999 }]),
    ]),
  ).rejects.toThrow("permission_conflict");
  const state = (
    await db.query<{ lobby_allowed: boolean; dm_allowed: boolean }>(
      "SELECT lobby_allowed,dm_allowed FROM chat_messaging_permissions WHERE target_type='user' AND target_id=$1",
      [B],
    )
  ).rows[0];
  expect(state).toEqual({ lobby_allowed: true, dm_allowed: true });
});
it("audit records retain identity, independent old/new values, administrator and time", async () => {
  await permissions("guest", H, false, true);
  const rows = (
    await db.query<{
      target_type: string;
      target_id: string;
      permission: string;
      old_allowed: boolean;
      new_allowed: boolean;
      admin_id: string;
      created_at: Date;
    }>("SELECT * FROM chat_messaging_permission_audit WHERE target_id=$1", [H])
  ).rows;
  expect(rows).toHaveLength(1);
  expect(rows[0]).toMatchObject({
    target_type: "guest",
    target_id: H,
    permission: "lobby",
    old_allowed: true,
    new_allowed: false,
    admin_id: A,
  });
  expect(rows[0]?.created_at).toBeInstanceOf(Date);
});
it("conversion rejects browser calls and unconfirmed accounts", async () => {
  await db.exec("SET ROLE authenticated");
  try {
    await expect(db.query("SELECT chat_convert_guest_account($1,$2)", [hash, B])).rejects.toThrow(
      "permission denied",
    );
  } finally {
    await db.exec("RESET ROLE");
  }
  await db.exec("SELECT set_config('test.role','service_role',false)");
  await db.query("UPDATE auth.users SET email_confirmed_at=NULL WHERE id=$1", [B]);
  await expect(db.query("SELECT chat_convert_guest_account($1,$2)", [hash, B])).rejects.toThrow(
    "confirmed_account_required",
  );
  await db.query("UPDATE auth.users SET email_confirmed_at=now() WHERE id=$1", [B]);
});
it("conversion requires the proven live guest and never transfers another identity", async () => {
  const missing = (
    await db.query<{ result: { linked: boolean } }>(
      "SELECT chat_convert_guest_account($1,$2) AS result",
      ["c".repeat(64), B],
    )
  ).rows[0]?.result;
  expect(missing).toEqual({ linked: false });
  await db.query(
    "UPDATE chat_guest_sessions SET expires_at=now()-interval '1 second' WHERE id=$1",
    [H],
  );
  expect(
    (
      await db.query<{ result: { linked: boolean } }>(
        "SELECT chat_convert_guest_account($1,$2) AS result",
        ["b".repeat(64), B],
      )
    ).rows[0]?.result.linked,
  ).toBe(false);
  await db.query("UPDATE chat_guest_sessions SET expires_at=now()+interval '1 hour' WHERE id=$1", [
    H,
  ]);
});
it("conversion preserves history, memberships and restrictions; old identity is revoked and replay cannot change owners", async () => {
  await permissions("guest", G, false, true);
  await permissions("user", B, true, false);
  await db.query(
    "UPDATE chat_guest_conversation_members SET last_read_seq=7 WHERE guest_session_id=$1",
    [G],
  );
  const result = (
    await db.query<{ result: { linked: boolean; conversations: number } }>(
      "SELECT chat_convert_guest_account($1,$2) AS result",
      [hash, B],
    )
  ).rows[0]?.result;
  expect(result).toEqual({ linked: true, conversations: 1 });
  expect(
    (await db.query("SELECT last_read_seq FROM chat_read_pointers WHERE user_id=$1", [B])).rows[0],
  ).toEqual({ last_read_seq: 7 });
  expect(
    (
      await db.query(
        "SELECT user_id,conversations_moved FROM chat_guest_claims WHERE guest_session_id=$1",
        [G],
      )
    ).rows[0],
  ).toEqual({ user_id: B, conversations_moved: 1 });
  expect(
    (
      await db.query("SELECT body,sender_guest_id,sender_user_id FROM chat_messages WHERE id=$1", [
        C,
      ])
    ).rows[0],
  ).toEqual({ body: "Retained guest history", sender_guest_id: G, sender_user_id: null });
  expect(
    (await db.query("SELECT user_id FROM chat_conversation_members WHERE conversation_id=$1", [C]))
      .rows,
  ).toEqual([{ user_id: B }]);
  expect(
    (
      await db.query(
        "SELECT guest_session_id FROM chat_guest_conversation_members WHERE conversation_id=$1",
        [C],
      )
    ).rows,
  ).toEqual([{ guest_session_id: H }]);
  expect(
    (
      await db.query(
        "SELECT lobby_allowed,dm_allowed FROM chat_messaging_permissions WHERE target_type='user' AND target_id=$1",
        [B],
      )
    ).rows[0],
  ).toEqual({ lobby_allowed: false, dm_allowed: false });
  expect(
    (
      await db.query<{ revoked: boolean }>(
        "SELECT revoked_at IS NOT NULL AS revoked FROM chat_guest_sessions WHERE id=$1",
        [G],
      )
    ).rows[0]?.revoked,
  ).toBe(true);
  expect(
    (
      await db.query<{ result: { linked: boolean; conversations: number } }>(
        "SELECT chat_convert_guest_account($1,$2) AS result",
        [hash, B],
      )
    ).rows[0]?.result,
  ).toEqual({ linked: true, conversations: 0 });
  await expect(db.query("SELECT chat_convert_guest_account($1,$2)", [hash, A])).rejects.toThrow(
    "guest_already_linked",
  );
});
it("private ownership records have RLS and no browser access", async () => {
  expect(
    (
      await db.query<{ rls: boolean; allowed: boolean }>(
        "SELECT relrowsecurity AS rls,has_table_privilege('authenticated',oid,'SELECT') AS allowed FROM pg_class WHERE oid='chat_private.guest_account_links'::regclass",
      )
    ).rows[0],
  ).toEqual({ rls: true, allowed: false });
});

it("the legacy guest-claim operation delegates to the same ownership gate", async () => {
  expect(
    (await db.query<{ n: number }>("SELECT chat_claim_guest_session($1,$2) AS n", [B, G])).rows[0]
      ?.n,
  ).toBe(0);
  await expect(db.query("SELECT chat_claim_guest_session($1,$2)", [A, G])).rejects.toThrow(
    "guest_already_linked",
  );
  expect(
    (await db.query("SELECT body,sender_guest_id FROM chat_messages WHERE id=$1", [C])).rows[0],
  ).toEqual({ body: "Retained guest history", sender_guest_id: G });
});
