import { z } from "zod";
export const radioUrlSchema = z
  .string()
  .url()
  .max(1000)
  .refine((value) => {
    const url = new URL(value);
    return (
      url.protocol === "https:" &&
      !url.username &&
      !url.password &&
      !url.search &&
      !url.hash &&
      !["localhost", "127.0.0.1", "::1"].includes(url.hostname)
    );
  }, "Use an authorized HTTPS audio URL without credentials or query tokens.");
export const radioStationSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  streamUrl: radioUrlSchema,
  enabled: z.boolean(),
  version: z.number().int().positive(),
});
export type RadioStation = z.infer<typeof radioStationSchema>;
export const radioWriteSchema = z
  .object({
    id: z.string().uuid().optional(),
    name: z.string().trim().min(2).max(100),
    streamUrl: radioUrlSchema,
    enabled: z.boolean(),
    expectedVersion: z.number().int().nonnegative(),
  })
  .strict();
