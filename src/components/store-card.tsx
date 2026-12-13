import Link from "next/link";
import { formatKm, storeTitle } from "@/lib/format";

type CardStore = {
  slug: string;
  store_code: string;
  address: string;
  pin_code: string | null;
  district_name: string;
  state_name: string;
  distance_km?: number;
};

export function StoreCard({ store, index }: { store: CardStore; index?: number }) {
  return (
    <li
      className="animate-rise"
      style={index !== undefined ? { animationDelay: `${Math.min(index, 12) * 30}ms` } : undefined}
    >
      <Link
        href={`/store/${store.slug}`}
        className="group grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 rounded-xl border border-rule bg-card p-4 transition-colors hover:border-green"
      >
        <span className="flex flex-wrap items-center gap-2">
          <span className="stamp text-green">{store.store_code}</span>
          {store.pin_code && <span className="font-mono text-sm text-ink-3">{store.pin_code}</span>}
        </span>
        {store.distance_km !== undefined ? (
          <span className="marker self-start font-display text-lg font-semibold whitespace-nowrap">
            {formatKm(store.distance_km)}
          </span>
        ) : (
          <span aria-hidden className="self-start text-xl text-ink-3 transition-transform group-hover:translate-x-1">
            →
          </span>
        )}
        <span className="col-span-2 font-display text-xl leading-tight font-semibold [font-variation-settings:'wdth'_85]">
          {storeTitle(store)}
        </span>
        <span className="col-span-2 text-[15px] text-ink-2">{store.address}</span>
      </Link>
    </li>
  );
}

export function StoreList({ stores }: { stores: CardStore[] }) {
  return (
    <ul className="grid gap-3 md:grid-cols-2">
      {stores.map((s, i) => (
        <StoreCard key={s.slug} store={s} index={i} />
      ))}
    </ul>
  );
}
