import { readFile } from "node:fs/promises";

/** A source yields raw rows. Parsing and validation happen later, in parse.ts. */
export interface StoreSource {
  name: string;
  fetchAll(): Promise<unknown[]>;
}

export class FixtureSource implements StoreSource {
  name: string;
  constructor(private path: string) {
    this.name = `fixture:${path}`;
  }
  async fetchAll(): Promise<unknown[]> {
    const data = JSON.parse(await readFile(this.path, "utf8"));
    if (!Array.isArray(data)) throw new Error(`${this.path} must hold a JSON array of rows`);
    return data;
  }
}

type LocatorOptions = {
  baseUrl?: string;
  pageSize?: number;
  delayMs?: number;
  maxRetries?: number;
  maxPages?: number;
  fetchImpl?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
  log?: (msg: string) => void;
};

class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

const USER_AGENT = "generic-pharmacy-directory-importer/0.1 (+https://github.com/rasoolkhan06/generic-pharmacy-directory)";

/**
 * The public store locator on janaushadhi.gov.in. Pages through every store, one request at a time,
 * with a pause between pages and exponential backoff on errors. Gets a fresh guest token on 401.
 */
export class LocatorSource implements StoreSource {
  name = "janaushadhi-locator";
  private baseUrl: string;
  private pageSize: number;
  private delayMs: number;
  private maxRetries: number;
  private maxPages: number;
  private fetchImpl: typeof fetch;
  private sleep: (ms: number) => Promise<void>;
  private log: (msg: string) => void;
  private token: string | null = null;

  constructor(opts: LocatorOptions = {}) {
    this.baseUrl = opts.baseUrl ?? "https://janaushadhi.gov.in:8443/";
    this.pageSize = opts.pageSize ?? 100;
    this.delayMs = opts.delayMs ?? 1500;
    this.maxRetries = opts.maxRetries ?? 4;
    this.maxPages = opts.maxPages ?? 1000;
    this.fetchImpl = opts.fetchImpl ?? fetch;
    this.sleep = opts.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
    this.log = opts.log ?? (() => {});
  }

  private async getToken(): Promise<string> {
    const res = await this.fetchImpl(`${this.baseUrl}auth/generateGuestToken`, {
      headers: { "User-Agent": USER_AGENT, Accept: "application/json" },
      signal: AbortSignal.timeout(30_000),
    });
    if (!res.ok) throw new HttpError(res.status, `guest token request failed: HTTP ${res.status}`);
    const body = (await res.json()) as { responseBody?: unknown };
    if (typeof body.responseBody !== "string" || !body.responseBody) throw new Error("guest token missing from response");
    return body.responseBody;
  }

  private async fetchPage(pageIndex: number): Promise<{ rows: unknown[]; isLast: boolean; total: number | null }> {
    for (let attempt = 0; ; attempt++) {
      try {
        this.token ??= await this.getToken();
        const res = await this.fetchImpl(`${this.baseUrl}api/v1/website/getAllKendraByStateDistrict`, {
          method: "POST",
          headers: {
            "User-Agent": USER_AGENT,
            Accept: "application/json",
            "Content-Type": "application/json",
            Authorization: `Bearer ${this.token}`,
          },
          body: JSON.stringify({ pageIndex, pageSize: this.pageSize, stateId: 0, districtId: 0, pinCode: 0, storeCode: "" }),
          signal: AbortSignal.timeout(60_000),
        });
        if (res.status === 401) {
          this.token = null; // expired guest token: get a new one and retry
          throw new HttpError(401, "guest token rejected");
        }
        if (!res.ok) throw new HttpError(res.status, `page ${pageIndex}: HTTP ${res.status}`);
        const body = (await res.json()) as {
          responseCode?: number;
          responseBody?: { addKendraResponseList?: unknown[]; isLastPage?: boolean; totalElement?: number } | null;
        };
        const page = body.responseBody;
        if (!page || !Array.isArray(page.addKendraResponseList)) {
          throw new Error(`page ${pageIndex}: unexpected response shape`);
        }
        return {
          rows: page.addKendraResponseList,
          isLast: Boolean(page.isLastPage) || page.addKendraResponseList.length === 0,
          total: typeof page.totalElement === "number" ? page.totalElement : null,
        };
      } catch (err) {
        const status = err instanceof HttpError ? err.status : null;
        // 4xx other than 401/408/429 won't fix itself.
        const retryable = status === null || status === 401 || status === 408 || status === 429 || status >= 500;
        if (!retryable || attempt >= this.maxRetries) throw err;
        const wait = 1000 * 2 ** attempt;
        this.log(`page ${pageIndex} failed (${(err as Error).message}); retry ${attempt + 1} in ${wait} ms`);
        await this.sleep(wait);
      }
    }
  }

  async fetchAll(): Promise<unknown[]> {
    const all: unknown[] = [];
    let expected: number | null = null;
    for (let pageIndex = 0; pageIndex < this.maxPages; pageIndex++) {
      const { rows, isLast, total } = await this.fetchPage(pageIndex);
      expected ??= total;
      all.push(...rows);
      this.log(`page ${pageIndex}: ${rows.length} rows (${all.length}${expected ? ` of ${expected}` : ""})`);
      if (isLast) return all;
      await this.sleep(this.delayMs);
    }
    throw new Error(`stopped after ${this.maxPages} pages without reaching the last page`);
  }
}
