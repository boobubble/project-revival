import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
test("AI room worker is inert by default and never starts the existing gateway", () => {
  const env = { ...process.env };
  delete env.AI_ROOM_WORKER_ENABLED;
  const r = spawnSync(process.execPath, ["ai-members-worker.js"], { encoding: "utf8", env });
  assert.equal(r.status, 0);
  assert.match(r.stdout, /disabled.*No subscription or AI request started/);
});
test("managed account provisioning requires exact explicit confirmation", () => {
  const env = { ...process.env };
  delete env.AI_ROOM_PROVISION_CONFIRMED;
  const r = spawnSync(process.execPath, ["ai-members-provision.js"], { encoding: "utf8", env });
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /Explicit provisioning confirmation required/);
});
test("separate worker uses no request-selected identity and cleans subscription", () => {
  const source = readFileSync("ai-members-worker.js", "utf8");
  assert.match(source, /removeChannel/);
  assert.match(source, /AI_ROOM_WORKER_ENABLED/);
  assert.match(source, /\/api\/public\/ai-chatroom-tick/);
  assert.doesNotMatch(source, /server-secure|chat_device_lease|setInterval/);
});
