// @vitest-environment node
import { it, expect, beforeAll, afterAll } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import {
  dashboardVisibilityChanges,
  dashboardWidgetVisible,
  defaultDashboardVisibility,
} from "@/lib/social/dashboard-visibility";
let db: PGlite;
const A = "11111111-1111-4111-8111-111111111111";
beforeAll(async () => {
  db = new PGlite();
  await db.exec(
    `CREATE ROLE anon;CREATE ROLE authenticated;CREATE ROLE service_role;CREATE TABLE profiles(id uuid PRIMARY KEY);INSERT INTO profiles VALUES('${A}');CREATE TABLE dashboard_visibility(id uuid DEFAULT gen_random_uuid(),user_id uuid,guest_session_id uuid,group_visible boolean DEFAULT true,radio_visible boolean DEFAULT true,competition_visible boolean DEFAULT true,highlights_visible boolean DEFAULT true,community_visible boolean DEFAULT true);CREATE UNIQUE INDEX visibility_user_key ON dashboard_visibility(user_id) WHERE user_id IS NOT NULL;`,
  );
  const source = readFileSync("src/lib/system/installation-package/0002_functions.sql", "utf8");
  for (const name of ["dashboard_get_visibility", "dashboard_set_visibility"]) {
    const start = source.indexOf(`CREATE OR REPLACE FUNCTION public.${name}(`);
    const end = source.indexOf("CREATE OR REPLACE FUNCTION", start + 1);
    await db.exec(source.slice(start, end));
  }
}, 30000);
afterAll(() => db.close());
it("section switches affect only their corresponding widgets", () => {
  for (const [key, section] of [
    ["group", "find-friends"],
    ["competition", "live-arena"],
    ["highlights", "trending"],
    ["community", "communities"],
  ] as const) {
    const visibility = { ...defaultDashboardVisibility, [key]: false };
    expect(dashboardWidgetVisible(section, visibility)).toBe(false);
    for (const other of ["find-friends", "live-arena", "trending", "communities"])
      if (other !== section) expect(dashboardWidgetVisible(other, visibility)).toBe(true);
  }
});
it("retains independent saved changes across subsequent reads and preserves excluded radio preference", async () => {
  await db.query("SELECT dashboard_set_visibility($1,NULL,$2)", [
    A,
    JSON.stringify({ group: false }),
  ]);
  await db.query("SELECT dashboard_set_visibility($1,NULL,$2)", [
    A,
    JSON.stringify({ community: false }),
  ]);
  expect(
    (await db.query<{ result: unknown }>("SELECT dashboard_get_visibility($1,NULL) AS result", [A]))
      .rows[0]?.result,
  ).toEqual({ group: false, radio: true, competition: true, highlights: true, community: false });
});
it("guests may read permitted content but may not customize saved sections", async () => {
  expect(
    (await db.query<{ result: unknown }>("SELECT dashboard_get_visibility(NULL,$1) AS result", [A]))
      .rows[0]?.result,
  ).toEqual(defaultDashboardVisibility);
  await expect(
    db.query("SELECT dashboard_set_visibility(NULL,$1,$2)", [A, JSON.stringify({ group: false })]),
  ).rejects.toThrow("guests_read_only");
});
it("rejects invalid owners and unexpected settings and never accepts client-owned identity", async () => {
  await expect(
    db.query("SELECT dashboard_set_visibility(NULL,NULL,$1)", [JSON.stringify({ group: false })]),
  ).rejects.toThrow("forbidden");
  await expect(
    db.query("SELECT dashboard_set_visibility($1,NULL,$2)", [A, JSON.stringify({ admin: true })]),
  ).rejects.toThrow("invalid_changes");
  expect(dashboardVisibilityChanges.safeParse({ userId: A, group: false }).success).toBe(false);
  expect(dashboardVisibilityChanges.safeParse({ radio: false }).success).toBe(false);
});
