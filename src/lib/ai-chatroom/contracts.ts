import { z } from "zod";
import { providerSchema, modelId } from "@/lib/ai-social/contracts";
export const roomPersonalities = [
  "Funny",
  "Helpful",
  "Playful",
  "Shy",
  "Confident",
  "Sweet",
  "Social",
] as const;
export const languageSchema = z.enum(["Auto", "Hindi", "English", "Hinglish"]);
export type RoomLanguage = z.infer<typeof languageSchema>;
export const roomProfileSchema = z.object({
  id: z.string().uuid(),
  name: z.string().trim().min(2).max(32),
  gender: z.enum(["female", "male"]),
  bio: z.string().trim().min(1).max(400),
  personality: z.enum(roomPersonalities),
  interests: z.string().trim().min(1).max(160),
  style: z.string().trim().min(1).max(240),
  language: languageSchema,
  enabled: z.boolean(),
  version: z.number().int().nonnegative(),
});
export type RoomProfile = z.infer<typeof roomProfileSchema>;
export const roomSettingsSchema = z.object({
  enabled: z.boolean(),
  maxOnline: z.number().int().min(0).max(30),
  cooldown: z.number().int().min(10).max(3600),
  roomLimit: z.number().int().min(1).max(60),
  dailyRequests: z.number().int().min(1).max(10000),
  monthlyRequests: z.number().int().min(1).max(100000),
  dailyBudget: z.number().int().min(0).max(1000000000),
  monthlyBudget: z.number().int().min(0).max(1000000000),
  inputPrice: z.number().int().min(0).max(1000000000),
  outputPrice: z.number().int().min(0).max(1000000000),
  provider: providerSchema,
  model: modelId,
  maxTokens: z.number().int().min(64).max(240),
  welcome: z.boolean(),
  initiate: z.boolean(),
  version: z.number().int().nonnegative(),
});
export type RoomSettings = z.infer<typeof roomSettingsSchema>;
export const roomCommandSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("settings"), settings: roomSettingsSchema }).strict(),
  z.object({ action: z.literal("profile"), profile: roomProfileSchema }).strict(),
  z
    .object({
      action: z.literal("room"),
      roomId: z.string().uuid(),
      enabled: z.boolean(),
      disclosure: z.literal(true),
    })
    .strict(),
  z.object({ action: z.literal("pause") }).strict(),
]);
export type RoomCommand = z.infer<typeof roomCommandSchema>;
export const defaultRoomSettings: RoomSettings = {
  enabled: false,
  maxOnline: 30,
  cooldown: 30,
  roomLimit: 6,
  dailyRequests: 200,
  monthlyRequests: 3000,
  dailyBudget: 1000000,
  monthlyBudget: 10000000,
  inputPrice: 0,
  outputPrice: 0,
  provider: "scalemax",
  model: "gpt-6.1-terra",
  maxTokens: 160,
  welcome: true,
  initiate: false,
  version: 1,
};
export type ManagedProfile = RoomProfile & {
  memberId: string | null;
  online: boolean;
  roomId: string | null;
  nextTransition: string | null;
};
export type RoomSnapshot = {
  settings: RoomSettings;
  profiles: ManagedProfile[];
  rooms: { id: string; name: string; enabled: boolean }[];
  usage: {
    requests: number;
    cost: number;
    inputTokens: number;
    outputTokens: number;
    p50: number | null;
    p95: number | null;
  };
  activity: {
    id: string;
    status: string;
    error: string | null;
    latency: number | null;
    queueDelayMs?: number | null;
    providerGenerationMs?: number | null;
    deliveryMs?: number | null;
    createdAt: string;
  }[];
};
/** Current message drives language; the bounded history remains unchanged. */
export function detectRoomLanguage(
  text: string,
  preferred: RoomLanguage = "Auto",
): Exclude<RoomLanguage, "Auto"> {
  if (preferred !== "Auto") return preferred;
  if (/[\u0900-\u097f]/u.test(text)) return "Hindi";
  if (
    /\b(kya|kaise|hai|hain|haan|nahi|nahin|aap|tum|mujhe|mera|meri|yaar|achha|accha|namaste|dost|karna|karo|kyun|batao|theek|shukriya)\b/iu.test(
      text,
    )
  )
    return "Hinglish";
  return "English";
}
export function eligibleHumanMessage(text: string): boolean {
  return text.trim().length >= 2 && !/^https?:\/\/\S+$/iu.test(text.trim());
}
export function selectRoomReply(
  text: string,
  names: readonly string[],
  random: number,
): "direct" | "conversation" | null {
  if (!eligibleHumanMessage(text)) return null;
  if (
    names.some((n) =>
      text
        .toLocaleLowerCase()
        .includes(n.split(" ")[0]?.toLocaleLowerCase() ?? n.toLocaleLowerCase()),
    ) ||
    /[?？]/u.test(text)
  )
    return "direct";
  return random < 0.12 ? "conversation" : null;
}
export function latencyPercentiles(values: readonly number[]) {
  const sorted = values.filter((v) => Number.isFinite(v) && v >= 0).sort((a, b) => a - b);
  const at = (p: number) => sorted[Math.max(0, Math.ceil(sorted.length * p) - 1)] ?? null;
  return { p50: at(0.5), p95: at(0.95) };
}
export function avatarInitials(name: string) {
  return name
    .split(/\s+/u)
    .map((s) => s[0] ?? "")
    .slice(0, 2)
    .join("");
}
export function disclosedAiName(name: string) {
  return / · AI$/u.test(name);
}
