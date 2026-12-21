import { createServerFn } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { endpointSchema } from "./contracts";
import { requireConfigurationAdmin } from "./configuration.server";
import { validateEndpoint } from "./validation.server";

/** Read-only diagnostics: no audit/configuration writes to the protected installation. */
export const checkWebSocketSetup = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(endpointSchema)
  .handler(async ({ context, data }) => {
    setResponseHeader("Cache-Control", "private, no-store");
    await requireConfigurationAdmin(context.supabase);
    return validateEndpoint(data);
  });
