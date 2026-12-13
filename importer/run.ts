/**
 * Import stores into the database.
 *
 *   npm run import -- --source fixture --file importer/fixtures/demo-stores.json
 *   npm run import -- --source locator            # the live public locator; see README before running
 *   npm run import -- --source locator --dry-run  # fetch and validate, write nothing
 *
 * Needs DATABASE_URL (a direct Postgres URL; the service role bypasses RLS) unless --dry-run.
 */
import "./env";
import { parseArgs } from "node:util";
import postgres from "postgres";
import { loadStores } from "./load";
import { parseRows } from "./parse";
import { FixtureSource, LocatorSource, type StoreSource } from "./sources";

const { values: args } = parseArgs({
  options: {
    source: { type: "string", default: "fixture" },
    file: { type: "string", default: "importer/fixtures/demo-stores.json" },
    "dry-run": { type: "boolean", default: false },
    "page-size": { type: "string" },
    "delay-ms": { type: "string" },
  },
});

const log = (msg: string) => console.log(`[import] ${msg}`);

function makeSource(): StoreSource {
  if (args.source === "fixture") return new FixtureSource(args.file!);
  if (args.source === "locator") {
    return new LocatorSource({
      pageSize: args["page-size"] ? Number(args["page-size"]) : undefined,
      delayMs: args["delay-ms"] ? Number(args["delay-ms"]) : undefined,
      log,
    });
  }
  throw new Error(`unknown --source ${args.source} (use fixture or locator)`);
}

async function main() {
  const source = makeSource();
  const dryRun = args["dry-run"];
  const sql = dryRun ? null : postgres(requireEnv("DATABASE_URL"), { max: 1, onnotice: () => {} });

  let runId: number | null = null;
  try {
    if (sql) {
      const [run] = await sql<{ id: number }[]>`insert into public.import_runs (source) values (${source.name}) returning id`;
      runId = run.id;
    }

    log(`fetching from ${source.name}`);
    const raw = await source.fetchAll();
    const { stores, rejected } = parseRows(raw);
    const reasons = Object.entries(
      rejected.reduce<Record<string, number>>((acc, r) => ((acc[r.reason] = (acc[r.reason] ?? 0) + 1), acc), {}),
    );
    const withLocation = stores.filter((s) => s.lat !== null).length;
    log(`rows ${raw.length}, valid ${stores.length} (${withLocation} with a location), rejected ${rejected.length}` +
      (reasons.length ? ` [${reasons.map(([k, v]) => `${k}: ${v}`).join(", ")}]` : ""));

    if (!sql) {
      log("dry run: nothing written");
      return;
    }

    const result = await loadStores(sql, stores);
    log(`inserted ${result.inserted}, updated ${result.updated}, deactivated ${result.deactivated}`);
    if (result.deactivationSkipped) {
      log(`warning: ${result.deactivationSkipped}`);
      // Shows up as an annotation on the GitHub Actions run, so a half-empty source gets noticed.
      if (process.env.GITHUB_ACTIONS) console.log(`::warning title=Stores not deactivated::${result.deactivationSkipped}`);
    }

    await sql`
      update public.import_runs
         set status = 'succeeded', finished_at = now(), rows_seen = ${raw.length}, rows_rejected = ${rejected.length},
             inserted = ${result.inserted}, updated = ${result.updated}, deactivated = ${result.deactivated},
             error = ${result.deactivationSkipped}
       where id = ${runId}`;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    log(`failed: ${message}`);
    if (sql && runId !== null) {
      await sql`update public.import_runs set status = 'failed', finished_at = now(), error = ${message.slice(0, 2000)} where id = ${runId}`;
    }
    process.exitCode = 1;
  } finally {
    await sql?.end();
  }
}

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set (see .env.example)`);
  return value;
}

main();
