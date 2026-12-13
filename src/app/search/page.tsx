import type { Metadata } from "next";
import { Suspense } from "react";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { NearMeButton } from "@/components/near-me-button";
import { AreaSearch, PinSearch } from "@/components/pin-search";
import { StoreList } from "@/components/store-card";
import { searchStores } from "@/lib/data";
import { isPin } from "@/lib/format";

export const metadata: Metadata = {
  title: "Search Jan Aushadhi Kendras",
  description: "Search Jan Aushadhi Kendras by PIN code, area, district or store code.",
  robots: { index: false, follow: true },
};

export default function SearchPage({ searchParams }: PageProps<"/search">) {
  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <Breadcrumbs items={[{ label: "Search" }]} />
      <Suspense fallback={<SearchForms q="" />}>
        <Results searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

function SearchForms({ q }: { q: string }) {
  return (
    <div className="mt-6 grid gap-6 rounded-2xl border border-rule bg-card p-5 sm:p-6 lg:grid-cols-[auto_1fr] lg:items-end">
      <PinSearch key={`pin-${q}`} initial={isPin(q) ? q : ""} />
      <div className="space-y-3">
        <AreaSearch key={`area-${q}`} initial={isPin(q) ? "" : q} />
        <NearMeButton />
      </div>
    </div>
  );
}

async function Results({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const raw = (await searchParams).q;
  const q = (Array.isArray(raw) ? raw[0] : (raw ?? "")).trim().slice(0, 80);
  const stores = q.length >= 2 ? await searchStores(q) : [];

  return (
    <>
      <SearchForms q={q} />
      <section className="mt-10" aria-live="polite">
        {q.length < 2 ? (
          <p className="text-lg text-ink-2">Enter a six-digit PIN code, or at least two letters of an area or district.</p>
        ) : stores.length === 0 ? (
          <div className="max-w-2xl">
            <h1 className="text-4xl font-bold">No Kendras match “{q}”</h1>
            <p className="mt-3 text-lg text-ink-2">
              {isPin(q)
                ? "No store lists this exact PIN code. Try your location instead, or a nearby district's name."
                : "Check the spelling, or try the district name or a PIN code."}
            </p>
          </div>
        ) : (
          <>
            <h1 className="mb-6 text-4xl font-bold">
              {stores.length === 40 ? "40+" : stores.length} {stores.length === 1 ? "Kendra" : "Kendras"} for{" "}
              <span className="marker">“{q}”</span>
            </h1>
            <StoreList stores={stores} />
          </>
        )}
      </section>
    </>
  );
}
