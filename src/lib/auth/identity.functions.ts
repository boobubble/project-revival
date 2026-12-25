import { createServerFn } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";
import { loginSchema, usernameSchema } from "./identity";

export const checkUsername = createServerFn({ method: "POST" })
  .inputValidator((value: unknown) => usernameSchema.parse(value))
  .handler(async ({ data }) => {
    setResponseHeader("Cache-Control", "private, no-store");
    const { usernameAvailability } = await import("./identity.server");
    return usernameAvailability(data);
  });
export const signInUsername = createServerFn({ method: "POST" })
  .inputValidator((value: unknown) => loginSchema.parse(value))
  .handler(async ({ data }) => {
    setResponseHeader("Cache-Control", "private, no-store");
    const { usernameLogin } = await import("./identity.server");
    return usernameLogin(data);
  });
