import Link from "next/link";
import type { StateSummary } from "@/lib/data";
import { formatCount } from "@/lib/format";

/** An index page from a field guide: name, dotted leader, count. */
export function StateIndex({ states }: { states: StateSummary[] }) {
  return (
    <ul className="columns-1 gap-10 sm:columns-2 lg:columns-3">
      {states.map((s) => (
        <li key={s.id} className="break-inside-avoid">
          <Link
            href={`/state/${s.slug}`}
            className="group flex items-baseline gap-2 border-b border-transparent py-1.5 hover:border-ink"
          >
            <span className="font-medium group-hover:text-green">{s.name}</span>
            <span aria-hidden className="flex-1 translate-y-[-4px] border-b-2 border-dotted border-rule" />
            <span className="font-mono text-sm text-ink-2">{formatCount(s.store_count)}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
