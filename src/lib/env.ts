function required(name: string, value: string | undefined): string {
  if (!value) {
    throw new Error(
      `${name} is not set. Locally, copy .env.example to .env.local; on a host such as Vercel, add it under the project's environment variables and redeploy.`,
    );
  }
  return value;
}

// NEXT_PUBLIC_ values must be read with literal property access so Next.js can inline them.
export const env = {
  supabaseUrl: required("NEXT_PUBLIC_SUPABASE_URL", process.env.NEXT_PUBLIC_SUPABASE_URL),
  supabaseKey: required("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY),
  siteUrl: (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/$/, ""),
};
