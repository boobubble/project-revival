import { spawn } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { mkdir, open, readFile, rename, stat, writeFile } from "node:fs/promises";
import { createReadStream } from "node:fs";
import { resolve, join } from "node:path";
import { pathToFileURL } from "node:url";
function run(command, args, env, output) {
  return new Promise((accept, reject) => {
    const child = spawn(command, args, { env, stdio: ["ignore", output ?? "pipe", "pipe"] });
    let text = "";
    if (!output)
      child.stdout.on("data", (chunk) => {
        if (text.length < 8_000_000) text += chunk;
      });
    // Never propagate PostgreSQL errors: they may contain connection strings or row contents.
    child.stderr.resume();
    child.on("error", () => reject(new Error(`${command} could not start.`)));
    child.on("exit", (code) =>
      code === 0
        ? accept(text)
        : reject(new Error(`${command} failed. Check private host diagnostics.`)),
    );
  });
}
export async function digest(path) {
  const hash = createHash("sha256");
  for await (const chunk of createReadStream(path)) hash.update(chunk);
  return hash.digest("hex");
}
function connection(env) {
  if (!env.PGHOST || !env.PGDATABASE || !env.PGUSER)
    throw new Error("Set private PostgreSQL connection variables on the backup host.");
  if (env.PGDATABASE.includes("\n")) throw new Error("Invalid database name.");
  return { ...process.env, ...env, PGCONNECT_TIMEOUT: "15" };
}
async function audit(directory, event) {
  const file = await open(join(directory, "history.jsonl"), "a", 0o600);
  try {
    await file.write(`${JSON.stringify({ timestamp: new Date().toISOString(), ...event })}\n`);
  } finally {
    await file.close();
  }
}
export async function createBackup(directory, env = process.env) {
  const privateEnv = connection(env),
    root = resolve(directory);
  await mkdir(root, { recursive: true, mode: 0o700 });
  const id = randomUUID(),
    folder = join(root, id);
  await mkdir(folder, { mode: 0o700 });
  const startedAt = new Date().toISOString();
  await audit(root, { id, status: "running", startedAt });
  try {
    const file = await open(join(folder, "database.dump.partial"), "wx", 0o600);
    try {
      // pg_dump uses a single consistent MVCC snapshot. Vault plaintext is deliberately excluded.
      await run(
        "pg_dump",
        ["--format=custom", "--no-owner", "--no-privileges", "--exclude-schema=vault"],
        privateEnv,
        file.fd,
      );
    } finally {
      await file.close();
    }
    const partial = join(folder, "database.dump.partial");
    if ((await stat(partial)).size === 0) throw new Error("The backup artifact is empty.");
    const toc = await run("pg_restore", ["--list", partial], privateEnv);
    if (!toc.includes("TABLE DATA")) throw new Error("The backup contains no table data sections.");
    await rename(partial, join(folder, "database.dump"));
    const manifest = {
      format: "yaarzo-postgres-backup-v1",
      id,
      startedAt,
      completedAt: new Date().toISOString(),
      status: "artifact_verified",
      sha256: await digest(join(folder, "database.dump")),
      bytes: (await stat(join(folder, "database.dump"))).size,
      scope:
        "Database schemas/data/configuration excluding vault; storage metadata only, not object bytes; hosting secrets excluded",
      restored: false,
    };
    await writeFile(join(folder, "manifest.json"), JSON.stringify(manifest, null, 2), {
      mode: 0o600,
      flag: "wx",
    });
    await audit(root, {
      id,
      status: "artifact_verified",
      sha256: manifest.sha256,
      completedAt: manifest.completedAt,
    });
    return folder;
  } catch (error) {
    await audit(root, { id, status: "failed", code: "backup_creation_failed" });
    throw error;
  }
}
export async function verifyBackup(folder) {
  const manifest = JSON.parse(await readFile(join(folder, "manifest.json"), "utf8"));
  if (
    manifest.format !== "yaarzo-postgres-backup-v1" ||
    manifest.status !== "artifact_verified" ||
    manifest.sha256 !== (await digest(join(folder, "database.dump")))
  )
    throw new Error("Backup checksum verification failed.");
  await run("pg_restore", ["--list", join(folder, "database.dump")], process.env);
  return manifest;
}
export async function restoreIsolated(folder, env = process.env) {
  const privateEnv = connection(env);
  if (
    env.YAARZO_RESTORE_ISOLATED !== "true" ||
    !["127.0.0.1", "localhost", "::1"].includes(env.PGHOST)
  )
    throw new Error("Restore is restricted to an explicitly isolated local PostgreSQL host.");
  const manifest = await verifyBackup(folder);
  // Never restore into a caller-selected database: create a new unique one, without DROP or --clean.
  const name = `yaarzo_restore_${randomUUID().replaceAll("-", "")}`;
  await run("createdb", [name], privateEnv);
  const restoreEnv = { ...privateEnv, PGDATABASE: name };
  try {
    await run(
      "pg_restore",
      [
        "--single-transaction",
        "--exit-on-error",
        "--no-owner",
        "--no-privileges",
        "--dbname",
        name,
        join(folder, "database.dump"),
      ],
      restoreEnv,
    );
    const invalid = await run(
      "psql",
      ["-XAt", "-c", "SELECT count(*) FROM pg_constraint WHERE NOT convalidated"],
      restoreEnv,
    );
    if (Number(invalid.trim()) !== 0)
      throw new Error("Restored constraints are not fully validated.");
    const tables = await run(
      "psql",
      [
        "-XAt",
        "-c",
        "SELECT count(*) FROM pg_tables WHERE schemaname NOT IN ('pg_catalog','information_schema')",
      ],
      restoreEnv,
    );
    const result = {
      backupId: manifest.id,
      database: name,
      restoredAt: new Date().toISOString(),
      status: "restore_verified",
      tableCount: Number(tables.trim()),
      invalidConstraints: 0,
      sha256: manifest.sha256,
    };
    await writeFile(join(folder, `restore-${name}.json`), JSON.stringify(result, null, 2), {
      mode: 0o600,
      flag: "wx",
    });
    await audit(resolve(folder, ".."), {
      id: manifest.id,
      status: "restore_verified",
      database: name,
      tableCount: result.tableCount,
    });
    return result;
  } catch (error) {
    await audit(resolve(folder, ".."), {
      id: manifest.id,
      status: "restore_failed",
      database: name,
      code: "restore_verification_failed",
    });
    throw error;
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const [command, directory] = process.argv.slice(2);
    if (!directory) throw new Error("Specify a private backup directory.");
    if (command === "create")
      console.log(
        JSON.stringify({ folder: await createBackup(directory), status: "artifact_verified" }),
      );
    else if (command === "verify") console.log(JSON.stringify(await verifyBackup(directory)));
    else if (command === "restore-isolated")
      console.log(JSON.stringify(await restoreIsolated(directory)));
    else throw new Error("Use create, verify or restore-isolated.");
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
