import { z } from "zod";

export const nicknameSchema = z.string().trim()
  .min(2, "Use at least 2 characters for your nickname.")
  .max(40, "Use no more than 40 characters for your nickname.");