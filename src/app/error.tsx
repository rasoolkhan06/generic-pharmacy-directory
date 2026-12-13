"use client";

import * as Sentry from "@sentry/nextjs";
import { useEffect } from "react";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  // Server errors are already reported by onRequestError; this catches the ones thrown in the browser.
  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);

  return (
    <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
      <p className="stamp text-danger">Error</p>
      <h1 className="mt-4 text-5xl font-bold">Something went wrong on our side.</h1>
      <p className="mt-4 text-lg text-ink-2">
        The directory couldn&apos;t load this page. Try again in a moment.
        {error.digest && <span className="mt-2 block font-mono text-sm text-ink-3">Reference: {error.digest}</span>}
      </p>
      <button type="button" onClick={reset} className="btn btn-primary mt-8">
        Try again
      </button>
    </div>
  );
}
