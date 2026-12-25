// @vitest-environment node
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { beforeAll, afterAll, it, expect } from "vitest";
let db: PGlite;
const A = "11111111-1111-4111-8111-111111111111",
  B = "22222222-2222-4222-8222-222222222222",
  C = "33333333-3333-4333-8333-333333333333";
beforeAll(async () => {
  db = new PGlite();
  await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS; CREATE SCHEMA auth;
 GRANT USAGE ON SCHEMA auth TO authenticated,anon;
 CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$SELECT nullif(current_setting('test.uid',true),'')::uuid$$;
 CREATE TYPE app_role AS ENUM('admin','moderator','user');
 CREATE TABLE profiles(id uuid PRIMARY KEY,created_at timestamptz DEFAULT now());
 CREATE TABLE user_roles(id uuid DEFAULT gen_random_uuid(),user_id uuid REFERENCES profiles(id),role app_role,UNIQUE(user_id,role));
 CREATE FUNCTION current_user_has_role(_role app_role) RETURNS boolean LANGUAGE sql SECURITY DEFINER SET search_path='' AS $$SELECT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=auth.uid() AND role=_role)$$;
 CREATE TABLE social_audit(id uuid DEFAULT gen_random_uuid(),actor_id uuid,action text,target_id uuid,details jsonb,created_at timestamptz DEFAULT now());
 CREATE TABLE chat_user_presence(user_id uuid,guest_session_id uuid,status text,last_seen_at timestamptz);
 CREATE TABLE chat_device_presence(user_id uuid,expires_at timestamptz);
 CREATE TABLE chat_device_settings(enabled boolean); INSERT INTO chat_device_settings VALUES(false);
 CREATE TABLE chat_guest_sessions(id uuid,revoked_at timestamptz,expires_at timestamptz);
 CREATE TABLE chat_rooms(archived_at timestamptz);
 CREATE TABLE chat_messages(room_id uuid,conversation_id uuid,deleted_at timestamptz,created_at timestamptz DEFAULT now());
 CREATE TABLE chat_reports(status text);
 CREATE TABLE chat_moderation_actions(id uuid DEFAULT gen_random_uuid(),action text,reason text,actor_user_id uuid,created_at timestamptz DEFAULT now());
 CREATE TABLE social_entries(kind text); CREATE TABLE yaarzo_game_rooms(id uuid); CREATE TABLE social_ledger(id uuid);
 CREATE TABLE system_configuration_audit(id uuid DEFAULT gen_random_uuid(),action text,integration_identifier text,changed_names text[],success boolean,administrator_id uuid,created_at timestamptz DEFAULT now());
 CREATE TABLE chat_settings_audit(id uuid DEFAULT gen_random_uuid(),setting text,old_value jsonb,new_value jsonb,changed_by uuid,changed_at timestamptz DEFAULT now());
 CREATE TABLE chat_messaging_permission_audit(id uuid DEFAULT gen_random_uuid(),permission text,old_allowed boolean,new_allowed boolean,reason text,admin_id uuid,created_at timestamptz DEFAULT now());
 CREATE TABLE yaarzo_room_audit(id uuid DEFAULT gen_random_uuid(),action text,room_id uuid,target_user_id uuid,actor_id uuid,created_at timestamptz DEFAULT now());
 INSERT INTO profiles(id) VALUES('${A}'),('${B}'),('${C}'); INSERT INTO user_roles(user_id,role) VALUES('${A}','admin'),('${B}','user'),('${C}','moderator');`);
  await db.exec(readFileSync("docs/platform-audit/admin-completion.sql", "utf8"));
  await db.exec(
    readFileSync(
      "supabase/migrations/20261225113547_b202621d-4c50-4903-89de-3ebd2e9dde7c.sql",
      "utf8",
    ),
  );
  await db.exec(
    `CREATE FUNCTION public.yaarzo_private_username_email(text) RETURNS text LANGUAGE sql AS $$SELECT NULL::text$$; REVOKE ALL ON FUNCTION public.yaarzo_private_username_email(text) FROM PUBLIC,anon,authenticated;`,
  );
  await db.exec(
    readFileSync(
      "supabase/migrations/20261225114350_e6b95c2c-3f90-4be1-95ec-a420c4f538d3.sql",
      "utf8",
    ),
  );
}, 30000);
afterAll(() => db.close());
async function actor(id: string, fn: () => Promise<void>) {
  await db.exec(`SELECT set_config('test.uid','${id}',false); SET ROLE authenticated;`);
  try {
    await fn();
  } finally {
    await db.exec("RESET ROLE");
  }
}
const draft = () => ({
  section: "bots",
  name: "Greeting configuration",
  value: "Saved content, not an active bot",
  enabled: false,
  expectedVersion: 0,
  requestId: crypto.randomUUID(),
});
it("ordinary members and moderators cannot inspect or save catalogs, roles, metrics or audit logs", async () => {
  for (const id of [B, C])
    await actor(id, async () => {
      for (const query of [
        "SELECT yaarzo_admin_catalog('bots')",
        "SELECT yaarzo_admin_overview()",
        "SELECT yaarzo_admin_activity()",
      ])
        await expect(db.query(query)).rejects.toThrow("forbidden");
      await expect(db.query("SELECT yaarzo_save_admin_catalog($1)", [draft()])).rejects.toThrow(
        "forbidden",
      );
      await expect(
        db.query("SELECT yaarzo_set_global_role($1)", [
          {
            action: "role",
            userId: id,
            role: "admin",
            operation: "grant",
            requestId: crypto.randomUUID(),
          },
        ]),
      ).rejects.toThrow("forbidden");
    });
});
it("catalog saves are durable, versioned and audited with exact-payload retry protection", async () =>
  actor(A, async () => {
    const payload = draft();
    const result = (
      await db.query<{ r: { id: string; version: number } }>(
        "SELECT yaarzo_save_admin_catalog($1) r",
        [payload],
      )
    ).rows[0]?.r;
    expect(result?.version).toBe(1);
    expect(
      (
        await db.query<{ r: { id: string; version: number } }>(
          "SELECT yaarzo_save_admin_catalog($1) r",
          [payload],
        )
      ).rows[0]?.["r"],
    ).toEqual(result);
    await expect(
      db.query("SELECT yaarzo_save_admin_catalog($1)", [{ ...payload, value: "changed retry" }]),
    ).rejects.toThrow("idempotency_key_reused");
    const edit = {
      ...payload,
      id: result?.id,
      expectedVersion: 1,
      requestId: crypto.randomUUID(),
      value: "Updated configuration",
    };
    expect(
      (await db.query<{ r: { version: number } }>("SELECT yaarzo_save_admin_catalog($1) r", [edit]))
        .rows[0]?.r.version,
    ).toBe(2);
    await expect(
      db.query("SELECT yaarzo_save_admin_catalog($1)", [
        { ...edit, requestId: crypto.randomUUID() },
      ]),
    ).rejects.toThrow("version_conflict");
    await expect(
      db.query("SELECT yaarzo_save_admin_catalog($1)", [
        { ...edit, section: "stickers", expectedVersion: 2, requestId: crypto.randomUUID() },
      ]),
    ).rejects.toThrow("record_missing");
  }));
it.each(["secret", "SERVICE_ROLE_KEY", "Access token"])(
  "catalog refuses credential-labelled records %s",
  async (name) =>
    actor(A, async () => {
      await expect(
        db.query("SELECT yaarzo_save_admin_catalog($1)", [{ ...draft(), name }]),
      ).rejects.toThrow("invalid_payload");
    }),
);
it("catalog pagination looks ahead and searches the full result set", async () => {
  for (let i = 0; i < 30; i++)
    await db.query(
      "INSERT INTO yaarzo_admin_catalog_records(section,name,value) VALUES($1,$2,$3)",
      ["stickers", `Item ${i}`, ""],
    );
  await actor(A, async () => {
    expect(
      (
        await db.query<{ r: { rows: unknown[]; hasMore: boolean } }>(
          "SELECT yaarzo_admin_catalog('stickers') r",
        )
      ).rows[0]?.r.hasMore,
    ).toBe(false);
  });
  await db.query(
    "INSERT INTO yaarzo_admin_catalog_records(section,name,value) VALUES('stickers','Find beyond page','needle')",
  );
  await actor(A, async () => {
    const first = (
      await db.query<{ r: { rows: unknown[]; hasMore: boolean } }>(
        "SELECT yaarzo_admin_catalog('stickers') r",
      )
    ).rows[0]?.r;
    expect(first?.rows).toHaveLength(30);
    expect(first?.hasMore).toBe(true);
    const filtered = (
      await db.query<{ r: { rows: unknown[]; hasMore: boolean } }>(
        "SELECT yaarzo_admin_catalog('stickers','needle') r",
      )
    ).rows[0]?.r;
    expect(filtered?.rows).toHaveLength(1);
    expect(filtered?.hasMore).toBe(false);
  });
});
it("browser callers have no direct catalog write access and nonadmins read no catalog rows", async () =>
  actor(B, async () => {
    expect((await db.query("SELECT * FROM yaarzo_admin_catalog_records")).rows).toHaveLength(0);
    await expect(
      db.query("INSERT INTO yaarzo_admin_catalog_records(section,name) VALUES('bots','Bypass')"),
    ).rejects.toThrow(/permission denied/);
    await expect(db.query("UPDATE yaarzo_admin_catalog_records SET enabled=true")).rejects.toThrow(
      /permission denied/,
    );
  }));
it("only admins change existing roles, retries are audited once and the last admin cannot be removed", async () =>
  actor(A, async () => {
    const last = {
      action: "role",
      userId: A,
      role: "admin",
      operation: "revoke",
      requestId: crypto.randomUUID(),
    };
    await expect(db.query("SELECT yaarzo_set_global_role($1)", [last])).rejects.toThrow(
      "last_admin_required",
    );
    const grant = {
      action: "role",
      userId: B,
      role: "admin",
      operation: "grant",
      requestId: crypto.randomUUID(),
    };
    await db.query("SELECT yaarzo_set_global_role($1)", [grant]);
    await db.query("SELECT yaarzo_set_global_role($1)", [grant]);
    await expect(
      db.query("SELECT yaarzo_set_global_role($1)", [{ ...grant, operation: "revoke" }]),
    ).rejects.toThrow("idempotency_key_reused");
    expect(
      (
        await db.query<{ r: { rows: { name: string }[] } }>("SELECT yaarzo_admin_activity() r")
      ).rows[0]?.r.rows.filter((r) => r.name === "global_role_change"),
    ).toHaveLength(1);
    await db.query("SELECT yaarzo_set_global_role($1)", [
      { ...grant, operation: "revoke", requestId: crypto.randomUUID() },
    ]);
  }));
it("dashboard ignores offline and expired presence, deduplicates devices and honors the device switch", async () => {
  await db.exec(`INSERT INTO chat_user_presence VALUES('${A}',NULL,'online',now()),('${B}',NULL,'offline',now()),('${C}',NULL,'online',now()-interval '2 minutes');
 INSERT INTO chat_device_presence VALUES('${B}',now()+interval '1 minute'),('${B}',now()+interval '1 minute');`);
  await actor(A, async () => {
    const stats = (
      await db.query<{ r: Record<string, number> }>("SELECT yaarzo_admin_overview() r")
    ).rows[0]?.r;
    expect(stats?.["users"]).toBe(3);
    expect(stats?.["online_registered_users"]).toBe(1);
    expect(stats?.["offline_registered_users"]).toBe(2);
  });
  await db.exec("UPDATE chat_device_settings SET enabled=true");
  await actor(A, async () => {
    const stats = (
      await db.query<{ r: Record<string, number> }>("SELECT yaarzo_admin_overview() r")
    ).rows[0]?.r;
    expect(stats?.["online_registered_users"]).toBe(2);
    expect(stats?.["offline_registered_users"]).toBe(1);
  });
});
it("unified audit history includes settings and social actions and searches before pagination", async () => {
  await db.query(
    "INSERT INTO chat_settings_audit(setting,old_value,new_value,changed_by) VALUES('guest_hours','1','2',$1)",
    [A],
  );
  await actor(A, async () => {
    const result = (
      await db.query<{ r: { rows: { name: string }[] } }>(
        "SELECT yaarzo_admin_activity('guest_hours') r",
      )
    ).rows[0]?.r;
    expect(result?.rows).toHaveLength(1);
    expect(result?.rows[0]?.name).toBe("guest_hours");
  });
});

it("security counts are administrator-only and expose no identity emails or credentials", async () => {
  await actor(C, async () => {
    await expect(db.query("SELECT yaarzo_admin_security()")).rejects.toThrow("forbidden");
  });
  await actor(A, async () => {
    const stats = (
      await db.query<{ r: Record<string, number> }>("SELECT yaarzo_admin_security() r")
    ).rows[0]?.r;
    expect(stats?.["catalog_browser_write_access"]).toBe(0);
    expect(stats?.["username_email_browser_access"]).toBe(0);
  });
});
