import type { Metadata } from "next";
import { Suspense } from "react";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { NearMeButton } from "@/components/near-me-button";
import { PinSearch } from "@/components/pin-search";
import { StoreList } from "@/components/store-card";
import { getNearby } from "@/lib/data";

export const metadata: Metadata = {
  title: "Jan Aushadhi Kendras near you",
  description: "Find the Jan Aushadhi Kendras closest to where you are.",
  robots: { index: false, follow: true },
};

export default function NearPage({ searchParams }: PageProps<"/near">) {
  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <Breadcrumbs items={[{ label: "Near you" }]} />
      <Suspense fallback={<p className="mt-8 text-lg text-ink-2">Finding Kendras near you…</p>}>
        <Nearby searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

function coordinate(value: string | string[] | undefined, min: number, max: number) {
  const n = Number(Array.isArray(value) ? value[0] : value);
  return Number.isFinite(n) && n >= min && n <= max ? n : null;
}

async function Nearby({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  // Rough bounding box for India; anything outside it has no Kendras to show.
  const lat = coordinate(sp.lat, 6, 37.6);
  const lng = coordinate(sp.lng, 68, 97.5);

  if (lat === null || lng === null) {
    return (
      <div className="mt-8 max-w-2xl space-y-6">
        <h1 className="text-5xl font-bold">Kendras near you</h1>
        <p className="text-lg text-ink-2">
          {sp.lat || sp.lng
            ? "That location is outside India, or not a valid position."
            : "Share your location once and we'll list the closest stores. It isn't stored."}
        </p>
        <NearMeButton />
        <div className="border-t border-rule pt-6">
          <PinSearch />
        </div>
      </div>
    );
  }

  const stores = await getNearby(lat, lng);
  return (
    <>
      <header className="mt-6 mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-5xl font-bold">{stores.length > 0 ? "Closest Kendras" : "None within 25 km"}</h1>
          <p className="mt-2 text-ink-2">
            {stores.length > 0
              ? "Straight-line distance from your location. Roads may be longer."
              : "There's no Kendra in the directory within 25 km of you. Try a PIN code from a nearby town."}
          </p>
        </div>
        <NearMeButton />
      </header>
      {stores.length > 0 ? <StoreList stores={stores} /> : <PinSearch />}
    </>
  );
}
