import {
  Building2,
  CarFront,
  Castle,
  Ghost,
  Gamepad2,
  Gauge,
  Headset,
  Helicopter,
  MessageCircle,
  Phone,
  Radio,
  ShieldCheck,
  type LucideIcon,
} from "lucide-react";
import { useChatTheme } from "./chat-theme-context";
import type { ChatThemeKey } from "@/lib/chat-themes";

// Each original shell has a different silhouette; the inner glyph keeps the action readable.
const SHELLS: Record<ChatThemeKey, string> = {
  boobubble_default_chat: "M16 2C4 0 0 10 3 20c2 8 13 13 22 8 8-5 7-17 0-23Z",
  discord: "M8 3h16l6 9-3 15-11 3L5 27 2 12Z",
  yahoo_messenger: "M5 3h22v23H13l-7 4v-4H3V5Z",
  whatsapp: "M16 2a14 14 0 0 1 0 28H4l2-6A14 14 0 0 1 16 2Z",
  cyber_neon: "M8 2h16l6 6v16l-6 6H8l-6-6V8Z",
  minimal_modern: "M9 3h14a6 6 0 0 1 6 6v14a6 6 0 0 1-6 6H9a6 6 0 0 1-6-6V9a6 6 0 0 1 6-6Z",
  vip_gold: "M16 1 30 9v14l-14 8L2 23V9Z",
  gaming_arena: "M7 2h23v22l-5 6H2V8Z",
  gta_city_nights: "M8 3h22l-5 26H2Z",
  haunted_nights: "M16 1 29 8v14l-5 6-8 3-8-3-5-6V8Z",
};

function themedGlyph(
  theme: ChatThemeKey,
  purpose: string | undefined,
  fallback: LucideIcon,
): LucideIcon {
  if (theme === "gta_city_nights") {
    if (purpose === "Home") return Building2;
    if (purpose === "Chatrooms") return CarFront;
    if (purpose === "Trending") return Gauge;
    if (purpose === "Live Arena") return Helicopter;
    if (purpose === "Games") return Gamepad2;
  }
  if (theme === "haunted_nights") {
    if (purpose === "Home") return Castle;
    if (purpose === "Chatrooms") return Ghost;
    if (purpose === "Live Arena") return Radio;
  }
  if (theme === "discord" && purpose === "Chatrooms") return Headset;
  if (theme === "whatsapp" && purpose === "Direct Messages") return Phone;
  if (theme === "yahoo_messenger" && purpose === "Chatrooms") return MessageCircle;
  if (theme === "vip_gold" && purpose === "XP & Activity") return ShieldCheck;
  if (theme === "gaming_arena" && purpose === "Games") return Gamepad2;
  return fallback;
}

export function ChatActionIcon({
  icon,
  purpose,
  className = "",
}: {
  icon: LucideIcon;
  purpose?: string;
  className?: string;
}) {
  const { theme } = useChatTheme();
  const Glyph = themedGlyph(theme, purpose, icon);
  return (
    <span className={`chat-action-icon ${className}`} data-icon-theme={theme} aria-hidden="true">
      <svg className="chat-action-shell" viewBox="0 0 32 32" focusable="false" aria-hidden="true">
        <path className="chat-action-surface" d={SHELLS[theme]} />
        <path
          className="chat-action-reflection"
          d="M7 10Q16 3 26 9M7 12l6-3"
          fill="none"
          strokeLinecap="round"
        />
      </svg>
      <Glyph className="chat-action-glyph" focusable="false" aria-hidden="true" />
    </span>
  );
}
