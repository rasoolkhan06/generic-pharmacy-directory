import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { reviewClaim, reviewSuggestion } from "@/lib/actions/admin";
import type { StoreDetails, StoreListing } from "@/lib/data";
import { formatCount, formatDate } from "@/lib/format";
import { getViewer, serverClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Admin", robots: { index: false } };

export default function AdminPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <Suspense fallback={<p className="text-ink-3">Loading the review queue…</p>}>
        <Admin />
      </Suspense>
    </div>
  );
}

const FIELD = { phone: "Phone", opening_hours: "Opening hours", notes: "Notes" } as const;

async function Admin() {
  const viewer = await getViewer();
  if (!viewer) redirect("/login?next=/admin");
  if (!viewer.isAdmin) {
    return (
      <div className="max-w-xl">
        <h1 className="text-4xl font-bold">Admins only</h1>
        <p className="mt-3 text-ink-2">Your account can claim stores and suggest edits, but not review them.</p>
      </div>
    );
  }
  const supabase = await serverClient();

  // RLS lets admins read every claim, suggestion, profile and import run; the same queries return
  // nothing for anyone else.
  const [claims, suggestions, runs] = await Promise.all([
    supabase.from("claims").select("id, store_id, user_id, message, created_at").eq("status", "pending").order("created_at").limit(50),
    supabase
      .from("edit_suggestions")
      .select("id, store_id, user_id, field, value, created_at")
      .eq("status", "pending")
      .order("created_at")
      .limit(50),
    supabase.from("import_runs").select("*").order("started_at", { ascending: false }).limit(8),
  ]);

  const storeIds = [...new Set([...(claims.data ?? []), ...(suggestions.data ?? [])].map((r) => r.store_id))];
  const userIds = [...new Set([...(claims.data ?? []), ...(suggestions.data ?? [])].map((r) => r.user_id))];
  const [stores, details, people] = await Promise.all([
    storeIds.length ? supabase.from("store_listing").select("*").in("id", storeIds) : Promise.resolve({ data: [] }),
    storeIds.length
      ? supabase.from("store_details").select("store_id, phone, opening_hours, notes, updated_at").in("store_id", storeIds)
      : Promise.resolve({ data: [] }),
    userIds.length ? supabase.from("profiles").select("id, email").in("id", userIds) : Promise.resolve({ data: [] }),
  ]);
  const storeById = new Map(((stores.data ?? []) as StoreListing[]).map((s) => [s.id, s]));
  const detailsById = new Map(((details.data ?? []) as (StoreDetails & { store_id: number })[]).map((d) => [d.store_id, d]));
  const emailById = new Map(((people.data ?? []) as { id: string; email: string | null }[]).map((p) => [p.id, p.email]));

  return (
    <>
      <header className="border-b border-rule pb-6">
        <p className="stamp text-ink-2">Admin</p>
        <h1 className="mt-3 text-5xl font-bold">Review queue</h1>
        <p className="mt-2 text-ink-2">
          {formatCount(claims.data?.length ?? 0)} claims and {formatCount(suggestions.data?.length ?? 0)} suggestions waiting.
        </p>
      </header>

      <section className="mt-10" aria-labelledby="claims-heading">
        <h2 id="claims-heading" className="text-3xl font-bold">
          Ownership claims
        </h2>
        {(claims.data ?? []).length === 0 ? (
          <p className="mt-3 text-ink-2">Nothing to review.</p>
        ) : (
          <ul className="mt-4 space-y-4">
            {claims.data!.map((c) => {
              const store = storeById.get(c.store_id);
              return (
                <li key={c.id} className="rounded-xl border border-rule bg-card p-5">
                  <div className="flex flex-wrap items-center gap-3">
                    {store && <span className="stamp text-green">{store.store_code}</span>}
                    {store ? (
                      <Link href={`/store/${store.slug}`} className="font-medium hover:underline">
                        {store.address}, {store.district_name}
                      </Link>
                    ) : (
                      <span className="text-ink-3">Store #{c.store_id} (no longer listed)</span>
                    )}
                  </div>
                  <p className="mt-2 text-sm text-ink-3">
                    From {emailById.get(c.user_id) ?? "unknown user"} · {formatDate(c.created_at)}
                  </p>
                  <blockquote className="mt-3 border-l-4 border-highlight pl-3 text-ink-2">{c.message}</blockquote>
                  <form action={reviewClaim} className="mt-4 flex flex-wrap items-end gap-3">
                    <input type="hidden" name="id" value={c.id} />
                    <label className="min-w-64 flex-1">
                      <span className="mb-1 block text-sm font-medium">Note to the claimant (optional)</span>
                      <input name="note" maxLength={500} className="field" placeholder="e.g. Please add your licence number" />
                    </label>
                    <button name="decision" value="approve" className="btn btn-primary">
                      Approve
                    </button>
                    <button name="decision" value="reject" className="btn btn-ghost">
                      Reject
                    </button>
                  </form>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="mt-12" aria-labelledby="suggestions-heading">
        <h2 id="suggestions-heading" className="text-3xl font-bold">
          Suggested edits
        </h2>
        {(suggestions.data ?? []).length === 0 ? (
          <p className="mt-3 text-ink-2">Nothing to review.</p>
        ) : (
          <ul className="mt-4 space-y-4">
            {suggestions.data!.map((s) => {
              const store = storeById.get(s.store_id);
              const current = detailsById.get(s.store_id)?.[s.field as keyof typeof FIELD] ?? null;
              return (
                <li key={s.id} className="rounded-xl border border-rule bg-card p-5">
                  <div className="flex flex-wrap items-center gap-3">
                    {store && <span className="stamp text-green">{store.store_code}</span>}
                    <span className="font-medium">{FIELD[s.field as keyof typeof FIELD]}</span>
                    <span className="text-sm text-ink-3">
                      from {emailById.get(s.user_id) ?? "unknown user"} · {formatDate(s.created_at)}
                    </span>
                  </div>
                  <dl className="mt-3 grid gap-3 sm:grid-cols-2">
                    <div>
                      <dt className="text-sm text-ink-3">Now</dt>
                      <dd className="text-ink-2">{current ?? <em>empty</em>}</dd>
                    </div>
                    <div>
                      <dt className="text-sm text-ink-3">Suggested</dt>
                      <dd className="marker font-medium">{s.value}</dd>
                    </div>
                  </dl>
                  <form action={reviewSuggestion} className="mt-4 flex gap-3">
                    <input type="hidden" name="id" value={s.id} />
                    <button name="decision" value="approve" className="btn btn-primary">
                      Apply
                    </button>
                    <button name="decision" value="reject" className="btn btn-ghost">
                      Reject
                    </button>
                  </form>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="mt-12" aria-labelledby="imports-heading">
        <h2 id="imports-heading" className="text-3xl font-bold">
          Data imports
        </h2>
        <div className="mt-4 overflow-x-auto rounded-xl border border-rule bg-card">
          <table className="w-full text-left text-[15px]">
            <thead className="border-b border-rule text-sm text-ink-3">
              <tr>
                <th className="p-3 font-medium">Started</th>
                <th className="p-3 font-medium">Source</th>
                <th className="p-3 font-medium">Status</th>
                <th className="p-3 text-right font-medium">Rows</th>
                <th className="p-3 text-right font-medium">Added</th>
                <th className="p-3 text-right font-medium">Changed</th>
                <th className="p-3 text-right font-medium">Hidden</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-rule font-mono text-sm">
              {(runs.data ?? []).map((r) => (
                <tr key={r.id}>
                  <td className="p-3 font-sans">{formatDate(r.started_at)}</td>
                  <td className="p-3">{r.source}</td>
                  <td className={`p-3 ${r.status === "failed" ? "text-danger" : ""}`} title={r.error ?? undefined}>
                    {r.status}
                  </td>
                  <td className="p-3 text-right">{formatCount(r.rows_seen)}</td>
                  <td className="p-3 text-right">{formatCount(r.inserted)}</td>
                  <td className="p-3 text-right">{formatCount(r.updated)}</td>
                  <td className="p-3 text-right">{formatCount(r.deactivated)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
