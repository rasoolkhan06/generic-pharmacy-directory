import { createClient } from "@supabase/supabase-js";
import { env } from "@/lib/env";

/**
 * A client with no session, for public reads inside "use cache" functions.
 * It never touches cookies, so cached results are the same for every visitor (RLS as anon).
 */
export function publicClient() {
  return createClient(env.supabaseUrl, env.supabaseKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}
