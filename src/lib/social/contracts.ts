import { z } from "zod";

export const sections = [
  "home",
  "feed",
  "trending",
  "find-friends",
  "friend-requests",
  "profile",
  "poetry",
  "competitions",
  "confessions",
  "live-arena",
  "leaderboard",
  "notifications",
  "wallet",
  "communities",
] as const;
export type SocialSection = (typeof sections)[number];
export const sectionLabels: Record<SocialSection, string> = {
  home: "Home",
  feed: "Feed",
  trending: "Trending",
  "find-friends": "Find Friends",
  "friend-requests": "Friend Requests",
  profile: "My Profile",
  poetry: "Poetry / Shayari",
  competitions: "Competitions",
  confessions: "Confessions",
  "live-arena": "Live Arena",
  leaderboard: "Leaderboard",
  notifications: "Notifications",
  wallet: "XP & Activity",
  communities: "Communities",
};
export const entryKinds = [
  "post",
  "poem",
  "confession",
  "competition",
  "community",
  "live",
  "announcement",
] as const;
export type EntryKind = (typeof entryKinds)[number];
export const entrySchema = z.object({
  id: z.string().uuid(),
  kind: z.enum(entryKinds),
  title: z.string(),
  body: z.string(),
  authorId: z.string().uuid().nullable(),
  authorName: z.string(),
  createdAt: z.string(),
  status: z.enum(["draft", "pending", "published", "closed"]),
  category: z.string(),
  language: z.string(),
  communityId: z.string().uuid().nullable(),
  likes: z.number().int().nonnegative(),
  comments: z.number().int().nonnegative(),
  votes: z.number().int().nonnegative(),
  liked: z.boolean(),
  bookmarked: z.boolean(),
  member: z.boolean(),
  voted: z.boolean(),
  startsAt: z.string().nullable(),
  endsAt: z.string().nullable(),
  winnerId: z.string().uuid().nullable(),
  reward: z.number().int().nonnegative().optional(),
  parentId: z.string().uuid().nullable(),
  imagePath: z.string().nullable(),
  // Older social_entry_dto versions omit this field. Keep their entries readable
  // while preserving the selected background when the RPC supports it.
  backgroundId: z.string().max(80).nullable().optional().default(null),
  owned: z.boolean().default(false),
});
export type SocialEntry = z.infer<typeof entrySchema>;
export const profileSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  username: z.string().nullable(),
  bio: z.string().nullable(),
  avatarUrl: z.string().nullable(),
  coverUrl: z.string().nullable().optional(),
  gender: z.string().nullable(),
  friendship: z.enum(["none", "incoming", "outgoing", "friends"]),
  xp: z.number().int().nonnegative(),
  // Period leaderboards rank period XP; levels always use the lifetime total.
  totalXp: z.number().int().nonnegative().nullable().optional(),
  trendingScore: z.number().nonnegative().default(0),
});
export type SocialProfile = z.infer<typeof profileSchema>;
export const commentSchema = z.object({
  id: z.string().uuid(),
  entryId: z.string().uuid(),
  parentId: z.string().uuid().nullable(),
  authorId: z.string().uuid(),
  authorName: z.string(),
  body: z.string(),
  createdAt: z.string(),
});
export const notificationSchema = z.object({
  id: z.string().uuid(),
  title: z.string(),
  body: z.string(),
  link: z.string().nullable(),
  readAt: z.string().nullable(),
  createdAt: z.string(),
});
export const transactionSchema = z.object({
  id: z.string().uuid(),
  amount: z.number().int(),
  currency: z.literal("xp"),
  reason: z.string(),
  createdAt: z.string(),
  userId: z.string().uuid(),
});
export const communityMemberSchema = z.object({
  userId: z.string().uuid(),
  name: z.string(),
  role: z.enum(["owner", "moderator", "member"]),
});
export const pageSchema = z.object({
  ready: z.boolean(),
  message: z.string().nullable(),
  entries: z.array(entrySchema),
  profiles: z.array(profileSchema),
  comments: z.array(commentSchema),
  notifications: z.array(notificationSchema),
  transactions: z.array(transactionSchema),
  stats: z.record(z.string(), z.number()),
  hasMore: z.boolean(),
  xp: z.number().int(),
  preferences: z.record(z.string(), z.boolean()),
  admin: z.boolean(),
  members: z.array(communityMemberSchema).default([]),
  topics: z
    .array(
      z.object({
        name: z.string(),
        posts: z.number().int().nonnegative(),
        score: z.number().nonnegative(),
      }),
    )
    .default([]),
});
/**
 * Theme preferences are owned by the dedicated theme service and are stored as
 * string values in social_preferences.settings. Keep them out of the boolean-only
 * Social preferences DTO; all other preference keys remain strictly boolean.
 */
