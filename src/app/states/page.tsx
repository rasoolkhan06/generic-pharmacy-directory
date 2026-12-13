import type { Metadata } from "next";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { StateIndex } from "@/components/state-index";
import { getStates } from "@/lib/data";

export const metadata: Metadata = {
  title: "Jan Aushadhi Kendras by state",
  description: "Every state and union territory with a Jan Aushadhi Kendra, and how many stores each has.",
  alternates: { canonical: "/states" },
};

export default async function StatesPage() {
  const states = await getStates();
  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <Breadcrumbs items={[{ label: "States" }]} />
      <h1 className="mt-6 mb-8 text-5xl font-bold sm:text-6xl">States &amp; union territories</h1>
      <StateIndex states={states} />
    </div>
  );
}
