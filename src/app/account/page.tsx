import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { DetailsForm } from "@/components/forms";
import { signOut } from "@/lib/actions/auth";
import type { StoreDetails, StoreListing } from "@/lib/data";
import { formatDate, storeTitle } from "@/lib/format";
import { getViewer, serverClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Your account", robots: { index: false } };

export default function AccountPage() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
      <Suspense fallback={<p className="text-ink-3">Loading your account…</p>}>
        <Account />
      </Suspense>
    </div>
  );
}

const STATUS_STYLE = {
  pending: "bg-highlight/60 text-ink",
  approved: "bg-green-soft text-green-dark",
  rejected: "bg-[#fde8e6] text-danger",
} as const;

function Status({ status }: { status: keyof typeof STATUS_STYLE }) {
  return <span className={`rounded-full px-2.5 py-0.5 text-sm font-medium ${STATUS_STYLE[status]}`}>{status}</span>;
}

async function Account() {
  const viewer = await getViewer();
  if (!viewer) redirect("/login?next=/account");
  const supabase = await serverClient();

  const [owned, claims, suggestions] = await Promise.all([
    supabase.from("store_owners").select("store_id").eq("user_id", viewer.id),
    supabase.from("claims").select("id, store_id, status, review_note, created_at").eq("user_id", viewer.id).order("created_at", { ascending: false }),
    supabase
      .from("edit_suggestions")
      .select("id, store_id, field, value, status, created_at")
      .eq("user_id", viewer.id)
      .order("created_at", { ascending: false })
      .limit(20),
  ]);

  const ownedIds = (owned.data ?? []).map((o) => o.store_id as number);
  const allIds = [...new Set([...ownedIds, ...(claims.data ?? []).map((c) => c.store_id), ...(suggestions.data ?? []).map((s) => s.store_id)])];
  const [stores, details] = await Promise.all([
    allIds.length ? supabase.from("store_listing").select("*").in("id", allIds) : Promise.resolve({ data: [] }),
    ownedIds.length
      ? supabase.from("store_details").select("store_id, phone, opening_hours, notes, updated_at").in("store_id", ownedIds)
      : Promise.resolve({ data: [] }),
  ]);
  const byId = new Map(((stores.data ?? []) as StoreListing[]).map((s) => [s.id, s]));
  const detailsById = new Map(((details.data ?? []) as (StoreDetails & { store_id: number })[]).map((d) => [d.store_id, d]));

  return (
    <>
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-rule pb-6">
        <div>
          <h1 className="text-5xl font-bold">Your account</h1>
          <p className="mt-2 text-ink-2">Signed in as {viewer.email}</p>
        </div>
        <form action={signOut}>
          <button type="submit" className="btn btn-ghost">
            Sign out
          </button>
        </form>
      </header>

      <section className="mt-10" aria-labelledby="stores-heading">
        <h2 id="stores-heading" className="text-3xl font-bold">
          Stores you manage
        </h2>
        {ownedIds.length === 0 ? (
          <p className="mt-3 text-ink-2">
            None yet. Find your Kendra by <Link href="/search" className="text-green underline">PIN code</Link>, open its
            page and claim it.
          </p>
        ) : (
          <ul className="mt-5 space-y-4">
            {ownedIds.map((id) => {
              const store = byId.get(id);
              if (!store) return null;
              return (
                <li key={id} className="rounded-xl border border-rule bg-card">
                  <details>
                    <summary className="flex cursor-pointer flex-wrap items-center gap-3 p-5">
                      <span className="stamp text-green">{store.store_code}</span>
                      <span className="font-display text-xl font-semibold">{storeTitle(store)}</span>
                      <span className="ml-auto text-sm text-green underline">Edit details</span>
                    </summary>
                    <div className="border-t border-rule p-5">
                      <p className="mb-4 text-ink-2">
                        {store.address} ·{" "}
                        <Link href={`/store/${store.slug}`} className="text-green underline">
                          View public page
                        </Link>
                      </p>
                      <DetailsForm storeId={id} slug={store.slug} details={detailsById.get(id) ?? null} />
                    </div>
                  </details>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="mt-12" aria-labelledby="claims-heading">
        <h2 id="claims-heading" className="text-3xl font-bold">
          Your claims
        </h2>
        {(claims.data ?? []).length === 0 ? (
          <p className="mt-3 text-ink-2">You haven&apos;t claimed a store.</p>
        ) : (
          <ul className="mt-4 divide-y divide-rule rounded-xl border border-rule bg-card">
            {claims.data!.map((c) => {
              const store = byId.get(c.store_id);
              return (
                <li key={c.id} className="flex flex-wrap items-center gap-3 p-4">
                  <Status status={c.status} />
                  {store ? (
                    <Link href={`/store/${store.slug}`} className="font-medium hover:underline">
                      {store.store_code} · {store.district_name}
                    </Link>
                  ) : (
                    <span className="text-ink-3">A store no longer listed</span>
                  )}
                  <span className="ml-auto text-sm text-ink-3">{formatDate(c.created_at)}</span>
                  {c.review_note && <p className="w-full text-[15px] text-ink-2">Reviewer: {c.review_note}</p>}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {(suggestions.data ?? []).length > 0 && (
        <section className="mt-12" aria-labelledby="suggestions-heading">
          <h2 id="suggestions-heading" className="text-3xl font-bold">
            Your suggestions
          </h2>
          <ul className="mt-4 divide-y divide-rule rounded-xl border border-rule bg-card">
            {suggestions.data!.map((s) => {
              const store = byId.get(s.store_id);
              return (
                <li key={s.id} className="flex flex-wrap items-center gap-3 p-4">
                  <Status status={s.status} />
                  <span className="font-medium">{store ? store.store_code : "Unlisted store"}</span>
                  <span className="text-ink-2">
                    {s.field.replace("_", " ")}: “{s.value}”
                  </span>
                  <span className="ml-auto text-sm text-ink-3">{formatDate(s.created_at)}</span>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </>
  );
}