export function normalizeSocialPageDto(value: unknown): unknown {
  if (value === null || typeof value !== "object" || Array.isArray(value)) return value;
  const page = value as Record<string, unknown>;
  const preferences = page["preferences"];
  if (preferences === null || typeof preferences !== "object" || Array.isArray(preferences))
    return value;
  const socialPreferences = Object.fromEntries(
    Object.entries(preferences).filter(
      ([key]) =>
        key !== "yaarzo_chatroom_theme" && !/^yaarzo_theme(?:_|$)/.test(key),
    ),
  );
  return { ...page, preferences: socialPreferences };
}
export type SocialPage = z.infer<typeof pageSchema>;
export const badgeIds = [
  "first-entry",
  "rising-creator",
  "poetry-master",
  "competition-champion",
  "three-time-winner",
  "seven-day-streak",
  "community-favourite",
] as const;
/** Proposal 08 contract (`social_competition_progress`). Null in the app until it is applied. */
export const competitionProgressSchema = z.object({
  participated: z.array(z.string().uuid()),
  participations: z.number().int().nonnegative(),
  wins: z.number().int().nonnegative(),
  streak: z.number().int().nonnegative(),
  bestStreak: z.number().int().nonnegative(),
  badges: z.array(z.object({ badge: z.enum(badgeIds), earnedAt: z.string() })),
  missions: z.object({
    entry: z.boolean(),
    threeEntries: z.number().int().min(0).max(3),
    likes10: z.boolean(),
    firstWin: z.boolean(),
  }),
  settings: z.array(
    z.object({
      competitionId: z.string().uuid(),
      entryType: z.enum(["text", "poetry"]),
      resultMode: z.enum(["votes", "manual"]),
      rules: z.string(),
      maxParticipants: z.number().int().positive().nullable(),
      winnerCount: z.number().int().min(1).max(3),
      entryXp: z.number().int().nonnegative(),
      firstXp: z.number().int().nonnegative(),
      secondXp: z.number().int().nonnegative(),
      thirdXp: z.number().int().nonnegative(),
      likesMissionXp: z.number().int().nonnegative(),
      featured: z.boolean(),
      participants: z.number().int().nonnegative(),
    }),
  ),
  results: z.array(
    z.object({
      competitionId: z.string().uuid(),
      place: z.number().int().min(1).max(3),
      submissionId: z.string().uuid(),
      userId: z.string().uuid(),
      name: z.string().nullable(),
      xp: z.number().int().nonnegative(),
      method: z.enum(["votes", "manual"]),
    }),
  ),
});
export type CompetitionProgress = z.infer<typeof competitionProgressSchema>;
export function emptyPage(message: string | null = null): SocialPage {
  return {
    ready: false,
    message,
    entries: [],
    profiles: [],
    comments: [],
    notifications: [],
    transactions: [],
    stats: {},
    hasMore: false,
    xp: 0,
    preferences: {},
    admin: false,
    members: [],
    topics: [],
  };
}
export const pageInputSchema = z.object({
  section: z.string().min(1).max(60),
  search: z.string().trim().max(100).default(""),
  page: z.number().int().min(0).max(10000).default(0),
  filter: z.string().max(40).default("all"),
  entryId: z.string().uuid().optional(),
  period: z.enum(["all", "month", "week"]).default("all"),
  admin: z.boolean().default(false),
});
export type PageInput = z.infer<typeof pageInputSchema>;
const uuid = z.string().uuid();
const text = z.string().trim().min(1).max(5000);
export const actions = [
  "create",
  "edit",
  "delete",
  "like",
  "bookmark",
  "comment",
  "delete-comment",
  "report",
  "friend-request",
  "friend-accept",
  "friend-reject",
  "friend-cancel",
  "friend-remove",
  "join",
  "leave",
  "submit",
  "vote",
  "mark-read",
  "preferences",
  "publish",
  "close",
  "calculate-results",
  "adjust-xp",
  "announce",
  "configure",
  "member-role",
  "remove-member",
  "transfer-community",
] as const;
export const actionSchema = z
  .object({
    action: z.enum(actions),
    id: uuid.optional(),
    kind: z.enum(entryKinds).optional(),
    title: z.string().trim().max(160).optional(),
    body: text.optional(),
    category: z.string().trim().max(40).optional(),
    language: z.string().trim().max(40).optional(),
    parentId: uuid.optional(),
    communityId: uuid.optional(),
    targetUserId: uuid.optional(),
    amount: z.number().int().min(-1000000).max(1000000).optional(),
    reason: z.string().trim().min(3).max(500).optional(),
    requestId: uuid,
    startsAt: z.iso.datetime().optional(),
    endsAt: z.iso.datetime().optional(),
    preferences: z.record(z.string(), z.boolean()).optional(),
    imagePath: z.string().max(300).optional(),
    backgroundId: z
      .string()
      .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
      .max(80)
      .nullable()
      .optional(),
    role: z.enum(["moderator", "member"]).optional(),
  })
  .strict()
  .superRefine((d, ctx) => {
    const issue = (m: string) => ctx.addIssue({ code: "custom", message: m });
    if (["create", "edit", "submit", "comment", "announce"].includes(d.action) && !d.body)
      issue("Enter the content before saving.");
    if (d.action === "create" && !d.kind) issue("Choose a content type.");
    if (
      !["create", "announce", "preferences", "configure", "adjust-xp", "friend-request"].includes(
        d.action,
      ) &&
      !d.id
    )
      issue("Select the record to change.");
    if (["friend-request", "adjust-xp"].includes(d.action) && !d.targetUserId)
      issue("Choose a user.");
    if (d.action === "adjust-xp" && (!d.amount || !d.reason))
      issue("A nonzero adjustment and reason are required.");
    if (d.action === "report" && !d.reason) issue("Enter a reason for the report.");
    if (
      ["member-role", "remove-member", "transfer-community"].includes(d.action) &&
      !d.targetUserId
    )
      issue("Choose a community member.");
    if (d.action === "member-role" && !d.role) issue("Choose a community role.");
    if (d.action === "create" && d.kind === "competition" && (!d.startsAt || !d.endsAt))
      issue("Competition opening and closing times are required.");
    if (["preferences", "configure"].includes(d.action)) {
      const allowed =
        d.action === "configure"
          ? ["feed", "poetry", "confessions", "competitions", "communities", "live", "maintenance"]
          : ["friend_requests", "messages", "feed", "competitions", "announcements"];
      if (!d.preferences || Object.keys(d.preferences).some((key) => !allowed.includes(key)))
        issue("Choose valid settings.");
    }
    if (d.startsAt && d.endsAt && Date.parse(d.endsAt) <= Date.parse(d.startsAt))
      issue("The closing time must follow the opening time.");
    if (d.imagePath && !/^u\/[0-9a-f-]{36}\/[0-9a-f-]{36}\.(png|jpg|webp|gif)$/.test(d.imagePath))
      issue("Invalid image path.");
  });
export type SocialAction = z.infer<typeof actionSchema>;
export const adminOnlyActions = new Set<SocialAction["action"]>([
  "publish",
  "close",
  "calculate-results",
  "adjust-xp",
  "announce",
  "configure",
]);
export function canPerformAction(action: SocialAction["action"], admin: boolean) {
  return !adminOnlyActions.has(action) || admin;
}
export function isMissingContract(error: { code?: string; message: string }) {
  return ["PGRST202", "PGRST205", "42P01", "42883"].includes(error.code ?? "");
}
export function safeInternalLink(link: string | null): string | null {
  return link &&
    link.startsWith("/") &&
    !link.startsWith("//") &&
    !Array.from(link).some((c) => c === "\\" || c.charCodeAt(0) < 32)
    ? link
    : null;
}
export function rankScore(likes: number, comments: number, ageHours: number) {
  return (
    (Math.max(likes, 0) + Math.max(comments, 0) * 2) / Math.pow(Math.max(ageHours, 0) + 2, 1.5)
  );
}
export function canVote(now: number, endsAt: string | null, alreadyVoted: boolean) {
  return !alreadyVoted && endsAt !== null && now < Date.parse(endsAt);
}
