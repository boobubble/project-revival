import { DEFAULT_SUPABASE_URL, PROTECTED_PROJECT, projectReference } from "./contracts";
export const LIVE_PUBLIC_KEY = "sb_publishable_DhaWYv2w1yyDpBO2Dun71w_jvPPMHBt";
export type DeploymentMode = "production" | "independent";
export function deploymentMode(value?: string): DeploymentMode {
  if (!value || value === "production") return "production";
  if (value !== "independent") throw new Error("Unsupported installation mode.");
  return "independent";
}
export function resolveDeployment(input: {
  mode?: string | undefined;
  url?: string | undefined;
  publishableKey?: string | undefined;
  serviceKey?: string | undefined;
}) {
  const mode = deploymentMode(input.mode);
  if (mode === "production")
    return {
      mode,
      url: DEFAULT_SUPABASE_URL,
      publishableKey: LIVE_PUBLIC_KEY,
      serviceKey: input.serviceKey ?? "",
      configured: true,
    };
  const project = projectReference(input.url ?? "");
  if (project === PROTECTED_PROJECT)
    throw new Error("An independent installation cannot use the Yaarzo LIVE project.");
  return {
    mode,
    url: project ? new URL(input.url!).origin : "",
    publishableKey: input.publishableKey ?? "",
    serviceKey: input.serviceKey ?? "",
    configured: !!project && !!input.publishableKey,
  };
}
export function connectionAllowed(mode: DeploymentMode, activeUrl: string, candidateUrl: string) {
  const active = projectReference(activeUrl),
    candidate = projectReference(candidateUrl);
  return mode === "production"
    ? candidate === PROTECTED_PROJECT
    : !!active && active !== PROTECTED_PROJECT && candidate === active;
}
export function shouldOpenInstaller(mode: DeploymentMode, installed: boolean, path: string) {
  return (
    mode === "independent" &&
    !installed &&
    !["/install", "/account", "/auth", "/api", "/_serverFn"].some(
      (p) => path === p || path.startsWith(`${p}/`),
    )
  );
}
