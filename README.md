# Generic Pharmacy Directory

Find a Jan Aushadhi Kendra (a government-scheme generic medicine store) by PIN code, by area, or from where you stand. Store owners can claim their listing and add a phone number and opening hours. An admin approves each claim first.

> **Unofficial.** This is an independent portfolio project. It is not affiliated with PMBI or the Government of India.

**Stack:** Next.js 16 (Cache Components) · Supabase (Postgres, PostGIS, Auth, row-level security) · TypeScript importer · MapLibre with OpenFreeMap tiles · Tailwind 4

**Status:** built and tested locally on synthetic demo data. Still to do: live deployment, the monthly scheduled import, error reporting.

<p>
  <img src="docs/screenshots/home.jpg" alt="Home page: six-box PIN search, area search, use-my-location button and store counts" width="64%">
  <img src="docs/screenshots/home-mobile.jpg" alt="The home page on a phone" width="30%">
</p>
<img src="docs/screenshots/store.jpg" alt="A store page with address, directions, the owner's phone number and hours, a map, and nearby stores" width="64%">

## What it does

- **Search three ways.** A six-box PIN entry like an Indian postal form, free-text search over area, district or store code, and "use my location". Location search is a PostGIS distance query, with coordinates rounded to about 100 m before they reach the server.
- **Browse by state and district.** These pages are prerendered and cached, with sitemaps split into files of 5,000 stores each.
- **Store pages.** Address, a directions link, an interactive map, up to five other stores within 10 km, and `Pharmacy` structured data for search engines.
- **Owner claims.** A signed-in user claims a store. An admin approves it in the review queue, and the owner can then edit the store's business phone, hours and notes. Anyone signed in can suggest a correction, and nothing appears publicly until an admin applies it.
- **Monthly import.** A TypeScript importer reads the public store locator. It validates every row, updates only the rows that changed, and refuses to hide stores when a run looks incomplete.

## Architecture

```mermaid
flowchart LR
  SRC["Public Jan Aushadhi<br/>store locator"] --> IMP

  subgraph IMP["Importer (TypeScript CLI)"]
    direction TB
    F["Fetch pages<br/>(rate-limited, retries)"] --> P["Parse + validate<br/>contact fields dropped"] --> L["Load in one transaction<br/>insert new, update changed,<br/>guarded deactivation"]
  end

  IMP -->|"direct Postgres<br/>connection"| DB

  subgraph DB["Supabase Postgres"]
    direction TB
    T["stores · districts · states<br/>PostGIS + pg_trgm indexes"]
    O["claims · edit_suggestions<br/>store_owners · store_details"]
    R["RLS policies + column grants<br/>security-definer review RPCs"]
  end

  subgraph APP["Next.js 16 app"]
    direction TB
    C["Public pages<br/>'use cache' + cacheTag"]
    S["Signed-in parts<br/>streamed inside Suspense"]
    A["Server actions<br/>re-check session, then updateTag"]
  end

  DB -->|"anon key, RLS"| C
  DB -->|"user's JWT, RLS"| S
  A -->|"user's JWT, RLS"| DB
  V(["Visitors"]) --> C
  OW(["Owners + admins"]) --> S
  OW --> A
```

**Rendering.** Public pages are cached on the server and tagged. When an owner saves new details, the server action calls `updateTag("store:<slug>")`, so the next visitor sees the change straight away rather than after the cache expires. Anything that reads the session cookie sits inside its own `<Suspense>` boundary. The rest of the page stays in the prerendered static shell.

**Security lives in the database, not only in the UI.** The app checks permissions, and Postgres enforces them again:

| Table | Anyone | Signed-in user | Store owner | Admin |
|---|---|---|---|---|
| `stores`, `states`, `districts` | read active | read active | read active | read all |
| `store_details` | read | read | insert/update own store (phone, hours, notes only) | insert/update any |
| `claims` | none | insert own (store, message only); read own | | read all; review via `review_claim()` |
| `edit_suggestions` | none | insert own; read own | | read all; apply via `review_suggestion()` |
| `profiles` | none | read own; update own display name | | read all |

Store data can only be written by the importer, which connects to Postgres directly; the public API roles have no write grants on it. Nobody can promote themselves to admin, because `role` is not in the column grant. The review functions run as `security definer` and raise `42501` unless the caller is an admin. All of this is covered by pgTAP tests in [`supabase/tests/database/rls.test.sql`](supabase/tests/database/rls.test.sql).

## Data and privacy

The public locator publishes a contact person's name and mobile number for every store. **This project never stores them.** The parser drops those fields before validation, and a unit test checks that they can't reach the output. The phone numbers shown on the site come from verified owners, or from corrections an admin has approved.

The repository ships with a **synthetic** fixture: 364 invented stores in 13 real districts, with store codes `DEMO00001` and up. You can run everything without touching the live source.

## Run it locally

Requires Node 22+ and Docker.

```bash
npm install
npx supabase start                # Postgres, Auth and Mailpit in Docker; applies migrations
cp .env.example .env.local        # fill the two keys from: npx supabase status -o env
npm run import:demo               # load the 364 synthetic stores
npm run dev                       # http://localhost:3000
```

Confirmation emails go to Mailpit at http://127.0.0.1:54324. To make yourself an admin:

```bash
docker exec supabase_db_generic-pharmacy-directory psql -U postgres \
  -c "update profiles set role = 'admin' where email = 'you@example.com'"
```

## Tests

```bash
npm test          # importer: parsing, source paging/retries, load idempotency (Vitest; DB tests need DATABASE_URL)
npm run test:db   # row-level security and review functions (pgTAP, 25 checks)
npm run typecheck && npm run lint && npm run build
```

The full owner flow has also been run end to end in a headless browser: sign up, confirm by email, claim, admin approval, edit details, and a signed-out visitor seeing the update.

## Project layout

```
importer/            fetch → parse → load, with tests and the demo fixture
supabase/migrations  schema, RLS policies, PostGIS search functions
supabase/tests       pgTAP access-control tests
src/app              routes: home, search, near, state/district/store, login, account, admin, sitemap
src/lib/data.ts      every cached public read
src/lib/actions      server actions (auth, claims, owner edits, admin review)
```

See [BUILD_LOG.md](BUILD_LOG.md) for what broke during the build and how it was fixed.
