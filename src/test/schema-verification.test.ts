import { describe, it, expect } from "vitest";
import { verifySchema, type VerifiedSchema } from "@/lib/system/schema-verification";
const expected: VerifiedSchema = {
  tables: [
    {
      name: "posts",
      rls: true,
      columns: [{ name: "id", type: "uuid", notNull: true, default: "gen_random_uuid()" }],
      constraints: [{ name: "posts_pkey", definition: "PRIMARY KEY (id)" }],
      indexes: [
        {
          name: "posts_pkey",
          definition: "CREATE UNIQUE INDEX posts_pkey ON public.posts USING btree (id)",
        },
      ],
    },
  ],
  functions: [{ schema: "public", name: "read_posts", identity: "_user_id uuid" }],
  policies: [
    {
      schema: "public",
      table: "posts",
      name: "own",
      using: "(user_id = auth.uid())",
      check: null,
      roles: ["authenticated"],
      command: "SELECT",
    },
  ],
  triggers: [{ schema: "public", table: "posts", name: "posts_touch" }],
};
function copy() {
  return structuredClone(expected);
}
describe("schema verification requires contracts, not just table names", () => {
  it("accepts matching verified contracts", () =>
    expect(verifySchema(expected, copy()).ready).toBe(true));
  it("detects missing table", () =>
    expect(verifySchema(expected, { ...copy(), tables: [] }).gaps).toContain("table:posts"));
  it("detects disabled RLS", () => {
    const actual = copy();
    actual.tables[0]!.rls = false;
    expect(verifySchema(expected, actual).gaps).toContain("rls:posts");
  });
  it("detects conflicting column types", () => {
    const actual = copy();
    actual.tables[0]!.columns[0]!.type = "text";
    expect(verifySchema(expected, actual).gaps).toContain("column:posts.id");
  });
  it("detects missing defaults", () => {
    const actual = copy();
    actual.tables[0]!.columns[0]!.default = null;
    expect(verifySchema(expected, actual).gaps).toContain("column:posts.id");
  });
  it("detects missing constraints", () => {
    const actual = copy();
    actual.tables[0]!.constraints = [];
    expect(verifySchema(expected, actual).gaps).toContain("constraint:posts.posts_pkey");
  });
  it("detects missing indexes", () => {
    const actual = copy();
    actual.tables[0]!.indexes = [];
    expect(verifySchema(expected, actual).gaps).toContain("index:posts.posts_pkey");
  });
  it("detects broadened policy", () => {
    const actual = copy();
    actual.policies[0]!.using = "true";
    expect(verifySchema(expected, actual).gaps).toContain("policy:public.posts.own");
  });
  it("detects anonymous policy role", () => {
    const actual = copy();
    actual.policies[0]!.roles = ["anon"];
    expect(verifySchema(expected, actual).ready).toBe(false);
  });
  it("detects missing function identity", () =>
    expect(verifySchema(expected, { ...copy(), functions: [] }).gaps).toContain(
      "function:public.read_posts",
    ));
  it("detects missing trigger", () =>
    expect(verifySchema(expected, { ...copy(), triggers: [] }).gaps).toContain(
      "trigger:public.posts.posts_touch",
    ));
});
