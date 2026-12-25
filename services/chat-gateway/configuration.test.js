import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, writeFile, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readConfiguration } from "./configuration.js";
import { configure, parseEnvironment, nginxConfiguration } from "./scripts/configure.mjs";
const base = {
  SUPABASE_URL: "https://buyer.supabase.co",
  SUPABASE_SERVICE_ROLE_KEY: "fixture-private",
  SUPABASE_PUBLISHABLE_KEY: "fixture-public",
  CHAT_ALLOWED_ORIGINS: "https://example.com",
};
for (const domain of ["yaarzo.com", "example.com", "community.example.net"]) {
  test(`configuration and generated Nginx work independently for ${domain}`, () => {
    const config = readConfiguration({
      ...base,
      CHAT_ALLOWED_ORIGINS: `https://${domain}`,
      CHAT_PATH: "/socket/chat",
      PORT: "4082",
    });
    assert.deepEqual([...config.origins], [`https://${domain}`]);
    const nginx = nginxConfiguration(`ws.${domain}`, config);
    assert.ok(nginx.includes("127.0.0.1:4082"));
    assert.ok(nginx.includes("location = /socket/chat"));
    assert.ok(!nginx.includes("fixture-private"));
  });
}
test("configuration fails closed for unsafe origin, bind, path, auth and credentials", () => {
  for (const change of [
    { PORT: "NaN" },
    { PORT: "0" },
    { PORT: "65536" },
    { HOST: "evil.test" },
    { CHAT_ALLOWED_ORIGINS: "*" },
    { CHAT_ALLOWED_ORIGINS: "https://example.com/path" },
    { CHAT_ALLOWED_ORIGINS: "http://example.com" },
    { CHAT_PATH: "/health" },
    { CHAT_PATH: "/chat?token=x" },
    { SUPABASE_URL: "https://user:secret@buyer.supabase.co" },
    { SUPABASE_URL: "https://buyer.supabase.co/path" },
    { SUPABASE_SERVICE_ROLE_KEY: "" },
    { CHAT_AUTH_MODE: "none" },
    { CHAT_GUESTS_ENABLED: "true", CHAT_GATEWAY_TICKET_SECRET: "" },
    { CHAT_GUESTS_ENABLED: "true", CHAT_GATEWAY_TICKET_SECRET: "short" },
    { CHAT_GUESTS_ENABLED: "yes" },
  ])
    assert.throws(() => readConfiguration({ ...base, ...change }));
  assert.equal(readConfiguration({ ...base, PORT: "0" }, { ephemeralPort: true }).port, 0);
});
test("installer validates without executing shell or distributing credentials", async () => {
  const [packageText, lockText, installer, dockerfile, service, rollback] = await Promise.all([
    readFile(new URL("package.json", import.meta.url), "utf8"),
    readFile(new URL("package-lock.json", import.meta.url), "utf8"),
    readFile(new URL("scripts/install.sh", import.meta.url), "utf8"),
    readFile(new URL("Dockerfile", import.meta.url), "utf8"),
    readFile(new URL("deploy/community-chat.service", import.meta.url), "utf8"),
    readFile(new URL("scripts/rollback.sh", import.meta.url), "utf8"),
  ]);
  const packageJson = JSON.parse(packageText);
  const lock = JSON.parse(lockText);
  assert.equal(packageJson.engines.node, ">=22");
  assert.equal(lock.lockfileVersion, 3);
  for (const name of Object.keys(packageJson.dependencies)) {
    const locked = lock.packages[`node_modules/${name}`];
    assert.ok(locked?.version && locked.resolved && locked.integrity, `${name} must be locked`);
  }
  assert.match(installer, /npm ci --omit=dev/);
  assert.match(installer, /package-lock\.json/);
  assert.doesNotMatch(installer, /\bbun\b/i);
  assert.match(dockerfile, /FROM node:22-alpine/);
  assert.match(dockerfile, /npm ci --omit=dev/);
  assert.doesNotMatch(dockerfile, /\bbun\b/i);
  assert.match(service, /ExecStart=\/usr\/bin\/node/);
  assert.match(rollback, /systemctl restart community-chat\.service/);
  assert.doesNotMatch(rollback, /yaarzo-ws|multiplayer/);
  assert.throws(() => parseEnvironment("PORT=$(touch /tmp/unsafe)"));
  assert.throws(() => parseEnvironment("PORT=3\nPORT=4"));
  assert.throws(() => nginxConfiguration("example.com; injected", readConfiguration(base)));
  const directory = await mkdtemp(join(tmpdir(), "gateway-plan-"));
  try {
    const envFile = join(directory, "private.env");
    await writeFile(
      envFile,
      Object.entries(base)
        .map(([key, value]) => `${key}=${value}`)
        .join("\n"),
      { mode: 0o600 },
    );
    const output = join(directory, "plan");
    await configure({ envFile, output, domain: "ws.example.com" });
    const plan = await readFile(join(output, "installation.json"), "utf8");
    assert.equal(JSON.parse(plan).endpoint, "wss://ws.example.com/chat");
    assert.equal(JSON.parse(plan).deployed, false);
    assert.ok(!plan.includes("fixture-private"));
    await assert.rejects(configure({ envFile, output, domain: "ws.example.com" }));
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
