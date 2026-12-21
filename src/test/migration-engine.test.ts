// @vitest-environment node
import { webcrypto } from "node:crypto";
import { describe, it, expect, beforeAll, vi } from "vitest";
import {
  assertIndependentTarget,
  checksum,
  migrationPlan,
  migrationTransaction,
  executeMigrationPlan,
  type Migration,
  type SchemaState,
} from "@/lib/system/migration-engine";
import { authorizeInitialOwner, firstAdminAccountSchema } from "@/lib/system/first-admin";
import { installationPackage } from "@/lib/system/installation-package";
import {
  packageMigrations,
  runCustomerInstallation,
  installationTransport,
} from "@/lib/system/migration.server";
beforeAll(() => vi.stubGlobal("crypto", webcrypto));
const empty: SchemaState = { tables: [], ledger: [], locked: false };
async function migration(
  id = "first",
  version = 1,
  dependencies: string[] = [],
): Promise<Migration> {
  const sql = "CREATE TABLE public.installation_test(id integer);";
  return { id, version, dependencies, sql, checksum: await checksum(sql) };
}
describe("checksummed independent migration planning", () => {
  it("plans empty installation", async () =>
    expect(await migrationPlan([await migration()], empty)).toHaveLength(1));
  it("blocks existing tables with no ledger", async () =>
    await expect(
      migrationPlan([await migration()], { ...empty, tables: ["profiles"] }),
    ).rejects.toThrow("no trusted"));
  it("detects checksum drift before execution", async () =>
    await expect(
      migrationPlan([{ ...(await migration()), sql: "altered" }], empty),
    ).rejects.toThrow("checksum"));
  it("sorts dependencies by version", async () => {
    const first = await migration(),
      second = await migration("second", 2, ["first"]);
    expect((await migrationPlan([second, first], empty)).map((m) => m.id)).toEqual([
      "first",
      "second",
    ]);
  });
  it("rejects missing dependencies", async () =>
    await expect(migrationPlan([await migration("second", 1, ["missing"])], empty)).rejects.toThrow(
      "dependency",
    ));
  it("prevents duplicate identifiers", async () => {
    const m = await migration();
    await expect(migrationPlan([m, { ...m, version: 2 }], empty)).rejects.toThrow("duplicate");
  });
  it("prevents duplicate versions", async () =>
    await expect(
      migrationPlan([await migration(), await migration("second")], empty),
    ).rejects.toThrow("duplicate"));
  it("skips applied migrations", async () => {
    const m = await migration();
    expect(
      await migrationPlan([m], {
        ...empty,
        tables: ["installation_test"],
        ledger: [{ migration_id: m.id, version: 1, checksum: m.checksum, status: "applied" }],
      }),
    ).toEqual([]);
  });
  it("resumes failed migration with same immutable checksum", async () => {
    const m = await migration();
    expect(
      await migrationPlan([m], {
        ...empty,
        ledger: [{ migration_id: m.id, version: 1, checksum: m.checksum, status: "failed" }],
      }),
    ).toHaveLength(1);
  });
  it("resumes interrupted migration", async () => {
    const m = await migration();
    expect(
      await migrationPlan([m], {
        ...empty,
        ledger: [{ migration_id: m.id, version: 1, checksum: m.checksum, status: "running" }],
      }),
    ).toHaveLength(1);
  });
  it("rejects mismatched installed history", async () => {
    const m = await migration();
    await expect(
      migrationPlan([m], {
        ...empty,
        ledger: [{ migration_id: m.id, version: 1, checksum: "different", status: "applied" }],
      }),
    ).rejects.toThrow("conflicts");
  });
  it("rejects unknown installed versions", async () =>
    await expect(
      migrationPlan([await migration()], {
        ...empty,
        ledger: [{ migration_id: "unknown", version: 2, checksum: "x", status: "applied" }],
      }),
    ).rejects.toThrow("conflicts"));
  it("rejects locked installer", async () =>
    await expect(migrationPlan([await migration()], { ...empty, locked: true })).rejects.toThrow(
      "locked",
    ));
  it("rejects inconsistent applied dependency history", async () => {
    const a = await migration(),
      b = await migration("second", 2, [a.id]);
    await expect(
      migrationPlan([a, b], {
        ...empty,
        ledger: [
          { migration_id: b.id, version: b.version, checksum: b.checksum, status: "applied" },
        ],
      }),
    ).rejects.toThrow("incomplete");
  });
  it("does not accept transport success without applied ledger", async () => {
    const fn = vi.fn().mockResolvedValue([]);
    await expect(
      executeMigrationPlan(fn, [await migration()], empty, ["installation_test"]),
    ).rejects.toThrow("did not complete");
  });
  it("keeps SQL error text out of ledger", async () => {
    const sql = migrationTransaction(await migration(), []);
    expect(sql).toContain("error_code=SQLSTATE");
    expect(sql).not.toContain("SQLERRM");
  });
  it("protects LIVE before creating any transport", () =>
    expect(() =>
      assertIndependentTarget(
        "independent",
        "https://eryvhdthinvdhsbmvwyj.supabase.co",
        "eryvhdthinvdhsbmvwyj",
      ),
    ).toThrow("LIVE"));
  it("requires exact explicit customer binding", () =>
    expect(() =>
      assertIndependentTarget(
        "independent",
        "https://aaaaaaaaaaaaaaaaaaaa.supabase.co",
        "bbbbbbbbbbbbbbbbbbbb",
      ),
    ).toThrow("bound"));
  it("rejects production mode migration", () =>
    expect(() =>
      assertIndependentTarget(
        "production",
        "https://aaaaaaaaaaaaaaaaaaaa.supabase.co",
        "aaaaaaaaaaaaaaaaaaaa",
      ),
    ).toThrow("LIVE"));
  it("accepts only the bound independent customer", () =>
    expect(
      assertIndependentTarget(
        "independent",
        "https://aaaaaaaaaaaaaaaaaaaa.supabase.co",
        "aaaaaaaaaaaaaaaaaaaa",
      ),
    ).toBe("aaaaaaaaaaaaaaaaaaaa"));
  it("verifies packaged draft SQL checksums", async () => {
    for (const m of await packageMigrations()) expect(await checksum(m.sql)).toBe(m.checksum);
  });
  it("blocks incomplete package before any target operation", async () => {
    expect(installationPackage.ready).toBe(false);
    await expect(runCustomerInstallation()).rejects.toThrow("unresolved");
  });
});
describe("first administrator ownership and confirmation", () => {
  it("rejects guests/empty owner binding", () =>
    expect(() =>
      authorizeInitialOwner({
        mode: "independent",
        userId: "guest",
        ownerId: undefined,
        confirmed: true,
      }),
    ).toThrow("Only"));
  it("rejects an ordinary authenticated account", () =>
    expect(() =>
      authorizeInitialOwner({
        mode: "independent",
        userId: "ordinary",
        ownerId: "owner",
        confirmed: true,
      }),
    ).toThrow("Only"));
  it("does not bootstrap LIVE accounts", () =>
    expect(() =>
      authorizeInitialOwner({
        mode: "production",
        userId: "owner",
        ownerId: "owner",
        confirmed: true,
      }),
    ).toThrow("Only"));
  it("requires email confirmation", () =>
    expect(() =>
      authorizeInitialOwner({
        mode: "independent",
        userId: "owner",
        ownerId: "owner",
        confirmed: false,
      }),
    ).toThrow("Confirm"));
  it("accepts confirmed bound owner", () =>
    expect(() =>
      authorizeInitialOwner({
        mode: "independent",
        userId: "owner",
        ownerId: "owner",
        confirmed: true,
      }),
    ).not.toThrow());
  it("rejects password mismatch", () =>
    expect(
      firstAdminAccountSchema.safeParse({
        name: "Owner",
        email: "owner@example.test",
        password: "a-secure-test-password",
        confirmation: "different-password",
      }).success,
    ).toBe(false));
  it("rejects short passwords", () =>
    expect(
      firstAdminAccountSchema.safeParse({
        name: "Owner",
        email: "owner@example.test",
        password: "short",
        confirmation: "short",
      }).success,
    ).toBe(false));
});
