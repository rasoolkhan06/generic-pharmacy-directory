"use client";

import * as Sentry from "@sentry/nextjs";
import { useEffect } from "react";

/** Last resort when the root layout itself fails. It replaces the whole document, so it brings its own <html>. */
export default function GlobalError({ error }: { error: Error & { digest?: string } }) {
  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);

  return (
    <html lang="en-IN">
      <body style={{ fontFamily: "system-ui, sans-serif", background: "#f4f1e8", color: "#14211c", padding: "3rem 1.5rem" }}>
        <main style={{ maxWidth: 560, margin: "0 auto" }}>
          <h1 style={{ fontSize: "2rem" }}>Something went wrong.</h1>
          <p>The directory couldn&apos;t load. Please try again in a minute.</p>
          {error.digest && <p style={{ fontFamily: "monospace", color: "#5f6b65" }}>Reference: {error.digest}</p>}
          {/* A plain link reloads the app from scratch, which a reset() can't do when the root layout is broken. */}
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- a full reload is the point here */}
          <a href="/" style={{ color: "#0b6e4f" }}>
            Go to the home page
          </a>
        </main>
      </body>
    </html>
  );
}
