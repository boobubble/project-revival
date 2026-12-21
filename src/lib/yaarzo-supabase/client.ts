// App-owned entry point for the browser Supabase client.
// The build aliases this module to src/lib/system/application-client.ts (see vite.config.ts);
// this re-export keeps typecheck and tests on the same adapter.
export { supabase } from "@/lib/system/application-client";
