import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { SEO_CANONICAL_ORIGIN, SEO_CONTENT_TYPES } from "./seo.constants";

/** Public and unauthenticated by design: returns published content only, or null. */
export const getPublicSeoContent = createServerFn({ method: "GET" })
  .inputValidator((d: unknown) =>
    z
      .object({ slug: z.string().max(120), contentType: z.enum(SEO_CONTENT_TYPES) })
      .strict()
      .parse(d),
  )
  .handler(async ({ data }) => {
    const { loadPublicContent } = await import("./seo.public.server");
    return {
      content: await loadPublicContent(data.slug, data.contentType),
      origin: SEO_CANONICAL_ORIGIN,
    };
  });

export const listPublicSeoContent = createServerFn({ method: "GET" })
  .inputValidator((d: unknown) =>
    z
      .object({
        contentType: z.enum(SEO_CONTENT_TYPES),
        category: z.string().max(80).nullable(),
        page: z.number().int().min(0).max(1000),
      })
      .strict()
      .parse(d),
  )
  .handler(async ({ data }) => {
    const { loadPublicList } = await import("./seo.public.server");
    return {
      list: await loadPublicList(data.contentType, data.category, data.page),
      origin: SEO_CANONICAL_ORIGIN,
    };
  });
