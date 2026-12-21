import { createFileRoute, redirect } from "@tanstack/react-router";
import { InstallationWizard } from "@/components/admin/installation-wizard";
import { getInstallationStatus } from "@/lib/system/installation.functions";
export const Route = createFileRoute("/install")({
  beforeLoad: async () => {
    const status = await getInstallationStatus();
    if (status.installed) throw redirect({ to: "/admin/integrations" });
    return { installationStatus: status };
  },
  head: () => ({
    meta: [
      { title: "Install Yaarzo — Guided Setup" },
      {
        name: "description",
        content:
          "Secure guided Yaarzo installation with validated connections, protected credentials and resumable setup.",
      },
      { property: "og:title", content: "Install Yaarzo" },
      { property: "og:description", content: "Your secure, guided application setup." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: InstallPage,
});
function InstallPage() {
  const { installationStatus } = Route.useRouteContext();
  return (
    <main className="min-h-screen bg-background px-4 py-8 text-foreground sm:py-14">
      <InstallationWizard status={installationStatus} />
    </main>
  );
}
