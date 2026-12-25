import { z } from "zod";

export const reservedUsernames = new Set([
  "admin", "administrator", "moderator", "mod", "support", "system", "yaarzo", "root",
  "official", "help", "security", "staff", "everyone", "anonymous", "guest", "null", "undefined",
]);
export const usernameSchema = z.string().trim().min(3, "Use at least 3 characters.")
  .max(20, "Use no more than 20 characters.")
  .regex(/^[A-Za-z0-9_]+$/, "Use only letters, numbers and underscores.")
  .transform((value) => value.toLowerCase())
  .refine((value) => !reservedUsernames.has(value), "This username is reserved.");
export const passwordSchema = z.string().min(6, "Use at least 6 characters for your password.").max(128);
export const registrationSchema = z.object({
  email: z.string().trim().email("Enter a valid email for verification and recovery.").max(254),
  password: passwordSchema,
  displayName: z.string().trim().min(1, "Enter your display name.").max(40),
  username: usernameSchema.optional(),
  gender: z.enum(["male", "female", "other"]).optional(),
});
export const identifierSchema = z.string().trim().min(1).max(254).refine(
  (value) => z.email().safeParse(value).success || /^[A-Za-z0-9_]{3,20}$/.test(value),
  "Enter a valid email or a username (3–20 letters, numbers or underscores).",
);
export const loginSchema = z.object({ identifier: identifierSchema, password: z.string().min(1).max(128) });
