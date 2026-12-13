# Build log

What went wrong while building this, and what changed because of it. Newest first.

## 2026-12-13: Email confirmation signed nobody in

**Symptom.** An end-to-end run (sign up → open the email link → claim a store) failed at the first step. The link landed on `/?code=…` and the visitor was still signed out.

**Cause.** The sign-up action asks Supabase Auth to redirect to `/auth/callback?next=/store/…`. Auth only redirects to URLs on its allow-list, and it matches them exactly. The allow-list had `/auth/callback` with no query string, so Auth silently fell back to the site URL. Nothing handled `?code=` there.

**Fix.** The allow-list entry is now the pattern `/auth/callback**` ([`supabase/config.jsonc`](supabase/config.jsonc)). The hosted project needs the same pattern under Auth → URL Configuration. A second, smaller trap: the PKCE code verifier is a cookie, so the browser must start sign-up on the same host the link returns to (`localhost` and `127.0.0.1` are different hosts).

## 2026-12-13: Build failed: "generateStaticParams must return at least one result"

**Symptom.** `next build` failed on `/state/[state]/[district]`.

**Cause.** The district route's `generateStaticParams` read `params.state` and expected the state route to pass it down. But `/state/[state]` only has a `page.tsx`. Only layouts pass params down to child segments, so the function got `{}`, returned nothing, and Cache Components rejects an empty list.

**Fix.** The district route now returns both segments itself (`{ state, district }` for every district).

## 2026-12-13: Access-control tests stopped running after the demo import

**Symptom.** `supabase test db` reported `Tests=0` and stopped, but only after the demo data was loaded.

**Cause.** The pgTAP fixtures created a state with slug `karnataka`. The demo import had just created the real one, so the fixture insert hit the unique constraint before the first assertion. The counts in the tests also assumed an empty `stores` table.

**Fix.** The fixtures now use a fictional state (`Testland`, id 9901) placed near the Andaman Islands, away from any demo store, and every count is scoped to fixture rows. The tests now pass on an empty database and on a loaded one.

## 2026-12-13: Importer failed on its second run inside a transaction

**Symptom.** The load tests failed with `relation "staging" already exists` the second time `loadStores` ran in the same test.

**Cause.** The loader staged rows in `create temp table … on commit drop`. Each test runs inside a transaction that is rolled back, so it never commits, and in Postgres `on commit drop` only fires on commit. The second call found the first call's table still there.

**Fix.** The loader drops the staging table explicitly before creating it and again when it's done, so it no longer depends on how the caller handles transactions.

## 2026-12-13: Choosing the data source, and leaving out personal data

There is no downloadable store list. data.gov.in only publishes counts per state. OpenStreetMap tags 141 Jan Aushadhi stores, against more than 22,000 in the official locator. Parliament answers list some stores as PDFs, but those lists are incomplete. The public store locator's JSON API is the only complete source, so the importer reads it slowly: one page every 1.5 seconds, retrying with backoff, with a user agent that says who is calling.

Every locator row includes a contact person's name and mobile number. Those are personal data, so the parser drops them before validation and a test makes sure they can't reach the database. Store phone numbers come from the owner-claim workflow instead.
