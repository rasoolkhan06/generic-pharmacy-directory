# Build log

What went wrong while building this, and what changed because of it. Newest first.

## 2026-12-13: Error reports still carried visitors' locations

**Symptom.** Sentry was set up to remove `lat` and `lng` from the request URL and the breadcrumbs. A live test against a local fake Sentry server, with the database switched off to force an error on `/near?lat=…&lng=…`, still found the coordinates in the report.

**Cause.** Sentry's Next.js request-error hook also copies the path into a separate field, `contexts.nextjs.request_path`. Scrubbing a list of known fields misses fields like that one.

**Fix.** Every string in an event, and in every performance trace, now goes through the same scrubber. A unit test includes the field that leaked, and a rerun of the live test found no coordinates. The same test confirmed that a build without a DSN sends nothing.

## 2026-12-13: Importer test failed once demo data was loaded

**Symptom.** A load test that had passed on an empty database failed after the demo import. The loader reported "run saw 20 stores, under 90% of the 364 active before it".

**Cause.** The loader treats each run as the complete list of stores. The test loaded 20 stores into a database that already had 364, so the safety check correctly refused to hide the rest. It's the same assumption about an empty database as the pgTAP entry below, in a different test suite.

**Fix.** Each load test empties `stores` at the start of its transaction, and the transaction is rolled back afterwards, so the local data is untouched.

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
