import { z } from "zod";
export const PROTECTED_PROJECT = "eryvhdthinvdhsbmvwyj";
export const DEFAULT_SUPABASE_URL = `https://${PROTECTED_PROJECT}.supabase.co`;
export function projectReference(value: string): string | null {
  try {
    const u = new URL(value);
    return u.protocol === "https:" &&
      !u.username &&
      !u.password &&
      !u.port &&
      /^([a-z0-9]{20})\.supabase\.co$/.test(u.hostname)
      ? (u.hostname.split(".")[0] ?? null)
      : null;
  } catch {
    return null;
  }
}
const supabaseUrl = z
  .string()
  .max(200)
  .refine((v) => !!projectReference(v), "Use an HTTPS Supabase project URL.")
  .transform((v) => new URL(v).origin);
export const credentialSchema = z.object({
  url: supabaseUrl,
  publishableKey: z.string().min(20).max(4096),
  serviceKey: z.string().max(4096).default(""),
  mode: z.enum(["existing", "new"]).default("existing"),
  pending: z.boolean().default(false),
  expectedVersion: z.number().int().min(0).default(0),
});
export type Credentials = z.infer<typeof credentialSchema>;
export const endpointSchema = z.object({
  identifier: z.enum(["websocket", "multiplayer"]),
  url: z.string().max(250),
  enabled: z.boolean(),
  chatEnabled: z.boolean().default(false),
  guests: z.boolean().default(false),
  allowedOrigins: z.array(z.string().url().max(200)).max(20).default([]),
  timeoutMs: z.number().int().min(1000).max(15000).default(8000),
  reconnect: z.boolean().default(true),
  healthUrl: z.string().max(250).default(""),
  expectedVersion: z.number().int().min(0).default(0),
});
export type EndpointSettings = z.infer<typeof endpointSchema>;
export const secretSchema = z
  .object({ name: z.string().regex(/^[A-Z][A-Z0-9_]{2,63}$/), value: z.string().min(16).max(4096) })
  .refine(
    (v) =>
      ![
        "APP_CONFIG_ENCRYPTION_KEY",
        "SUPABASE_SERVICE_ROLE_KEY",
        "YAARZO_SUPABASE_SERVICE_ROLE_KEY",
        "LOVABLE_API_KEY",
      ].includes(v.name),
    "Bootstrap credentials must be configured in hosting settings.",
  );
export const applicationSchema = z.object({
  name: z.string().trim().min(2).max(80),
  domain: z
    .string()
    .url()
    .max(200)
    .refine((v) => new URL(v).protocol === "https:", "Use HTTPS."),
  expectedVersion: z.number().int().min(0).default(0),
});
export const installerSchema = z.object({
  step: z.number().int().min(1).max(10),
  action: z.enum(["advance", "lock", "unlock"]),
  mode: z.enum(["existing", "new"]).default("existing"),
  expectedVersion: z.number().int().min(0),
});
export type Check = { name: string; status: "success" | "warning" | "failure"; detail: string };
export type ConnectionReport = {
  projectId: string;
  checks: Check[];
  ready: boolean;
  populated: boolean | null;
  missingTables: string[];
  testedAt: string;
  schemaVerified: boolean;
};
export const requiredTables = [
  "profiles",
  "user_roles",
  "chat_rooms",
  "chat_messages",
  "chat_room_members",
  "social_entries",
  "social_friendships",
  "yaarzo_game_rooms",
  "system_integrations",
  "system_runtime_settings",
  "system_secret_store",
  "system_configuration_audit",
];
export function protectsProduction(url: string, action: "connect" | "disconnect") {
  return projectReference(url) === PROTECTED_PROJECT && action === "connect";
}
export function mayLockInstallation(input: {
  ready: boolean;
  encryption: boolean;
  domain: boolean;
  step: number;
}) {
  return input.ready && input.encryption && input.domain && input.step === 10;
}
export const runtimeSchema = z.object({
  websocket: z
    .object({
      url: z.string().nullable(),
      enabled: z.boolean(),
      chatEnabled: z.boolean().nullable(),
      timeoutMs: z.number().nullable(),
      reconnect: z.boolean().nullable(),
    })
    .nullable(),
  multiplayer: z.object({ url: z.string().nullable(), enabled: z.boolean() }).nullable(),
  application: z.object({ name: z.string().nullable(), domain: z.string().nullable() }).nullable(),
});
export type PublicRuntime = z.infer<typeof runtimeSchema>;
export const emptyRuntime: PublicRuntime = {
  websocket: null,
  multiplayer: null,
  application: null,
};
export type PublicValue =
  string | number | boolean | null | PublicValue[] | { [key: string]: PublicValue };
export type Integration = {
  identifier: string;
  enabled: boolean;
  public_configuration: Record<string, PublicValue>;
  connection_status: string;
  last_tested_at: string | null;
  version: number;
};
export type RuntimeSetting = { key: string; value: Record<string, PublicValue>; version: number };
export type SecretMetadata = {
  name: string;
  updated_at: string;
  key_version: string;
  mask: string;
};
export type Audit = {
  id: string;
  action: string;
  integration_identifier: string;
  changed_names: string[];
  success: boolean;
  created_at: string;
  administrator_id: string;
};
export type ConfigurationState = {
  integrations: Integration[];
  settings: RuntimeSetting[];
  secrets: SecretMetadata[];
  audit: Audit[];
  encryptionReady: boolean;
  protectedProject: string;
  bootstrap: {
    serviceRole: boolean;
    cron: boolean;
    gatewaySecret: boolean;
    publicUrl: string;
    publishableKey: string;
  };
  inventory: { name: string; scope: string; configured: boolean }[];
};
