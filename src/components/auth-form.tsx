"use client";

import Link from "next/link";
import { useActionState } from "react";
import { signIn, signUp } from "@/lib/actions/auth";
import { Notice } from "./forms";

export function AuthForm({ mode, next }: { mode: "login" | "signup"; next: string }) {
  const [state, action, pending] = useActionState(mode === "login" ? signIn : signUp, null);
  const other = mode === "login" ? "/signup" : "/login";
  const nextQuery = next !== "/account" ? `?next=${encodeURIComponent(next)}` : "";

  if (mode === "signup" && state?.ok) return <Notice state={state} />;

  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="next" value={next} />
      <div>
        <label htmlFor="email" className="mb-1 block font-medium">
          Email
        </label>
        <input id="email" name="email" type="email" autoComplete="email" required maxLength={254} className="field" />
      </div>
      <div>
        <label htmlFor="password" className="mb-1 block font-medium">
          Password
        </label>
        <input
          id="password"
          name="password"
          type="password"
          autoComplete={mode === "login" ? "current-password" : "new-password"}
          required
          minLength={8}
          maxLength={72}
          className="field"
        />
        {mode === "signup" && <p className="mt-1 text-sm text-ink-3">At least 8 characters.</p>}
      </div>
      <Notice state={state} />
      <button type="submit" disabled={pending} className="btn btn-primary w-full">
        {pending ? "One moment…" : mode === "login" ? "Sign in" : "Create account"}
      </button>
      <p className="text-center text-[15px] text-ink-2">
        {mode === "login" ? "New here? " : "Already have an account? "}
        <Link href={`${other}${nextQuery}`} className="text-green underline">
          {mode === "login" ? "Create an account" : "Sign in"}
        </Link>
      </p>
    </form>
  );
}
