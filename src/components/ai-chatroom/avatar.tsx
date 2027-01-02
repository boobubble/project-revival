import { avatarInitials } from "@/lib/ai-chatroom/contracts";
/** Distinct procedural avatar, not a photograph of a real person. No remote media or generated images. */
export function AiMemberAvatar({ name }: { name: string }) {
  const hash = [...name].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 7);
  return (
    <svg
      viewBox="0 0 48 48"
      role="img"
      aria-label={`${name} · AI-operated avatar`}
      className="size-full text-primary"
    >
      <rect width="48" height="48" rx="24" fill="currentColor" opacity=".12" />
      {Array.from({ length: 8 }, (_, i) => (
        <circle
          key={i}
          cx={5 + ((hash >>> (i * 3)) % 38)}
          cy={5 + ((hash >>> (i * 2)) % 38)}
          r={2 + (i % 3)}
          fill="currentColor"
          opacity={0.12 + (i % 3) * 0.08}
        />
      ))}
      <circle cx="24" cy="24" r="15" fill="var(--background)" opacity=".85" />
      <text x="24" y="29" textAnchor="middle" fontSize="13" fontWeight="700" fill="currentColor">
        {avatarInitials(name)}
      </text>
      <path
        d={`M6 24 A18 18 0 ${hash % 2} 1 42 24`}
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeDasharray={`${3 + (hash % 9)} 4`}
      />
    </svg>
  );
}
