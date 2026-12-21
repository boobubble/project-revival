import type { JSX, SVGProps } from "react";
import type { ChatThemeKey } from "@/lib/chat-themes";

type IconProps = SVGProps<SVGSVGElement>;

function BooBubble(props: IconProps) {
  return (
    <svg viewBox="0 0 32 32" fill="none" {...props}>
      <path
        d="M7 7.5A4.5 4.5 0 0 1 11.5 3h9A4.5 4.5 0 0 1 25 7.5v10a4.5 4.5 0 0 1-4.5 4.5h-5.2L9 27v-5.7a4.5 4.5 0 0 1-2-3.8v-10Z"
        fill="currentColor"
        opacity=".18"
      />
      <path
        d="M7 7.5A4.5 4.5 0 0 1 11.5 3h9A4.5 4.5 0 0 1 25 7.5v10a4.5 4.5 0 0 1-4.5 4.5h-5.2L9 27v-5.7a4.5 4.5 0 0 1-2-3.8v-10Z"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <circle cx="13" cy="13" r="1.25" fill="currentColor" />
      <circle cx="19" cy="13" r="1.25" fill="currentColor" />
      <path
        d="M13 17c1.7 1.7 4.3 1.7 6 0"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  );
}

function DiscordCommunity(props: IconProps) {
  return (
    <svg viewBox="0 0 32 32" fill="none" {...props}>
      <path
        d="M8.2 8.5c5.2-2.5 10.4-2.5 15.6 0l3 12.1c-2.2 2-4.1 3-6 3.4l-1.3-2.2c.9-.3 1.7-.7 2.4-1.2-3.9 1.8-7.9 1.8-11.8 0 .7.5 1.5.9 2.4 1.2l-1.3 2.2c-1.9-.4-3.8-1.4-6-3.4l3-12.1Z"
        fill="currentColor"
        opacity=".16"
      />
      <path
        d="M8.2 8.5c5.2-2.5 10.4-2.5 15.6 0l3 12.1c-2.2 2-4.1 3-6 3.4l-1.3-2.2c.9-.3 1.7-.7 2.4-1.2-3.9 1.8-7.9 1.8-11.8 0 .7.5 1.5.9 2.4 1.2l-1.3 2.2c-1.9-.4-3.8-1.4-6-3.4l3-12.1Z"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <path
        d="M11.5 14.2h.1m8.8 0h.1"
        stroke="currentColor"
        strokeWidth="3.3"
        strokeLinecap="round"
      />
      <path
        d="M12.5 18.5c2.2 1.5 4.8 1.5 7 0"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

function YahooMessenger(props: IconProps) {
  return (
    <svg viewBox="0 0 32 32" fill="none" {...props}>
      <path
        d="M5 6.5A3.5 3.5 0 0 1 8.5 3h15A3.5 3.5 0 0 1 27 6.5v12a3.5 3.5 0 0 1-3.5 3.5h-8L8 27v-5.2a3.5 3.5 0 0 1-3-3.3v-12Z"
        fill="currentColor"
        opacity=".16"
      />
      <path
        d="M5 6.5A3.5 3.5 0 0 1 8.5 3h15A3.5 3.5 0 0 1 27 6.5v12a3.5 3.5 0 0 1-3.5 3.5h-8L8 27v-5.2a3.5 3.5 0 0 1-3-3.3v-12Z"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
      <text
        x="8"
        y="17.5"
        fill="currentColor"
        fontFamily="Arial,sans-serif"
        fontSize="12"
        fontWeight="800"
        fontStyle="italic"
      >
        Y!
      </text>
    </svg>
  );
}

function WhatsAppChat(props: IconProps) {
  return (
    <svg viewBox="0 0 32 32" fill="none" {...props}>
      <path
        d="M16 3.5a12.2 12.2 0 0 0-10.4 18.6L4 28l6.1-1.6A12.2 12.2 0 1 0 16 3.5Z"
        fill="currentColor"
        opacity=".14"
      />
      <path
        d="M16 3.5a12.2 12.2 0 0 0-10.4 18.6L4 28l6.1-1.6A12.2 12.2 0 1 0 16 3.5Z"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <path
        d="M12.1 10.3c.5-.5 1.2-.3 1.5.2l1.3 2.2c.3.5.1 1-.3 1.4l-.8.7c1 1.9 2.3 3.1 4.3 4.1l.7-.9c.4-.4.9-.5 1.4-.2l2 1.2c.6.4.7 1.1.3 1.6-.8 1-1.9 1.5-3.1 1.3-4.4-.7-8.8-5.1-9.4-9.4-.2-.9.6-1.8 2.1-2.2Z"
        fill="currentColor"
      />
    </svg>
  );
}

function CyberNeon(props: IconProps) {
  return (
    <svg viewBox="0 0 32 32" fill="none" {...props}>
      <path d="M6 7.5 16 3l10 4.5v10L16 27l-10-9.5v-10Z" fill="currentColor" opacity=".12" />
      <path
        d="M6 7.5 16 3l10 4.5v10L16 27l-10-9.5v-10Z"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <path d="m17.5 8-6 8h4l-1 6 6-9h-4l1-5Z" fill="currentColor" />
      <circle cx="25.5" cy="6.5" r="2" fill="currentColor" />
    </svg>
  );
}

function MinimalModern(props: IconProps) {
  return (
    <svg viewBox="0 0 32 32" fill="none" {...props}>
      <path
        d="M6 7.5A3.5 3.5 0 0 1 9.5 4h13A3.5 3.5 0 0 1 26 7.5v10a3.5 3.5 0 0 1-3.5 3.5H14l-6 5v-5.4a3.5 3.5 0 0 1-2-3.1v-10Z"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
      <path d="M11 11h10m-10 4h6" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
    </svg>
  );
}

function VipGold(props: IconProps) {
  return (
    <svg viewBox="0 0 32 32" fill="none" {...props}>
      <path d="m5 10 6.5 5L16 5l4.5 10L27 10l-2.5 13h-17L5 10Z" fill="currentColor" opacity=".2" />
      <path
        d="m5 10 6.5 5L16 5l4.5 10L27 10l-2.5 13h-17L5 10Z"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <path
        d="M7.5 26h17M11.5 19h9"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      <circle cx="5" cy="9" r="1.5" fill="currentColor" />
      <circle cx="16" cy="4" r="1.5" fill="currentColor" />
      <circle cx="27" cy="9" r="1.5" fill="currentColor" />
    </svg>
  );
}

function GamingArena(props: IconProps) {
  return (
    <svg viewBox="0 0 32 32" fill="none" {...props}>
      <path
        d="M9.2 10h13.6c2.1 0 3.9 1.6 4.2 3.7l1 6.6c.3 2-2 3.1-3.4 1.8L21 20H11l-3.6 2.1C6 23.4 3.7 22.3 4 20.3l1-6.6A4.2 4.2 0 0 1 9.2 10Z"
        fill="currentColor"
        opacity=".16"
      />
      <path
        d="M9.2 10h13.6c2.1 0 3.9 1.6 4.2 3.7l1 6.6c.3 2-2 3.1-3.4 1.8L21 20H11l-3.6 2.1C6 23.4 3.7 22.3 4 20.3l1-6.6A4.2 4.2 0 0 1 9.2 10Z"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <path
        d="M10 13.5v5m-2.5-2.5h5"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      <circle cx="20.5" cy="14.5" r="1.2" fill="currentColor" />
      <circle cx="23.5" cy="17" r="1.2" fill="currentColor" />
      <path
        d="m25 5 .8 1.8 1.9.2-1.4 1.2.4 1.9L25 9.2l-1.7.9.4-1.9-1.4-1.2 1.9-.2L25 5Z"
        fill="currentColor"
      />
    </svg>
  );
}

function CityNights(props: IconProps) {
  return (
    <svg viewBox="0 0 32 32" fill="none" {...props}>
      <path d="M3 21h26l-2-7-5-1-4-5h-7l-4 5-3 1-1 7Z" fill="currentColor" opacity=".18" />
      <path
        d="M3 21h26l-2-7-5-1-4-5h-7l-4 5-3 1-1 7Zm5-8h14M12 9l-2 4m8-4 3 4"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
      <circle cx="8" cy="23" r="3" fill="currentColor" />
      <circle cx="24" cy="23" r="3" fill="currentColor" />
      <path d="M5 17h4m14 0h4M23 4h5M25.5 1.5v5" stroke="currentColor" strokeWidth="1.7" />
    </svg>
  );
}

function HauntedNights(props: IconProps) {
  return (
    <svg viewBox="0 0 32 32" fill="none" {...props}>
      <path d="M16 3C3 3 2 21 9 23v5h14v-5C30 21 29 3 16 3Z" fill="currentColor" opacity=".16" />
      <path
        d="M16 3C3 3 2 21 9 23v5h14v-5C30 21 29 3 16 3ZM12 24v4m4-4v4m4-4v4"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
      <path
        className="theme-skull-eyes"
        d="m8 13 5 2-1 4-4-1v-5Zm16 0-5 2 1 4 4-1v-5Z"
        fill="currentColor"
      />
      <path d="m16 18-2 4h4l-2-4Z" fill="currentColor" />
    </svg>
  );
}

const ICONS: Record<ChatThemeKey, (props: IconProps) => JSX.Element> = {
  boobubble_default_chat: BooBubble,
  discord: DiscordCommunity,
  yahoo_messenger: YahooMessenger,
  whatsapp: WhatsAppChat,
  cyber_neon: CyberNeon,
  minimal_modern: MinimalModern,
  vip_gold: VipGold,
  gaming_arena: GamingArena,
  gta_city_nights: CityNights,
  haunted_nights: HauntedNights,
};

export function ChatThemeIcon({
  theme,
  label,
  className,
  iconClassName,
  style,
  ...props
}: IconProps & { theme: ChatThemeKey; label?: string; iconClassName?: string }) {
  const Icon = ICONS[theme];
  return (
    <span
      className={`chat-theme-identity ${className ?? ""}`}
      data-chat-theme-icon={theme}
      style={style}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <Icon className={iconClassName} focusable="false" aria-hidden="true" {...props} />
    </span>
  );
}
