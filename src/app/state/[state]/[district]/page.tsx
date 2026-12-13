import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { StoreList } from "@/components/store-card";
import { getDistrict, getDistrictPaths } from "@/lib/data";
import { formatCount } from "@/lib/format";
import { atLeastOne, PLACEHOLDER_SLUG } from "@/lib/static-params";

/** Both segments at once: the state route above is a page, not a layout, so it passes no params down. */
export async function generateStaticParams() {
  const paths = await getDistrictPaths();
  return atLeastOne(
    paths.map((p) => ({ state: p.state_slug, district: p.slug })),
    { state: PLACEHOLDER_SLUG, district: PLACEHOLDER_SLUG },
  );
}

export async function generateMetadata({ params }: PageProps<"/state/[state]/[district]">): Promise<Metadata> {
  const { state, district } = await params;
  const data = await getDistrict(state, district);
  if (!data) return { title: "District not found", robots: { index: false } };
  const d = data.district;
  return {
    title: `Jan Aushadhi Kendras in ${d.name}, ${d.state_name}`,
    description: `Addresses, PIN codes and maps for ${formatCount(d.store_count)} Jan Aushadhi Kendras in ${d.name} district, ${d.state_name}.`,
    alternates: { canonical: `/state/${state}/${district}` },
  };
}

export default function DistrictPage({ params }: PageProps<"/state/[state]/[district]">) {
  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <Suspense fallback={<div className="h-40 animate-pulse rounded-xl bg-paper-2" />}>
        <DistrictView params={params} />
      </Suspense>
    </div>
  );
}

async function DistrictView({ params }: { params: Promise<{ state: string; district: string }> }) {
  const { state, district } = await params;
  const data = await getDistrict(state, district);
  if (!data) notFound();
  const { district: d, stores } = data;

  return (
    <>
      <Breadcrumbs
        items={[
          { href: "/states", label: "States" },
          { href: `/state/${d.state_slug}`, label: d.state_name },
          { label: d.name },
        ]}
      />
      <header className="mt-6 mb-8 animate-rise">
        <h1 className="text-5xl font-bold sm:text-6xl">{d.name}</h1>
        <p className="mt-3 text-lg text-ink-2">
          <span className="marker font-semibold text-ink">{formatCount(d.store_count)} Kendras</span> in {d.name}
          , {d.state_name}, sorted by PIN code.
        </p>
      </header>
      <StoreList stores={stores} />
      {stores.length < d.store_count && (
        <p className="mt-6 text-ink-2">
          Showing the first {formatCount(stores.length)}. Search by PIN code to narrow it down.
        </p>
      )}
    </>
  );
}
