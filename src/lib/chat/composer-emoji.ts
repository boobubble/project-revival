export const COMPOSER_EMOJI = [
  "😀",
  "😂",
  "🥰",
  "😎",
  "🤔",
  "😢",
  "😡",
  "👍",
  "👎",
  "👏",
  "🙌",
  "💪",
  "❤️",
  "🔥",
  "⭐",
  "🎉",
  "✨",
  "💯",
  "🙏",
  "🤝",
  "👀",
  "💀",
  "🫡",
  "☕",
  "🍕",
  "🎵",
  "📸",
  "💡",
  "🚀",
  "🎮",
  "📱",
  "💻",
  "🎯",
  "🏆",
  "💎",
] as const;
export function insertComposerEmoji(text: string, emoji: string, start: number, end: number) {
  const from = Math.max(0, Math.min(text.length, start));
  const to = Math.max(from, Math.min(text.length, end));
  const next = text.slice(0, from) + emoji + text.slice(to);
  if (next.length > 2000) return { text, cursor: from, inserted: false };
  return { text: next, cursor: from + emoji.length, inserted: true };
}
