import { createFileRoute } from "@tanstack/react-router";
import { LiveLatencyPanel } from "@/components/admin/live-latency";
export const Route = createFileRoute("/admin/live-latency")({
  head: () => ({ meta: [{ title: "Live Latency Check — Yaarzo Admin" }, { name: "description", content: "Administrator-only live connectivity measurements and diagnostic history." }, { name: "robots", content: "noindex, nofollow" }, { property: "og:title", content: "Live Latency Check — Yaarzo Admin" }, { property: "og:description", content: "Administrator-only live connectivity diagnostics." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: LiveLatencyPanel,
});