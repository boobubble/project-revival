// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - TanStack devtools (dev-only, first), tanstackStart, viteReact, tailwindcss, tsConfigPaths,
//     nitro (build-only using cloudflare as a default target), VITE_* env injection, @ path alias,
//     React/TanStack dedupe, error logger plugins, and sandbox detection (port/host/strictPort).
// Never set ssr.external or resolve.external: the Worker has no runtime module resolution, so
// the build fails. Never add compression (compressPublicAssets, vite-plugin-compression):
// hosting already compresses at the edge.
// You can pass additional config via defineConfig({ vite: { ... }, etc... }) if needed.
import { mcpPlugin } from "@lovable.dev/mcp-js/stacks/tanstack/vite";
import { defineConfig } from "@lovable.dev/vite-tanstack-config";
import { fileURLToPath } from "node:url";
import { loadEnv } from "vite";
import { resolveDeployment } from "./src/lib/system/deployment";
const env = {
  ...loadEnv(
    process.env["NODE_ENV"] === "production" ? "production" : "development",
    process.cwd(),
    "VITE_YAARZO_",
  ),
  ...process.env,
};
const deployment = resolveDeployment({
  mode: env["VITE_YAARZO_INSTALLATION_MODE"],
  url: env["VITE_YAARZO_CUSTOMER_SUPABASE_URL"],
  publishableKey: env["VITE_YAARZO_CUSTOMER_PUBLISHABLE_KEY"],
});

export default defineConfig({
  vite: {
    plugins: [mcpPlugin()],
    resolve: {
      alias: [
        {
          find: /^@\/integrations\/supabase\/client$/,
          replacement: fileURLToPath(
            new URL("./src/lib/system/application-client.ts", import.meta.url),
          ),
        },
      ],
    },
    define: {
      "import.meta.env.VITE_YAARZO_INSTALLATION_MODE": JSON.stringify(deployment.mode),
      "import.meta.env.VITE_YAARZO_CUSTOMER_SUPABASE_URL": JSON.stringify(
        deployment.mode === "independent" ? deployment.url : "",
      ),
      "import.meta.env.VITE_YAARZO_CUSTOMER_PUBLISHABLE_KEY": JSON.stringify(
        deployment.mode === "independent" ? deployment.publishableKey : "",
      ),
      "import.meta.env.VITE_SUPABASE_URL": JSON.stringify(deployment.url),
      "import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY": JSON.stringify(deployment.publishableKey),
    },
  },
  tanstackStart: {
    // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
    // nitro/vite builds from this
    server: { entry: "server" },
  },
});
