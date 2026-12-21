export type SchemaColumn = { name: string; type: string; notNull: boolean; default: string | null };
export type VerifiedTable = {
  name: string;
  rls: boolean;
  columns: SchemaColumn[];
  constraints: { name: string; definition: string }[] | null;
  indexes: { name: string; definition: string }[] | null;
};
export type VerifiedPolicy = {
  schema: string;
  table: string;
  name: string;
  using: string | null;
  check: string | null;
  roles: string[];
  command: string;
};
export type VerifiedSchema = {
  tables: VerifiedTable[];
  functions: { schema: string; name: string; identity: string }[];
  policies: VerifiedPolicy[];
  triggers: { schema: string; table: string; name: string }[];
};
function normalized(value: string | null | undefined) {
  return (value ?? "").replaceAll('"', "").replace(/\s+/g, " ").trim();
}
export function verifySchema(expected: VerifiedSchema, actual: VerifiedSchema) {
  const gaps: string[] = [];
  for (const table of expected.tables) {
    const found = actual.tables.find((t) => t.name === table.name);
    if (!found) {
      gaps.push(`table:${table.name}`);
      continue;
    }
    if (table.rls !== found.rls) gaps.push(`rls:${table.name}`);
    for (const col of table.columns) {
      const existing = found.columns.find((c) => c.name === col.name);
      if (
        !existing ||
        normalized(existing.type) !== normalized(col.type) ||
        existing.notNull !== col.notNull ||
        normalized(existing.default) !== normalized(col.default)
      )
        gaps.push(`column:${table.name}.${col.name}`);
    }
    for (const constraint of table.constraints ?? [])
      if (
        !found.constraints?.some(
          (c) =>
            c.name === constraint.name &&
            normalized(c.definition) === normalized(constraint.definition),
        )
      )
        gaps.push(`constraint:${table.name}.${constraint.name}`);
    for (const index of table.indexes ?? [])
      if (
        !found.indexes?.some(
          (i) => i.name === index.name && normalized(i.definition) === normalized(index.definition),
        )
      )
        gaps.push(`index:${table.name}.${index.name}`);
  }
  for (const f of expected.functions)
    if (
      !actual.functions.some(
        (a) =>
          a.schema === f.schema &&
          a.name === f.name &&
          normalized(a.identity) === normalized(f.identity),
      )
    )
      gaps.push(`function:${f.schema}.${f.name}`);
  for (const p of expected.policies)
    if (
      !actual.policies.some(
        (a) =>
          a.schema === p.schema &&
          a.table === p.table &&
          a.name === p.name &&
          a.command === p.command &&
          normalized(a.using) === normalized(p.using) &&
          normalized(a.check) === normalized(p.check) &&
          [...a.roles].sort().join(",") === [...p.roles].sort().join(","),
      )
    )
      gaps.push(`policy:${p.schema}.${p.table}.${p.name}`);
  for (const t of expected.triggers)
    if (
      !actual.triggers.some(
        (a) => a.schema === t.schema && a.table === t.table && a.name === t.name,
      )
    )
      gaps.push(`trigger:${t.schema}.${t.table}.${t.name}`);
  return { ready: !gaps.length, gaps };
}
