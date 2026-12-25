import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtemp, readFile, writeFile, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createBackup, restoreIsolated, verifyBackup } from "./backup.mjs";
const env = process.env;
const run = (args, e = env) => {
  const r = spawnSync("psql", ["-XAt", ...args], { env: e, encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  return r.stdout.trim();
};
test(
  "real isolated PostgreSQL: consistent backup, private artifact, new-database restore, relationships and tamper/failure rejection",
  { skip: !env.YAARZO_BACKUP_TEST },
  async () => {
    const root = await mkdtemp(join(tmpdir(), "yaarzo-backup-"));
    try {
      run([
        "-c",
        "CREATE TABLE profiles(id integer PRIMARY KEY,name text);CREATE TABLE messages(id integer PRIMARY KEY,owner_id integer REFERENCES profiles(id),body text);INSERT INTO profiles VALUES(1,'Fixture');INSERT INTO messages VALUES(1,1,'Retained history');",
      ]);
      const folder = await createBackup(root, env);
      assert.equal((await stat(join(folder, "database.dump"))).mode & 0o077, 0);
      const manifest = await verifyBackup(folder);
      assert.equal(manifest.restored, false);
      assert.ok(manifest.sha256);
      const restored = await restoreIsolated(folder, { ...env, YAARZO_RESTORE_ISOLATED: "true" });
      assert.equal(restored.status, "restore_verified");
      assert.notEqual(restored.database, env.PGDATABASE);
      assert.equal(restored.tableCount, 2);
      assert.equal(
        run(["-c", "SELECT body FROM messages JOIN profiles ON profiles.id=messages.owner_id"], {
          ...env,
          PGDATABASE: restored.database,
        }),
        "Retained history",
      );
      assert.equal(run(["-c", "SELECT count(*) FROM messages"]), "1");
      await assert.rejects(() =>
        restoreIsolated(folder, {
          ...env,
          PGHOST: "production.example",
          YAARZO_RESTORE_ISOLATED: "true",
        }),
      );
      const original = await readFile(join(folder, "database.dump"));
      await writeFile(join(folder, "database.dump"), Buffer.from("tampered"));
      await assert.rejects(() => verifyBackup(folder));
      await writeFile(join(folder, "database.dump"), original);
      await assert.rejects(() =>
        createBackup(root, { ...env, PGDATABASE: "missing_fixture_database" }),
      );
      const history = await readFile(join(root, "history.jsonl"), "utf8");
      assert.match(history, /restore_verified/);
      assert.match(history, /failed/);
      assert.ok(!history.includes("Retained history"));
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  },
);
test("restore rejects unapproved and remote targets before touching PostgreSQL", async () => {
  for (const config of [
    {
      PGHOST: "production.example",
      PGDATABASE: "live",
      PGUSER: "u",
      YAARZO_RESTORE_ISOLATED: "true",
    },
    { PGHOST: "localhost", PGDATABASE: "live", PGUSER: "u" },
  ])
    await assert.rejects(() => restoreIsolated("/nonexistent", config), /isolated/);
});
