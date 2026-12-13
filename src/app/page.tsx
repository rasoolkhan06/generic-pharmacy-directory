import Link from "next/link";
import { NearMeButton } from "@/components/near-me-button";
import { AreaSearch, PinSearch } from "@/components/pin-search";
import { StateIndex } from "@/components/state-index";
import { getStates, getStats } from "@/lib/data";
import { formatCount, formatDate } from "@/lib/format";

export default async function Home() {
  const [stats, states] = await Promise.all([getStats(), getStates()]);

  return (
    <>
      <section className="relative overflow-hidden border-b border-rule">
        <div className="mx-auto grid max-w-6xl gap-10 px-4 pt-10 pb-14 sm:px-6 sm:pt-16 lg:grid-cols-[1.25fr_1fr] lg:gap-16">
          <div className="animate-rise">
            <p className="text-sm font-semibold tracking-[0.18em] text-green uppercase">Jan Aushadhi Kendra finder</p>
            <h1 className="mt-3 text-[2.9rem] font-bold sm:text-7xl">
              Generic medicines, <span className="marker">near&nbsp;you.</span>
            </h1>
            <p className="mt-5 max-w-xl text-lg text-ink-2">
              Jan Aushadhi Kendras sell quality generic medicines, often at a fraction of the branded price. Find
              one of {formatCount(stats.stores)} stores by PIN code, by area, or from where you stand.
            </p>

            <div className="mt-8 space-y-6 rounded-2xl border border-rule bg-card p-5 shadow-[0_1px_0_var(--color-rule),0_12px_30px_-18px_rgb(20_33_28/0.35)] sm:p-6">
              <PinSearch />
              <div className="flex items-center gap-3 text-sm text-ink-3">
                <span className="h-px flex-1 bg-rule" />
                or
                <span className="h-px flex-1 bg-rule" />
              </div>
              <AreaSearch />
              <NearMeButton />
            </div>
          </div>

          <aside className="animate-rise self-end [animation-delay:120ms]" aria-label="Directory at a glance">
            <dl className="grid grid-cols-3 border-y-2 border-ink lg:grid-cols-1">
              <Stat label="stores listed" value={formatCount(stats.stores)} />
              <Stat label="states & UTs" value={formatCount(stats.states)} />
              <Stat label="districts" value={formatCount(stats.districts)} />
            </dl>
            <p className="mt-3 text-sm text-ink-3">
              Locations last refreshed {formatDate(stats.lastRefreshed)}. Owners can add phone numbers and hours.
            </p>
          </aside>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6" aria-labelledby="states-heading">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
          <h2 id="states-heading" className="text-4xl font-bold">
            Browse by state
          </h2>
          <Link href="/states" className="text-green underline">
            All states and union territories
          </Link>
        </div>
        <StateIndex states={states} />
      </section>

      <section className="mx-auto max-w-6xl px-4 sm:px-6" aria-labelledby="owners-heading">
        <div className="grid gap-6 rounded-2xl bg-green p-6 text-paper sm:p-10 md:grid-cols-[1fr_auto] md:items-center">
          <div>
            <h2 id="owners-heading" className="text-3xl font-bold sm:text-4xl">
              Run a Kendra? Put your hours on the map.
            </h2>
            <p className="mt-3 max-w-2xl text-paper/85">
              Find your store, sign in and claim it. Once we check your claim, you can add a business phone number,
              opening hours and notes for your customers.
            </p>
          </div>
          <Link href="/signup" className="btn bg-highlight text-ink hover:bg-paper">
            Create an owner account
          </Link>
        </div>
      </section>
    </>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col-reverse border-rule py-4 not-last:border-r lg:not-last:border-r-0 lg:not-last:border-b lg:py-5">
      <dt className="text-center text-sm text-ink-2 lg:text-left">{label}</dt>
      <dd className="text-center font-display text-4xl font-bold [font-variation-settings:'wdth'_75] sm:text-5xl lg:text-left">
        {value}
      </dd>
    </div>
  );
}
