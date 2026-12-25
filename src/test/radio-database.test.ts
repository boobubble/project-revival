// @vitest-environment node
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { beforeAll, afterAll, expect, it } from "vitest";
let db: PGlite;
const A = "11111111-1111-4111-8111-111111111111",
  B = "22222222-2222-4222-8222-222222222222";
beforeAll(async () => {
  db = new PGlite();
  await db.exec(`CREATE ROLE anon;CREATE ROLE authenticated;CREATE ROLE service_role BYPASSRLS;CREATE SCHEMA auth;CREATE SCHEMA yaarzo_admin_private;GRANT USAGE ON SCHEMA auth,yaarzo_admin_private TO authenticated;
 CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$SELECT nullif(current_setting('test.uid',true),'')::uuid$$;
 CREATE FUNCTION current_user_has_role(text) RETURNS boolean LANGUAGE sql AS $$SELECT auth.uid()='${A}'::uuid$$;
 CREATE TABLE social_audit(actor_id uuid,action text,target_id uuid,details jsonb,created_at timestamptz DEFAULT now());`);
  await db.exec(readFileSync("docs/platform-audit/radio.sql", "utf8"));
}, 30000);
afterAll(() => db.close());
async function actor(id: string, fn: () => Promise<void>) {
  await db.query("SELECT set_config('test.uid',$1,false)", [id]);
  await db.exec("SET ROLE authenticated");
  try {
    await fn();
  } finally {
    await db.exec("RESET ROLE");
  }
}
const draft = {
  name: "Isolated fixture station",
  streamUrl: "https://fixture.example/audio.mp3",
  enabled: false,
  expectedVersion: 0,
};
it("nonadmins, direct browser writes and anonymous reads are denied", async () => {
  await actor(B, async () => {
    await expect(
      db.query("SELECT yaarzo_radio_save($1::jsonb)", [JSON.stringify(draft)]),
    ).rejects.toThrow("forbidden");
    await expect(
      db.exec(
        "INSERT INTO yaarzo_radio_stations(name,stream_url) VALUES('Bad','https://example.test/a')",
      ),
    ).rejects.toThrow();
  });
  await db.exec("SET ROLE anon");
  try {
    await expect(db.exec("SELECT * FROM yaarzo_radio_stations")).rejects.toThrow();
  } finally {
    await db.exec("RESET ROLE");
  }
});
it("disabled station visibility, exact-version conflict and transactional audit", async () => {
  let id = "";
  await actor(A, async () => {
    const result = await db.query<{ yaarzo_radio_save: { id: string } }>(
      "SELECT yaarzo_radio_save($1::jsonb)",
      [JSON.stringify(draft)],
    );
    id = result.rows[0]!.yaarzo_radio_save.id;
  });
  await actor(B, async () => {
    expect(
      (await db.query<{ yaarzo_radio_list: unknown[] }>("SELECT yaarzo_radio_list()")).rows[0]
        ?.yaarzo_radio_list,
    ).toEqual([]);
  });
  await actor(A, async () => {
    await db.query("SELECT yaarzo_radio_save($1::jsonb)", [
      JSON.stringify({ ...draft, id, enabled: true, expectedVersion: 1 }),
    ]);
    await expect(
      db.query("SELECT yaarzo_radio_save($1::jsonb)", [
        JSON.stringify({ ...draft, id, expectedVersion: 1 }),
      ]),
    ).rejects.toThrow("version_conflict");
  });
  await actor(B, async () => {
    expect(
      (await db.query<{ yaarzo_radio_list: unknown[] }>("SELECT yaarzo_radio_list()")).rows[0]
        ?.yaarzo_radio_list,
    ).toHaveLength(1);
  });
  expect(
    (await db.query<{ n: number }>("SELECT count(*)::int n FROM social_audit")).rows[0]?.n,
  ).toBe(2);
});
it("invalid or secret-bearing station URLs cannot be saved", async () => {
  await actor(A, async () => {
    for (const streamUrl of [
      "http://example.com/a",
      "https://user:pass@example.com/a",
      "https://example.com/a?token=private",
      "https://127.0.0.1/a",
    ])
      await expect(
        db.query("SELECT yaarzo_radio_save($1::jsonb)", [JSON.stringify({ ...draft, streamUrl })]),
      ).rejects.toThrow("invalid_station");
  });
});
