import * as Sentry from "@sentry/nextjs";
import { commonOptions } from "@/lib/sentry-options";

// Errors and navigation timing only. Session replay and the feedback widget are never added.
Sentry.init(commonOptions);

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
