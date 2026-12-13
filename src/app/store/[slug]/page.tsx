import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { ClaimForm, DetailsForm, SuggestForm } from "@/components/forms";
import { StoreCard } from "@/components/store-card";
import { StoreMap } from "@/components/store-map";
import { getStore, getStoreSlugsPage, type StoreDetails, type StoreListing } from "@/lib/data";
import { directionsUrl, formatDate, storeTitle } from "@/lib/format";
import { env } from "@/lib/env";
import { getViewer, serverClient } from "@/lib/supabase/server";
import { atLeastOne, PLACEHOLDER_SLUG } from "@/lib/static-params";

/** A few stores are prerendered at build; every other store page is rendered on first visit and then cached. */
export async function generateStaticParams() {
  const rows = await getStoreSlugsPage(0, 20);
  return atLeastOne(rows.map((r) => ({ slug: r.slug })), { slug: PLACEHOLDER_SLUG });
}

export async function generateMetadata({ params }: PageProps<"/store/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const data = await getStore(slug);
  if (!data) return { title: "Store not found", robots: { index: false } };
  const { store } = data;
  return {
    title: `${storeTitle(store)} (${store.store_code})`,
    description: `Jan Aushadhi Kendra ${store.store_code} at ${store.address}${store.pin_code ? `, PIN ${store.pin_code}` : ""}. Address, map and directions.`,
    alternates: { canonical: `/store/${store.slug}` },
  };
}

export default function StorePage({ params }: PageProps<"/store/[slug]">) {
  return (
    <Suspense fallback={<StoreSkeleton />}>
      <StoreView params={params} />
    </Suspense>
  );
}

async function StoreView({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const data = await getStore(slug);
  if (!data) notFound();
  const { store, details, neighbours } = data;
  const hasLocation = store.lat !== null && store.lng !== null;

  return (
    <article className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData(store, details)).replace(/</g, "\\u003c") }}
      />
      <Breadcrumbs
        items={[
          { href: `/state/${store.state_slug}`, label: store.state_name },
          { href: `/state/${store.state_slug}/${store.district_slug}`, label: store.district_name },
          { label: store.store_code },
        ]}
      />

      <header className="mt-6 animate-rise">
        <span className="stamp text-green">{store.store_code}</span>
        <h1 className="mt-3 text-4xl font-bold sm:text-6xl">{storeTitle(store)}</h1>
      </header>

      <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_1.1fr]">
        <section aria-labelledby="where-heading" className="space-y-6">
          <div className="rounded-xl border-2 border-ink bg-card p-5">
            <h2 id="where-heading" className="text-sm font-semibold tracking-[0.16em] text-ink-3 uppercase">
              Address
            </h2>
            <address className="mt-2 text-xl leading-snug not-italic">
              {store.address}
              <br />
              {store.district_name}, {store.state_name}
              {store.pin_code && (
                <>
                  {" "}
                  <span className="font-mono">{store.pin_code}</span>
                </>
              )}
            </address>
            <div className="mt-5 flex flex-wrap gap-3">
              {hasLocation && (
                <a href={directionsUrl(store.lat!, store.lng!)} target="_blank" rel="noopener" className="btn btn-primary">
                  Get directions
                </a>
              )}
              {details?.phone && (
                <a href={`tel:${details.phone.replace(/[^0-9+]/g, "")}`} className="btn btn-ghost">
                  Call {details.phone}
                </a>
              )}
            </div>
          </div>

          <OwnerDetails details={details} />

          <p className="text-sm text-ink-3">
            Location from the public Jan Aushadhi store locator. Listing checked {formatDate(store.updated_at)}. Stores
            move and close: call ahead if you can.
          </p>
        </section>

        <div>
          {hasLocation ? (
            <StoreMap lat={store.lat!} lng={store.lng!} label={`${storeTitle(store)}, ${store.address}`} />
          ) : (
            <div className="grid h-72 place-items-center rounded-xl border border-dashed border-rule p-6 text-center text-ink-2">
              The public data has no map position for this store. Use the address and PIN code to find it.
            </div>
          )}
        </div>
      </div>

      <section aria-labelledby="help-heading" className="mt-12 rounded-2xl bg-paper-2 p-5 sm:p-8">
        <h2 id="help-heading" className="text-3xl font-bold">
          Know this store?
        </h2>
        <Suspense fallback={<p className="mt-4 text-ink-3">Checking your account…</p>}>
          <ViewerPanel store={store} details={details} />
        </Suspense>
      </section>

      {neighbours.length > 0 && (
        <section aria-labelledby="nearby-heading" className="mt-12">
          <h2 id="nearby-heading" className="mb-4 text-3xl font-bold">
            Other Kendras within 10 km
          </h2>
          <ul className="grid gap-3 md:grid-cols-2">
            {neighbours.map((n, i) => (
              <StoreCard key={n.slug} store={n} index={i} />
            ))}
          </ul>
        </section>
      )}
    </article>
  );
}

