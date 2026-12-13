/**
 * Shared Sentry settings for browser, Node and edge. With no DSN the SDK stays off entirely,
 * so local development and forks send nothing.
 */
export const sentryDsn = process.env.NEXT_PUBLIC_SENTRY_DSN || undefined;

/** /near?lat=..&lng=.. carries a visitor's (rounded) position. Keep it out of error reports. */
const COORDS = /([?&](?:lat|lng)=)[^&#\s"]*/g;
export function scrubUrl(url: string) {
  return url.replace(COORDS, "$1[redacted]");
}

/**
 * The position turns up in many fields (request.url, breadcrumbs, span attributes, the
 * Next.js request_path context), so every string in the event is scrubbed rather than a list of known fields.
 */
function scrubDeep<T>(value: T): T {
  if (typeof value === "string") return scrubUrl(value) as T;
  if (Array.isArray(value)) return value.map(scrubDeep) as T;
  if (value && typeof value === "object") {
    for (const [key, v] of Object.entries(value)) (value as Record<string, unknown>)[key] = scrubDeep(v);
  }
  return value;
}

type SentEvent = { user?: unknown; request?: { query_string?: unknown } };

/** Used for both error events and performance traces. */
export function beforeSend<E extends SentEvent>(event: E): E | null {
  // Never attach who the user is; an id or email in an error report isn't needed to fix a bug.
  delete event.user;
  if (event.request?.query_string) event.request.query_string = "[redacted]";
  return scrubDeep(event);
}

export const commonOptions = {
  dsn: sentryDsn,
  enabled: Boolean(sentryDsn),
  environment: process.env.NEXT_PUBLIC_VERCEL_ENV ?? process.env.NODE_ENV,
  sendDefaultPii: false,
  tracesSampleRate: process.env.NODE_ENV === "production" ? 0.1 : 1,
  beforeSend,
  beforeSendTransaction: beforeSend,
};
