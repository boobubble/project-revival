import { createFileRoute, notFound, redirect } from "@tanstack/react-router";

// Keep the original development URL as an alias, without loading the diagnostic twice.
export const Route = createFileRoute("/dev/secure-auth-test")({
  beforeLoad: () => {
    if (!import.meta.env.DEV) throw notFound();
    throw redirect({ to: "/chatroom/dev/secure-auth-test", replace: true, statusCode: 301 });
  },
});
