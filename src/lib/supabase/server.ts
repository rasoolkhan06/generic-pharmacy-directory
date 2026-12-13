import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { env } from "@/lib/env";

/** A client acting as the signed-in visitor (RLS as that user). Request-time only: never inside "use cache". */
export async function serverClient() {
  const cookieStore = await cookies();
  return createServerClient(env.supabaseUrl, env.supabaseKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // Called from a Server Component, where cookies are read-only. The proxy refreshes sessions instead.
        }
      },
    },
  });
}

export type Viewer = { id: string; email: string | null; isAdmin: boolean };

/** The signed-in user, verified against Supabase Auth, or null. */
export async function getViewer(): Promise<Viewer | null> {
  const supabase = await serverClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims?.sub) return null;
  const { data: profile } = await supabase.from("profiles").select("role, email").eq("id", claims.sub).maybeSingle();
  return { id: claims.sub, email: profile?.email ?? (claims.email as string | undefined) ?? null, isAdmin: profile?.role === "admin" };
}
