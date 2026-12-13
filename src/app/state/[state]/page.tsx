import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { getState, getStates } from "@/lib/data";
import { formatCount } from "@/lib/format";
import { atLeastOne, PLACEHOLDER_SLUG } from "@/lib/static-params";

export async function generateStaticParams() {
  const states = await getStates();
  return atLeastOne(states.map((s) => ({ state: s.slug })), { state: PLACEHOLDER_SLUG });
}

export async function generateMetadata({ params }: PageProps<"/state/[state]">): Promise<Metadata> {
  const { state: slug } = await params;
  const data = await getState(slug);
  if (!data) return { title: "State not found", robots: { index: false } };
  return {
    title: `Jan Aushadhi Kendras in ${data.state.name}`,
    description: `${formatCount(data.state.store_count)} Jan Aushadhi Kendras across ${data.districts.length} districts of ${data.state.name}. Pick a district to see addresses and maps.`,
    alternates: { canonical: `/state/${slug}` },
  };
}

export default function StatePage({ params }: PageProps<"/state/[state]">) {
  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <Suspense fallback={<div className="h-40 animate-pulse rounded-xl bg-paper-2" />}>
        <StateView params={params} />
      </Suspense>
    </div>
  );
}

async function StateView({ params }: { params: Promise<{ state: string }> }) {
  const { state: slug } = await params;
  const data = await getState(slug);
  if (!data) notFound();
  const { state, districts } = data;
  const max = Math.max(...districts.map((d) => d.store_count), 1);

  return (
    <>
      <Breadcrumbs items={[{ href: "/states", label: "States" }, { label: state.name }]} />
      <header className="mt-6 mb-8 animate-rise">
        <h1 className="text-5xl font-bold sm:text-6xl">{state.name}</h1>
        <p className="mt-3 text-lg text-ink-2">
          <span className="marker font-semibold text-ink">{formatCount(state.store_count)} Kendras</span> in{" "}
          {districts.length} {districts.length === 1 ? "district" : "districts"}.
        </p>
      </header>
      <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {districts.map((d) => (
          <li key={d.id}>
            <Link
              href={`/state/${state.slug}/${d.slug}`}
              className="group block rounded-lg border border-rule bg-card px-4 py-3 hover:border-green"
            >
              <span className="flex items-baseline justify-between gap-3">
                <span className="font-medium group-hover:text-green">{d.name}</span>
                <span className="font-mono text-sm text-ink-2">{formatCount(d.store_count)}</span>
              </span>
              {/* A thin bar: how this district compares with the busiest one in the state. */}
              <span aria-hidden className="mt-2 block h-1 rounded-full bg-paper-2">
                <span className="block h-1 rounded-full bg-green" style={{ width: `${(d.store_count / max) * 100}%` }} />
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
