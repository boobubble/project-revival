import { z } from "zod";
import type { Check, ConfigurationState } from "./contracts";
import type { DeploymentMode } from "./deployment";
export const installationSteps = [
  "Server requirements",
  "Connect Supabase",
  "Install application data",
  "Secure your installation",
  "Administrator account",
  "Final verification",
  "Complete installation",
] as const;
export type InstallationStatus = {
  mode: DeploymentMode;
  installed: boolean;
  configured: boolean;
  available: boolean;
};
export type InstallationReport = {
  checks: Check[];
  step: number;
  version: number;
  locked: boolean;
  mode: DeploymentMode;
  schema: { tables: number; functions: number; missing: string[]; baselineAvailable: boolean };
};
export const advanceInstallationSchema = z.object({
  step: z.number().int().min(1).max(7),
  expectedVersion: z.number().int().min(0),
  action: z.enum(["advance", "lock"]),
});
export function wizardStep(state: Pick<ConfigurationState, "settings">) {
  const saved = state.settings.find((v) => v.key === "installer");
  if (saved?.value["wizardVersion"] === 2)
    return Math.max(1, Math.min(7, Number(saved.value["step"]) || 1));
  // Legacy progress labels were not validated; restart validation, never infer successful steps.
  return saved?.value["locked"] === true ? 7 : 1;
}
export function stepCanAdvance(step: number, checks: Check[]) {
  const names =
    step === 1
      ? ["Server requirements", "Secure connection", "Hosting connection"]
      : step === 2
        ? ["Authentication & publishable key", "Service-role credential"]
        : step === 3
          ? ["Application schema", "Installation package"]
          : step === 4
            ? ["Secret protection"]
            : step === 5
              ? ["Administrator permissions"]
              : [
                  "Server requirements",
                  "Secure connection",
                  "Hosting connection",
                  "Authentication & publishable key",
                  "Service-role credential",
                  "Application schema",
                  "Installation package",
                  "Secret protection",
                  "Administrator permissions",
                  "Application address",
                  "Required integrations",
                ];
  return names.every((name) => checks.some((c) => c.name === name && c.status === "success"));
}
