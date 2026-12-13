import { describe, expect, it, vi } from "vitest";
import { LocatorSource } from "./sources";

type Reply = { status: number; body?: unknown };

/** A fake fetch that serves the guest-token endpoint and a scripted list of page replies. */
function fakeServer(pages: Reply[]) {
  const calls: { url: string; body?: unknown; auth?: string }[] = [];
  let tokenCount = 0;
  const fetchImpl = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
    const u = String(url);
    const headers = (init?.headers ?? {}) as Record<string, string>;
    calls.push({ url: u, body: init?.body ? JSON.parse(String(init.body)) : undefined, auth: headers.Authorization });
    if (u.endsWith("auth/generateGuestToken")) {
      tokenCount++;
      return new Response(JSON.stringify({ responseBody: `token-${tokenCount}` }), { status: 200 });
    }
    const reply = pages.shift();
    if (!reply) throw new Error("no more scripted pages");
    return new Response(JSON.stringify(reply.body ?? {}), { status: reply.status });
  });
  return { fetchImpl: fetchImpl as unknown as typeof fetch, calls };
}

const page = (rows: unknown[], isLastPage: boolean, totalElement = 3) => ({
  status: 200,
  body: { responseCode: 200, responseBody: { addKendraResponseList: rows, isLastPage, totalElement } },
});

const noSleep = async () => {};

describe("LocatorSource", () => {
  it("pages until the last page, waiting between pages", async () => {
    const { fetchImpl, calls } = fakeServer([page([{ a: 1 }, { a: 2 }], false), page([{ a: 3 }], true)]);
    const sleep = vi.fn(noSleep);
    const rows = await new LocatorSource({ fetchImpl, sleep, pageSize: 2, delayMs: 1500 }).fetchAll();

    expect(rows).toEqual([{ a: 1 }, { a: 2 }, { a: 3 }]);
    const pageCalls = calls.filter((c) => c.url.endsWith("getAllKendraByStateDistrict"));
    expect(pageCalls.map((c) => (c.body as { pageIndex: number }).pageIndex)).toEqual([0, 1]);
    expect(pageCalls.every((c) => c.auth === "Bearer token-1")).toBe(true);
    expect(sleep).toHaveBeenCalledWith(1500);
  });

  it("retries a failing page with backoff", async () => {
    const { fetchImpl } = fakeServer([{ status: 503 }, { status: 502 }, page([{ a: 1 }], true)]);
    const sleep = vi.fn(noSleep);
    const rows = await new LocatorSource({ fetchImpl, sleep }).fetchAll();
    expect(rows).toEqual([{ a: 1 }]);
    expect(sleep.mock.calls.map((call) => (call as unknown[])[0])).toEqual([1000, 2000]);
  });

  it("gets a new guest token when the old one is rejected", async () => {
    const { fetchImpl, calls } = fakeServer([{ status: 401 }, page([{ a: 1 }], true)]);
    await new LocatorSource({ fetchImpl, sleep: noSleep }).fetchAll();
    const auths = calls.filter((c) => c.url.endsWith("getAllKendraByStateDistrict")).map((c) => c.auth);
    expect(auths).toEqual(["Bearer token-1", "Bearer token-2"]);
  });

  it("gives up on errors that will not fix themselves", async () => {
    const { fetchImpl } = fakeServer([{ status: 400 }]);
    await expect(new LocatorSource({ fetchImpl, sleep: noSleep }).fetchAll()).rejects.toThrow("HTTP 400");
  });

  it("gives up after the last retry", async () => {
    const { fetchImpl } = fakeServer([{ status: 500 }, { status: 500 }, { status: 500 }]);
    await expect(new LocatorSource({ fetchImpl, sleep: noSleep, maxRetries: 2 }).fetchAll()).rejects.toThrow("HTTP 500");
  });

  it("refuses a response it does not understand", async () => {
    const { fetchImpl } = fakeServer([{ status: 200, body: { responseBody: null } }, { status: 200, body: {} }]);
    await expect(new LocatorSource({ fetchImpl, sleep: noSleep, maxRetries: 1 }).fetchAll()).rejects.toThrow("unexpected response shape");
  });
});
