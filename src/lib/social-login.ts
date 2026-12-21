import { z } from "zod";

export const socialProviders = ["google", "facebook", "apple", "discord"] as const;
export type SocialProvider = (typeof socialProviders)[number];
export const socialProviderSchema = z.enum(socialProviders);
export const providerDefinitions = {
  google: {
    name: "Google",
    fields: ["Client ID", "Client Secret"],
    guidance:
      "Google Cloud Console → APIs & Services → Credentials. Create a Web application OAuth client and add the callback below as an authorized redirect URI.",
  },
  facebook: {
    name: "Facebook",
    fields: ["App ID / Client ID", "App Secret / Client Secret"],
    guidance:
      "Meta for Developers → your app → Facebook Login. Add the callback below as a valid OAuth redirect URI.",
  },
  apple: {
    name: "Apple",
    fields: [
      "Services ID / Client ID",
      "Team ID",
      "Key ID",
      "Private Key",
      "Generated Client Secret",
    ],
    guidance:
      "Apple Developer → Certificates, Identifiers & Profiles. Configure a Services ID, website domain and return URL. Generate the Apple client-secret JWT using your Team ID and signing key; renew it before expiry.",
  },
  discord: {
    name: "Discord",
    fields: ["Client ID", "Client Secret"],
    guidance:
      "Discord Developer Portal → your application → OAuth2. Add the callback below to Redirects.",
  },
} satisfies Record<SocialProvider, { name: string; fields: string[]; guidance: string }>;
export type ProviderAvailability = {
  checked: boolean;
  callbackUrl: string | null;
  providers: { id: SocialProvider; enabled: boolean }[];
};
/** Only explicit booleans from Auth count; unrelated response fields never leave this boundary. */
export function parseProviderAvailability(value: unknown, origin: string): ProviderAvailability {
  const parsed = z.object({ external: z.record(z.string(), z.boolean()) }).safeParse(value);
  const url = new URL(origin);
  if (url.protocol !== "https:" && url.hostname !== "localhost")
    throw new Error("Invalid Auth origin");
  return {
    checked: parsed.success,
    callbackUrl: new URL("/auth/v1/callback", url.origin).href,
    providers: socialProviders.map((id) => ({
      id,
      enabled: parsed.success && parsed.data.external[id] === true,
    })),
  };
}
export function providerCanStart(state: ProviderAvailability, provider: SocialProvider) {
  return state.checked && state.providers.some((item) => item.id === provider && item.enabled);
}
