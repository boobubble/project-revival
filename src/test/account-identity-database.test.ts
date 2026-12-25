// @vitest-environment node
import { PGlite } from "@electric-sql/pglite";
import { readdirSync, readFileSync } from "node:fs";
import { beforeAll, afterAll, expect, it } from "vitest";
let db: PGlite;
const A = "11111111-1111-4111-8111-111111111111",
  B = "22222222-2222-4222-8222-222222222222";
beforeAll(async () => {
  db = new PGlite();
  await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS; CREATE SCHEMA auth;
  GRANT USAGE ON SCHEMA auth TO authenticated,anon;
  CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$SELECT nullif(current_setting('test.uid',true),'')::uuid$$;
  CREATE TABLE auth.users(id uuid PRIMARY KEY,email text,email_confirmed_at timestamptz,raw_user_meta_data jsonb);
  CREATE TABLE profiles(id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,display_name text NOT NULL,username text CHECK(username ~ '^[A-Za-z0-9_]{3,20}$'),gender text,avatar_url text);
  CREATE TABLE chat_user_presence(user_id uuid,display_name text,avatar_url text,gender text);
  CREATE UNIQUE INDEX profiles_username_lower_idx ON profiles(lower(username)) WHERE username IS NOT NULL;
  CREATE TABLE social_entries(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),kind text,title text,body text,author_id uuid REFERENCES profiles(id),author_name text,category text);
  CREATE TABLE social_notifications(id uuid PRIMARY KEY,user_id uuid);
  CREATE TABLE social_preferences(user_id uuid PRIMARY KEY,settings jsonb DEFAULT '{}',updated_at timestamptz DEFAULT now());
  GRANT ALL ON social_preferences TO service_role; ALTER TABLE social_preferences ENABLE ROW LEVEL SECURITY;
  CREATE FUNCTION handle_new_user() RETURNS trigger LANGUAGE plpgsql AS $$BEGIN RETURN NEW; END$$;
  CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION handle_new_user();
  CREATE PUBLICATION supabase_realtime;`);
  for (const name of readdirSync("supabase/migrations").sort()) {
    const sql = readFileSync(`supabase/migrations/${name}`, "utf8");
    if (
      sql.includes("-- yaarzo-account-messaging-integration") ||
      sql.includes("CREATE SCHEMA yaarzo_identity_private") ||
      sql.includes("CREATE FUNCTION yaarzo_identity_private.yaarzo_set_notification_preference") ||
      sql.includes("-- yaarzo-unified-signup") ||
      sql.includes("-- yaarzo-username-login-length-alignment")
    )
      await db.exec(sql);
  }
}, 120000);
afterAll(() => db.close());
it("stores signup username and gender but creates no welcome until confirmation", async () => {
  await db.query("INSERT INTO auth.users VALUES($1,'rashmi@example.com',NULL,$2)", [
    A,
    { display_name: "Rashmi", username: "RASHMI_123", gender: "female" },
  ]);
  expect((await db.query("SELECT username,gender FROM profiles WHERE id=$1", [A])).rows[0]).toEqual(
    { username: "rashmi_123", gender: "female" },
  );
  expect((await db.query("SELECT * FROM social_entries")).rows).toHaveLength(0);
});
it("creates exactly one welcome post for repeated confirmation writes", async () => {
  await db.query("UPDATE auth.users SET email_confirmed_at=now() WHERE id=$1", [A]);
  await db.query("UPDATE auth.users SET email_confirmed_at=now() WHERE id=$1", [A]);
  const posts = (
    await db.query<{ body: string; system_event: string }>(
      "SELECT body,system_event FROM social_entries WHERE author_id=$1",
      [A],
    )
  ).rows;
  expect(posts).toHaveLength(1);
  expect(posts[0]?.body).toContain("Welcome Rashmi!");
  expect(posts[0]?.system_event).toBe("signup_welcome");
});
it("rejects duplicate usernames in a different case atomically", async () => {
  await expect(
    db.query("INSERT INTO auth.users VALUES($1,'other@example.com',NULL,$2)", [
      B,
      { display_name: "Other", username: "rashmi_123" },
    ]),
  ).rejects.toThrow(/unique/i);
  expect((await db.query("SELECT * FROM auth.users WHERE id=$1", [B])).rows).toHaveLength(0);
});
it("rejects reserved names even when bypassing the form", async () => {
  await expect(
    db.query("INSERT INTO auth.users VALUES($1,'other@example.com',NULL,$2)", [
      B,
      { display_name: "Other", username: "ADMIN" },
    ]),
  ).rejects.toThrow("invalid_or_reserved_username");
});
it("creates welcome for a provider-confirmed signup in the same transaction", async () => {
  await db.query("INSERT INTO auth.users VALUES($1,'other@example.com',now(),$2)", [
    B,
    { display_name: "Other", username: "other_member" },
  ]);
  expect(
    (await db.query("SELECT * FROM social_entries WHERE author_id=$1", [B])).rows,
  ).toHaveLength(1);
});
it("keeps email lookup unavailable to anonymous and signed-in browser callers", async () => {
  for (const role of ["anon", "authenticated"]) {
    await db.exec(`SET ROLE ${role}`);
    await expect(db.query("SELECT yaarzo_private_username_email('rashmi_123')")).rejects.toThrow(
      /permission denied/i,
    );
    await db.exec("RESET ROLE");
  }
});
it("private availability honors normalized uniqueness and reserved names", async () => {
  expect(
    (await db.query("SELECT yaarzo_private_username_available('RASHMI_123') available")).rows[0],
  ).toEqual({ available: false });
  expect(
    (await db.query("SELECT yaarzo_private_username_available('unused_member') available")).rows[0],
  ).toEqual({ available: true });
  expect(
    (await db.query("SELECT yaarzo_private_username_available('ADMIN') available")).rows[0],
  ).toEqual({ available: false });
});
it("updates only caller preferences and preserves themes and categories", async () => {
  await db.query("INSERT INTO social_preferences(user_id,settings) VALUES($1,$2)", [
    A,
    { feed: false, theme_public: "dark" },
  ]);
  await db.exec(`SELECT set_config('test.uid','${A}',false); SET ROLE authenticated;`);
  await db.query("SELECT yaarzo_save_notification_preferences(true,false)");
  await db.exec("RESET ROLE");
  expect(
    (
      await db.query<{ settings: object }>(
        "SELECT settings FROM social_preferences WHERE user_id=$1",
        [A],
      )
    ).rows[0]?.settings,
  ).toEqual({
    feed: false,
    theme_public: "dark",
    sound_notifications: true,
    desktop_notifications: false,
  });
  expect(
    (await db.query("SELECT * FROM social_preferences WHERE user_id=$1", [B])).rows,
  ).toHaveLength(0);
});
it("refuses anonymous preference changes", async () => {
  await db.exec("SELECT set_config('test.uid','',false); SET ROLE anon;");
  await expect(db.query("SELECT yaarzo_save_notification_preferences(true,true)")).rejects.toThrow(
    /permission denied/i,
  );
  await db.exec("RESET ROLE");
});

it("patches one notification switch without overwriting another switch or theme", async () => {
  await db.exec(`SELECT set_config('test.uid','${A}',false); SET ROLE authenticated;`);
  await db.query("SELECT yaarzo_set_notification_preference('desktop_notifications',true)");
  await db.query("SELECT yaarzo_set_notification_preference('sound_notifications',false)");
  await expect(
    db.query("SELECT yaarzo_set_notification_preference('theme_public',true)"),
  ).rejects.toThrow("invalid_preferences");
  await db.exec("RESET ROLE");
  expect(
    (
      await db.query<{ settings: object }>(
        "SELECT settings FROM social_preferences WHERE user_id=$1",
        [A],
      )
    ).rows[0]?.settings,
  ).toEqual({
    feed: false,
    theme_public: "dark",
    sound_notifications: false,
    desktop_notifications: true,
  });
});

it.each(["JD", "x".repeat(40)])("accepts new username limit %s in the database", async (name) => {
  expect(
    (await db.query<{ valid: boolean }>("SELECT yaarzo_username_valid($1) valid", [name])).rows[0]
      ?.valid,
  ).toBe(true);
});
it.each(["J", "x".repeat(41), "bad name"])(
  "rejects invalid username %s in the database",
  async (name) => {
    await expect(
      db.query("UPDATE profiles SET username=$1 WHERE id=$2", [name, B]),
    ).rejects.toThrow();
  },
);
it("renames the stable profile and presence without touching history or relationships", async () => {
  await db.query("INSERT INTO chat_user_presence VALUES($1,'Other',NULL,NULL)", [B]);
  const before = (
    await db.query("SELECT id,body,author_id FROM social_entries WHERE author_id=$1", [B])
  ).rows;
  await db.query("UPDATE profiles SET username='  Bond_8878  ' WHERE id=$1", [B]);
  expect(
    (await db.query("SELECT id,username,display_name FROM profiles WHERE id=$1", [B])).rows[0],
  ).toEqual({ id: B, username: "bond_8878", display_name: "bond_8878" });
  expect(
    (await db.query("SELECT display_name FROM chat_user_presence WHERE user_id=$1", [B])).rows[0],
  ).toEqual({ display_name: "bond_8878" });
  expect(
    (await db.query("SELECT id,body,author_id FROM social_entries WHERE author_id=$1", [B])).rows,
  ).toEqual(before);
  await expect(
    db.query("UPDATE profiles SET username='RASHMI_123' WHERE id=$1", [B]),
  ).rejects.toThrow(/unique/i);
});
it("enforces owner-only profile changes under the existing policy", async () => {
  await db.exec(`GRANT SELECT,UPDATE ON profiles TO authenticated; ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
    CREATE POLICY own_read ON profiles FOR SELECT TO authenticated USING(id=auth.uid());
    CREATE POLICY own_write ON profiles FOR UPDATE TO authenticated USING(id=auth.uid()) WITH CHECK(id=auth.uid());
    SELECT set_config('test.uid','${A}',false); SET ROLE authenticated;`);
  const denied = await db.query("UPDATE profiles SET username='stolen' WHERE id=$1 RETURNING id", [
    B,
  ]);
  expect(denied.rows).toHaveLength(0);
  await db.query("UPDATE profiles SET username='jd' WHERE id=$1", [A]);
  await db.exec("RESET ROLE");
  expect((await db.query("SELECT username FROM profiles WHERE id=$1", [A])).rows[0]).toEqual({
    username: "jd",
  });
});

it.each(["AB", "n".repeat(21), "n".repeat(40)])(
  "private login resolves the shared username boundary %s",
  async (username) => {
    const id = crypto.randomUUID(),
      email = `${id}@example.test`;
    await db.query("INSERT INTO auth.users VALUES($1,$2,now(),$3)", [id, email, { username }]);
    await db.exec("SET ROLE service_role");
    try {
      expect(
        (
          await db.query("SELECT yaarzo_private_username_email($1) email", [
            `  ${username.toUpperCase()}  `,
          ])
        ).rows[0],
      ).toEqual({ email });
    } finally {
      await db.exec("RESET ROLE");
    }
  },
);
it.each(["a", "n".repeat(41), "bad name"])(
  "private login rejects malformed identifier %s",
  async (username) => {
    expect(
      (await db.query("SELECT yaarzo_private_username_email($1) email", [username])).rows[0],
    ).toEqual({ email: null });
  },
);
