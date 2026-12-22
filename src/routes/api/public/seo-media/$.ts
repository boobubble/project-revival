import { createFileRoute } from "@tanstack/react-router";
import { seoPublicMediaPath } from "@/lib/seo/seo.media";

// Public, read-only. Serves optimized images that an approved publication copied into the
// published bucket. The path is restricted to `<image id>/image.webp|avif`, so originals, drafts
// and any other storage object can never be reached from here.
export const Route = createFileRoute("/api/public/seo-media/$")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        const target = seoPublicMediaPath(params._splat ?? "");
        if (!target)
          return new Response("Not found", {
            status: 404,
            headers: { "Cache-Control": "no-store" },
          });
        const { readPublishedSeoMedia } = await import("@/lib/seo/seo.media.server");
        const file = await readPublishedSeoMedia(target.path);
        if (!file)
          return new Response("Not found", {
            status: 404,
            headers: { "Cache-Control": "no-store" },
          });
        return new Response(file.stream(), {
          headers: {
            "Content-Type": target.type,
            "X-Content-Type-Options": "nosniff",
            "Cache-Control": "public, max-age=86400",
          },
        });
      },
    },
  },
});
