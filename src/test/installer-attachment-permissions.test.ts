// @vitest-environment node
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { it, expect } from "vitest";
it("independent installation does not restore direct browser attachment read or upload access", async () => {
  const db = new PGlite();
  try {
    await db.exec(`CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS; CREATE SCHEMA storage; CREATE SCHEMA auth;
  CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$SELECT '11111111-1111-4111-8111-111111111111'::uuid$$;
  GRANT USAGE ON SCHEMA storage,auth TO authenticated;
  CREATE TABLE storage.objects(id uuid,name text,bucket_id text); GRANT SELECT,INSERT ON storage.objects TO authenticated;
  ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
  INSERT INTO storage.objects VALUES(gen_random_uuid(),'u/11111111-1111-4111-8111-111111111111/22222222-2222-4222-8222-222222222222.png','chat-attachments');`);
    const sql = readFileSync(
      "src/lib/system/installation-package/0003_constraints_security.sql",
      "utf8",
    );
    for (const policy of sql.match(/CREATE POLICY[^;]+ON "storage"\."objects"[^;]+;/g) ?? [])
      await db.exec(policy);
    await db.exec("SET ROLE authenticated");
    expect(
      (await db.query("SELECT name FROM storage.objects WHERE bucket_id='chat-attachments'")).rows,
    ).toHaveLength(0);
    await expect(
      db.query(
        "INSERT INTO storage.objects VALUES(gen_random_uuid(),'u/11111111-1111-4111-8111-111111111111/33333333-3333-4333-8333-333333333333.png','chat-attachments')",
      ),
    ).rejects.toThrow(/row-level security/);
  } finally {
    await db.close();
  }
});
