import { z } from "zod";

const uuid = z.string().uuid();
const entryAmount = z.number().int().min(0).max(10000);
const placeAmount = z.number().int().min(0).max(100000);

/** Proposal 08 settings. The database, not this DTO, decides whether a save is allowed. */
export const competitionRewardSettingsSchema = z
  .object({
    entryType: z.enum(["text", "poetry"]),
    resultMode: z.enum(["votes", "manual"]),
    rules: z.string().max(2000),
    maxParticipants: z.number().int().min(1).max(100000).nullable(),
    winnerCount: z.number().int().min(1).max(3),
    entryXp: entryAmount,
    firstXp: placeAmount,
    secondXp: placeAmount,
    thirdXp: placeAmount,
    likesMissionXp: entryAmount,
    featured: z.boolean(),
  })
  .strict()
  .superRefine((settings, context) => {
    if (settings.firstXp < settings.secondXp || settings.secondXp < settings.thirdXp)
      context.addIssue({
        code: "custom",
        message:
          "First place must earn at least as much as second, and second at least as much as third.",
      });
  });

export type CompetitionRewardSettings = z.infer<typeof competitionRewardSettingsSchema>;

/** Documented Proposal 08 defaults, used only to draft a new admin configuration. */
export const DEFAULT_COMPETITION_REWARDS: CompetitionRewardSettings = {
  entryType: "text",
  resultMode: "votes",
  rules: "",
  maxParticipants: null,
  winnerCount: 3,
  entryXp: 250,
  firstXp: 5000,
  secondXp: 3000,
  thirdXp: 2000,
  likesMissionXp: 300,
  featured: false,
};

export const configureCompetitionRewardsSchema = z.object({
  competitionId: uuid,
  settings: competitionRewardSettingsSchema,
});

export const finalizeCompetitionSchema = z
  .object({
    competitionId: uuid,
    first: uuid,
    second: uuid.nullable(),
    third: uuid.nullable(),
  })
  .superRefine((picks, context) => {
    if (!picks.second && picks.third)
      context.addIssue({ code: "custom", message: "Choose second place before third place." });
    const ids = [picks.first, picks.second, picks.third].filter((id) => id !== null);
    if (new Set(ids).size !== ids.length)
      context.addIssue({ code: "custom", message: "Choose a different entry for each place." });
  });

export type ConfigureCompetitionRewardsInput = z.infer<typeof configureCompetitionRewardsSchema>;
export type FinalizeCompetitionInput = z.infer<typeof finalizeCompetitionSchema>;
