import * as Sentry from "@sentry/nextjs";
import { commonOptions } from "@/lib/sentry-options";

export async function register() {
  // One init serves both the Node.js and the edge runtime (the proxy runs on Node by default).
  Sentry.init(commonOptions);
}

/** Server Component, route handler, server action and proxy errors. */
export const onRequestError = Sentry.captureRequestError;
