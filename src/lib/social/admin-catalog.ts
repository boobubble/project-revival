import { z } from "zod";
// These are persisted configuration/content catalogs, not external provider execution.
export const catalogSections = [
  "filters",
  "word-filters",
  "url-filters",
  "bots",
  "stickers",
  "achievements",
  "badges",
  "plans",
  "landing-pages",
  "blog",
  "categories",
  "seo",
  "sitemap",
  "branding",
  "rewards",
] as const;
export const catalogSectionSchema = z.enum(catalogSections);
export const catalogRecordSchema = z.object({
  id: z.string().uuid(),
  section: catalogSectionSchema,
  name: z.string(),
  value: z.string(),
  enabled: z.boolean(),
  version: z.number().int().positive(),
  updatedAt: z.string(),
});
export type CatalogRecord = z.infer<typeof catalogRecordSchema>;
export const catalogInputSchema = z
  .object({
    section: catalogSectionSchema,
    search: z.string().trim().max(100).default(""),
    page: z.number().int().nonnegative().max(10000).default(0),
  })
  .strict();
export const catalogWriteSchema = z
  .object({
    section: catalogSectionSchema,
    id: z.string().uuid().optional(),
    name: z.string().trim().min(2).max(100),
    value: z.string().trim().max(5000),
    enabled: z.boolean(),
    expectedVersion: z.number().int().nonnegative(),
    requestId: z.string().uuid(),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (value.id && value.expectedVersion < 1)
      ctx.addIssue({ code: "custom", message: "Reload this record before editing." });
    if (!value.id && value.expectedVersion !== 0)
      ctx.addIssue({ code: "custom", message: "New records start at version zero." });
    if (/(private.?key|service.?role|access.?token|password|secret)/i.test(value.name))
      ctx.addIssue({ code: "custom", message: "Credentials cannot be stored in this catalog." });
  });
export type CatalogWrite = z.infer<typeof catalogWriteSchema>;