function OwnerDetails({ details }: { details: StoreDetails | null }) {
  const has = details && (details.phone || details.opening_hours || details.notes);
  if (!has) {
    return (
      <div className="rounded-xl border border-dashed border-rule p-5 text-ink-2">
        <p className="font-medium text-ink">No phone number or opening hours yet.</p>
        <p className="mt-1">The public data doesn&apos;t include them. The store&apos;s owner can add them below.</p>
      </div>
    );
  }
  return (
    <dl className="grid gap-4 rounded-xl border border-rule bg-card p-5 sm:grid-cols-2">
      {details.opening_hours && (
        <div>
          <dt className="text-sm font-semibold tracking-[0.12em] text-ink-3 uppercase">Opening hours</dt>
          <dd className="mt-1 text-lg">{details.opening_hours}</dd>
        </div>
      )}
      {details.phone && (
        <div>
          <dt className="text-sm font-semibold tracking-[0.12em] text-ink-3 uppercase">Phone</dt>
          <dd className="mt-1 font-mono text-lg">{details.phone}</dd>
        </div>
      )}
      {details.notes && (
        <div className="sm:col-span-2">
          <dt className="text-sm font-semibold tracking-[0.12em] text-ink-3 uppercase">From the store</dt>
          <dd className="mt-1">{details.notes}</dd>
        </div>
      )}
      <p className="text-sm text-ink-3 sm:col-span-2">Added by the store&apos;s owner · updated {formatDate(details.updated_at)}</p>
    </dl>
  );
}

/** Per-visitor actions. Reads the session cookie, so it streams in after the cached store details. */
async function ViewerPanel({ store, details }: { store: StoreListing; details: StoreDetails | null }) {
  const viewer = await getViewer();
  if (!viewer) {
    const next = encodeURIComponent(`/store/${store.slug}`);
    return (
      <div className="mt-3 max-w-2xl space-y-4 text-ink-2">
        <p>
          If you run this Kendra, claim it to add your phone number and opening hours. Anyone can suggest a correction.
        </p>
        <div className="flex flex-wrap gap-3">
          <Link href={`/signup?next=${next}`} className="btn btn-primary">
            Create an account
          </Link>
          <Link href={`/login?next=${next}`} className="btn btn-ghost">
            Sign in
          </Link>
        </div>
      </div>
    );
  }

  const supabase = await serverClient();
  const [{ data: owner }, { data: claim }] = await Promise.all([
    supabase.from("store_owners").select("store_id").eq("store_id", store.id).eq("user_id", viewer.id).maybeSingle(),
    supabase
      .from("claims")
      .select("status, review_note, created_at")
      .eq("store_id", store.id)
      .eq("user_id", viewer.id)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  if (owner || viewer.isAdmin) {
    return (
      <div className="mt-3 max-w-2xl">
        <p className="mb-5 text-ink-2">
          {owner ? "You manage this store." : "You're an admin, so you can edit this store directly."} These details
          appear on this page for everyone.
        </p>
        <DetailsForm storeId={store.id} slug={store.slug} details={details} />
      </div>
    );
  }

  return (
    <div className="mt-3 grid gap-10 md:grid-cols-2">
      <div>
        <h3 className="mb-3 text-xl font-semibold">Is this your store?</h3>
        {claim?.status === "pending" ? (
          <p className="rounded-lg bg-highlight/50 px-3 py-2">
            Your claim from {formatDate(claim.created_at)} is waiting for review.
          </p>
        ) : (
          <>
            {claim?.status === "rejected" && (
              <p className="mb-3 rounded-lg bg-[#fde8e6] px-3 py-2 text-danger">
                Your last claim wasn&apos;t approved{claim.review_note ? `: ${claim.review_note}` : "."} You can try again
                with more detail.
              </p>
            )}
            <ClaimForm storeId={store.id} slug={store.slug} />
          </>
        )}
      </div>
      <div>
        <h3 className="mb-3 text-xl font-semibold">Suggest a correction</h3>
        <SuggestForm storeId={store.id} slug={store.slug} />
      </div>
    </div>
  );
}

function structuredData(store: StoreListing, details: StoreDetails | null) {
  return {
    "@context": "https://schema.org",
    "@type": "Pharmacy",
    "@id": `${env.siteUrl}/store/${store.slug}`,
    name: `${storeTitle(store)} (${store.store_code})`,
    url: `${env.siteUrl}/store/${store.slug}`,
    address: {
      "@type": "PostalAddress",
      streetAddress: store.address,
      addressLocality: store.district_name,
      addressRegion: store.state_name,
      ...(store.pin_code ? { postalCode: store.pin_code } : {}),
      addressCountry: "IN",
    },
    ...(store.lat !== null && store.lng !== null
      ? { geo: { "@type": "GeoCoordinates", latitude: store.lat, longitude: store.lng } }
      : {}),
    ...(details?.phone ? { telephone: details.phone } : {}),
  };
}

function StoreSkeleton() {
  return (
    <div className="mx-auto max-w-6xl animate-pulse px-4 py-8 sm:px-6" aria-busy="true" aria-label="Loading store">
      <div className="h-4 w-56 rounded bg-paper-2" />
      <div className="mt-8 h-6 w-28 rounded bg-paper-2" />
      <div className="mt-4 h-14 w-3/4 rounded bg-paper-2" />
      <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_1.1fr]">
        <div className="h-52 rounded-xl bg-paper-2" />
        <div className="h-72 rounded-xl bg-paper-2" />
      </div>
    </div>
  );
}
