import { createServerFn } from "@tanstack/react-start";
import { publicRuntime } from "./configuration.server";
export const getPublicSystemRuntime = createServerFn({ method: "GET" }).handler(async () =>
  publicRuntime(),
);
