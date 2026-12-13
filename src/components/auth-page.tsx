import { Suspense } from "react";
import { AuthForm } from "./auth-form";

function safeNext(raw: string | string[] | undefined) {
  const next = Array.isArray(raw) ? raw[0] : raw;
  return next && next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/\\") ? next : "/account";
}

async function FormWithNext({ mode, searchParams }: { mode: "login" | "signup"; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  return (
    <>
      {sp.error === "link" && (
        <p role="alert" className="mb-4 rounded-lg bg-[#fde8e6] px-3 py-2 text-danger">
          That link has expired or was already used. Sign in, or sign up again for a new one.
        </p>
      )}
      <AuthForm mode={mode} next={safeNext(sp.next)} />
    </>
  );
}

export function AuthPage({
  mode,
  searchParams,
}: {
  mode: "login" | "signup";
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <div className="mx-auto grid max-w-5xl gap-10 px-4 py-12 sm:px-6 md:grid-cols-[1fr_minmax(0,420px)]">
      <div>
        <h1 className="text-5xl font-bold sm:text-6xl">{mode === "login" ? "Welcome back." : "Make your store easy to find."}</h1>
        <p className="mt-4 max-w-md text-lg text-ink-2">
          {mode === "login"
            ? "Sign in to manage your store's details, follow your claims, or review the queue."
            : "An account lets you claim the Kendra you run, add its phone number and hours, and suggest corrections to any listing."}
        </p>
        <p className="mt-6 max-w-md text-sm text-ink-3">
          We only use your email to sign you in and to tell you about your claims. Not affiliated with PMBI.
        </p>
      </div>
      <div className="rounded-2xl border border-rule bg-card p-6">
        <Suspense fallback={<div className="h-72" />}>
          <FormWithNext mode={mode} searchParams={searchParams} />
        </Suspense>
      </div>
    </div>
  );
}
