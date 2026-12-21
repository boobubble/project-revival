import { z } from "zod";
export const firstAdminAccountSchema = z
  .object({
    name: z.string().trim().min(2).max(40),
    email: z.email().max(254),
    password: z.string().min(12).max(128),
    confirmation: z.string().min(12).max(128),
  })
  .refine((v) => v.password === v.confirmation, {
    message: "Passwords must match.",
    path: ["confirmation"],
  });
export function authorizeInitialOwner(input: {
  mode: string | undefined;
  userId: string;
  ownerId: string | undefined;
  confirmed: boolean;
}) {
  if (input.mode !== "independent" || !input.ownerId || input.userId !== input.ownerId)
    throw new Error(
      "Only the installation owner authorized in private hosting settings can create the first administrator.",
    );
  if (!input.confirmed)
    throw new Error("Confirm your email and sign in before completing administrator setup.");
}
