import { z } from "zod";
export const dashboardVisibilitySchema = z.object({
  group: z.boolean(),
  radio: z.boolean(),
  competition: z.boolean(),
  highlights: z.boolean(),
  community: z.boolean(),
});
export const dashboardVisibilityChanges = dashboardVisibilitySchema
  .pick({
    group: true,
    competition: true,
    highlights: true,
    community: true,
  })
  .partial()
  .strict()
  .refine((v) => Object.keys(v).length > 0, "Choose a section.");
export type DashboardVisibility = z.infer<typeof dashboardVisibilitySchema>;
export const defaultDashboardVisibility: DashboardVisibility = {
  group: true,
  radio: true,
  competition: true,
  highlights: true,
  community: true,
};
export function dashboardWidgetVisible(section: string, visibility: DashboardVisibility) {
  if (section === "find-friends") return visibility.group;
  if (section === "live-arena") return visibility.competition;
  if (section === "communities") return visibility.community;
  if (section === "wallet" || section === "trending") return visibility.highlights;
  return true;
}
