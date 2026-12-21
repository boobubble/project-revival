import {
  Compass,
  Feather,
  Radio,
  Trophy,
  Users,
  Bell,
  CircleUser,
  HeartHandshake,
  Sparkles,
  type LucideIcon,
} from "lucide-react";

const sections: Record<string, { icon: LucideIcon; subtitle: string; label: string }> = {
  home: {
    icon: HeartHandshake,
    label: "YOUR COMMUNITY",
    subtitle: "Good conversations start here.",
  },
  feed: {
    icon: Compass,
    label: "YOUR DAILY CONNECTION",
    subtitle: "A little inspiration. A lot of connection.",
  },
  poetry: { icon: Feather, label: "THE POETRY HUB", subtitle: "Words that bring us closer." },
  "live-arena": { icon: Radio, label: "LIVE ARENA", subtitle: "A stage for your community." },
  competitions: {
    icon: Trophy,
    label: "COMMUNITY SPOTLIGHT",
    subtitle: "Let your creativity take the spotlight.",
  },
  "find-friends": {
    icon: Users,
    label: "MEET YOUR PEOPLE",
    subtitle: "New connections, familiar interests.",
  },
  "friend-requests": {
    icon: HeartHandshake,
    label: "YOUR CONNECTIONS",
    subtitle: "The beginning of a new friendship.",
  },
  communities: {
    icon: Users,
    label: "FIND YOUR CIRCLE",
    subtitle: "A place for every shared passion.",
  },
  notifications: { icon: Bell, label: "STAY CONNECTED", subtitle: "Your community, caught up." },
  profile: { icon: CircleUser, label: "YOUR YAARZO", subtitle: "Your story. Your space." },
  wallet: { icon: Sparkles, label: "XP & ACTIVITY", subtitle: "Every milestone has a story." },
  leaderboard: {
    icon: Trophy,
    label: "COMMUNITY LEADERBOARD",
    subtitle: "Celebrate the people who bring us together.",
  },
};

export function SectionHeading({
  section,
  title,
  admin,
}: {
  section: string;
  title: string;
  admin: boolean;
}) {
  const item = sections[section] ?? {
    icon: Compass,
    label: "YAARZO COMMUNITY",
    subtitle: "Discover something worth connecting over.",
  };
  const Icon = item.icon;
  return (
    <header
      className={`section-heading section-heading-${section} relative mt-4 overflow-hidden rounded-lg border border-border px-5 py-7 sm:px-7 sm:py-9`}
    >
      <div className="relative z-10 max-w-xl">
        <p className="mb-3 flex items-center gap-2 text-[10px] font-bold uppercase text-highlight">
          <span className="h-px w-6 bg-highlight" />
          {admin ? "YAARZO CONTROL CENTER" : item.label}
        </p>
        <h1 className="font-display text-2xl font-bold sm:text-3xl">{title}</h1>
        <p className="mt-3 text-sm text-muted-foreground">
          {admin ? "Your community operations." : item.subtitle}
        </p>
      </div>
      <Icon
        className="pointer-events-none absolute right-3 top-1/2 size-24 -translate-y-1/2 rotate-[-12deg] text-primary/15 sm:right-7 sm:size-32"
        strokeWidth={0.8}
        aria-hidden="true"
      />
    </header>
  );
}
