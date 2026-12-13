import type { ErrorEvent } from "@sentry/nextjs";
import { describe, expect, it } from "vitest";
import { beforeSend, scrubUrl } from "./sentry-options";

describe("Sentry scrubbing", () => {
  it("removes coordinates from /near URLs and keeps everything else", () => {
    expect(scrubUrl("https://x.test/near?lat=12.972&lng=77.594")).toBe("https://x.test/near?lat=[redacted]&lng=[redacted]");
    expect(scrubUrl("/near?foo=1&lat=-1.5#top")).toBe("/near?foo=1&lat=[redacted]#top");
    expect(scrubUrl("/search?q=560027")).toBe("/search?q=560027");
  });

  it("scrubs the request, breadcrumbs and user before an event is sent", () => {
    const event = {
      type: undefined,
      request: { url: "https://x.test/near?lat=12.972&lng=77.594", query_string: "lat=12.972&lng=77.594" },
      breadcrumbs: [{ category: "navigation", data: { from: "/", to: "/near?lat=12.9&lng=77.5" } }],
      // Where Sentry's captureRequestError puts the path (found leaking in a live test).
      contexts: { nextjs: { request_path: "/near?lat=12.981&lng=77.604", router_path: "/near" } },
      user: { id: "abc", email: "someone@example.com" },
    } as ErrorEvent;
    const out = beforeSend(event)!;
    expect(JSON.stringify(out)).not.toMatch(/12\.9|77\.5|77\.6|someone@example\.com/);
    expect(out.user).toBeUndefined();
  });
});
