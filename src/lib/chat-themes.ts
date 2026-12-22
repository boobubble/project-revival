import { z } from "zod";

export const CHAT_THEME_KEYS = [
  "boobubble_default_chat",
  "discord",
  "yahoo_messenger",
  "whatsapp",
  "cyber_neon",
  "minimal_modern",
  "vip_gold",
  "gaming_arena",
  "gta_city_nights",
  "haunted_nights",
] as const;

export const chatThemeSchema = z.enum(CHAT_THEME_KEYS);
export type ChatThemeKey = z.infer<typeof chatThemeSchema>;
export type ChatThemeVariant = "classic" | "modern" | "square";
export type ChatThemeLayout =
  | "boobubble"
  | "channels"
  | "messenger"
  | "conversation"
  | "neon"
  | "minimal"
  | "luxury"
  | "arena"
  | "city"
  | "haunted";

export type ChatThemeDefinition = {
  key: ChatThemeKey;
  name: string;
  description: string;
  variant: ChatThemeVariant;
  layout: ChatThemeLayout;
  roomKicker: string;
  membersTitle: string;
  composerLabel: string;
  accent: string;
  gradient: string;
};

export const DEFAULT_CHAT_THEME: ChatThemeKey = "boobubble_default_chat";
export const CHAT_THEME_PREFERENCE_KEY = "yaarzo_chatroom_theme";

export function isChatThemeKey(value: unknown): value is ChatThemeKey {
  return chatThemeSchema.safeParse(value).success;
}

export const CHAT_THEMES: ReadonlyArray<ChatThemeDefinition> = [
  {
    key: "boobubble_default_chat",
    name: "Yaarzo Default",
    description: "Premium midnight chat experience with electric violet, neon pink and cyan accents.",
    variant: "modern",
    layout: "boobubble",
    roomKicker: "YOUR CIRCLE Â· YOUR CONVERSATION",
    membersTitle: "Your circle",
    composerLabel: "Share something with your circle",
    accent: "#8B5CF6",
    gradient: "linear-gradient(135deg, #8B5CF6, #EC4899 58%, #38BDF8)",
  },
  {
    key: "discord",
    name: "Discord",
    description: "Channel navigation, grouped conversation rows and charcoal community panels.",
    variant: "modern",
    layout: "channels",
    roomKicker: "YAARZO COMMUNITY SERVER",
    membersTitle: "Server members",
    composerLabel: "Message the channel",
    accent: "#5865f2",
    gradient: "linear-gradient(135deg, #5865f2, #404eed)",
  },
  {
    key: "yahoo_messenger",
    name: "Yahoo Messenger",
    description:
      "Beveled messenger chrome, framed contacts and nostalgic violet conversation windows.",
    variant: "classic",
    layout: "messenger",
    roomKicker: "YAARZO MESSENGER Â· CLASSIC",
    membersTitle: "Messenger list",
    composerLabel: "Type an instant message",
    accent: "#9b20bd",
    gradient: "linear-gradient(135deg, #7b0099, #c200a0 60%, #ff9100)",
  },
  {
    key: "whatsapp",
    name: "WhatsApp",
    description: "A room list, paired conversation bubbles and a calm green messaging workspace.",
    variant: "modern",
    layout: "conversation",
    roomKicker: "COMMUNITY CONVERSATION",
    membersTitle: "Contacts",
    composerLabel: "Write a message",
    accent: "#25d366",
    gradient: "linear-gradient(135deg, #25d366, #128c7e)",
  },
  {
    key: "cyber_neon",
    name: "Cyber Neon",
    description: "Angular neon consoles, luminous data rails and a futuristic message grid.",
    variant: "modern",
    layout: "neon",
    roomKicker: "NEON NODE // LIVE CHANNEL",
    membersTitle: "Connected nodes",
    composerLabel: "Transmit to the room",
    accent: "#22d3ee",
    gradient: "linear-gradient(135deg, #22d3ee, #a855f7 60%, #ec4899)",
  },
  {
    key: "minimal_modern",
    name: "Minimal Modern",
    description: "An icon rail, generous whitespace and quiet borderless conversation typography.",
    variant: "square",
    layout: "minimal",
    roomKicker: "CONVERSATION",
    membersTitle: "People",
    composerLabel: "Write a reply",
    accent: "#64748b",
    gradient: "linear-gradient(135deg, #111827, #94a3b8)",
  },
  {
    key: "vip_gold",
    name: "VIP Gold",
    description: "A refined lounge with serif headings, gold rules and tailored member cards.",
    variant: "classic",
    layout: "luxury",
    roomKicker: "YAARZO SIGNATURE LOUNGE",
    membersTitle: "Lounge guests",
    composerLabel: "Address the lounge",
    accent: "#d4af37",
    gradient: "linear-gradient(135deg, #d4af37, #f5e08c 50%, #d4af37)",
  },
  {
    key: "gaming_arena",
    name: "Gaming Arena",
    description: "Competitive lobby controls, squad cards and a bold angular arena scoreboard.",
    variant: "modern",
    layout: "arena",
    roomKicker: "ARENA LOBBY // LIVE",
    membersTitle: "Squad roster",
    composerLabel: "Call out to the squad",
    accent: "#a855f7",
    gradient: "linear-gradient(135deg, #22d3ee, #a855f7 48%, #ec4899)",
  },
  {
    key: "gta_city_nights",
    name: "GTA City Nights",
    description: "Original sunset streets, drifting neon cars and a cinematic city crew lounge.",
    variant: "modern",
    layout: "city",
    roomKicker: "AFTER HOURS Â· CITY CREW",
    membersTitle: "City crew",
    composerLabel: "Send a dispatch to the city",
    accent: "#ffbb38",
    gradient: "linear-gradient(135deg, #ffbb38, #ff713e 48%, #ed408d)",
  },
  {
    key: "haunted_nights",
    name: "Haunted Nights",
    description: "An original haunted mansion, crimson eyes and candlelit midnight conversations.",
    variant: "classic",
    layout: "haunted",
    roomKicker: "MIDNIGHT Â· THE HAUNTED HALL",
    membersTitle: "Night visitors",
    composerLabel: "Whisper into the night",
    accent: "#f25768",
    gradient: "linear-gradient(135deg, #681f39, #b52f46 48%, #f25768)",
  },
];

export function getChatTheme(theme: ChatThemeKey): ChatThemeDefinition {
  return CHAT_THEMES.find((item) => item.key === theme) ?? CHAT_THEMES[0]!;
}
