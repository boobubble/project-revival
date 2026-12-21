// Runs only in the test runner; never bundled into the managed web application.
import { describe, it, expect } from "vitest";
import { mkdtemp, mkdir, readFile, stat, rm, symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { provisionKey } from "../../scripts/provision-installation-key.mjs";
describe("protected persistent-host key provisioning", () => {
  it("generates 32 bytes as 64 hex characters, private files, survives a process restart and preserves existing key", async () => {
    const base = await mkdtemp(join(tmpdir(), "yaarzo-key-test-"));
    try {
      const web = join(base, "public"),
        config = join(base, "private");
      await mkdir(web);
      const path = await provisionKey(config, web);
      const first = await readFile(path, "utf8");
      expect(first).toMatch(/^[a-f0-9]{64}$/);
      expect((await stat(path)).mode & 0o777).toBe(0o600);
      expect((await stat(config)).mode & 0o777).toBe(0o700);
      const output = execFileSync(
        process.execPath,
        ["scripts/provision-installation-key.mjs", config, web],
        { cwd: process.cwd(), encoding: "utf8" },
      );
      expect(output).not.toContain(first);
      expect(await readFile(path, "utf8")).toBe(first);
      expect(await provisionKey(config, web)).toBe(path);
      expect(await readFile(path, "utf8")).toBe(first);
    } finally {
      await rm(base, { recursive: true, force: true });
    }
  });
  it("rejects public-root storage", async () => {
    const base = await mkdtemp(join(tmpdir(), "yaarzo-key-test-"));
    try {
      await expect(provisionKey(join(base, "keys"), base)).rejects.toThrow("outside");
    } finally {
      await rm(base, { recursive: true, force: true });
    }
  });
  it("rejects symlinked directories", async () => {
    const base = await mkdtemp(join(tmpdir(), "yaarzo-key-test-"));
    try {
      await mkdir(join(base, "web"));
      await mkdir(join(base, "private"), { mode: 0o700 });
      await symlink(join(base, "private"), join(base, "link"));
      await expect(provisionKey(join(base, "link"), join(base, "web"))).rejects.toThrow("symlink");
    } finally {
      await rm(base, { recursive: true, force: true });
    }
  });
});
