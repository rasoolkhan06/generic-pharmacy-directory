import Link from "next/link";
import { PinSearch } from "@/components/pin-search";

export default function NotFound() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
      <p className="stamp text-danger">404</p>
      <h1 className="mt-4 text-5xl font-bold">We couldn&apos;t find that page.</h1>
      <p className="mt-4 text-lg text-ink-2">
        The store may have closed or moved, or the link has a typo. Search by PIN code, or{" "}
        <Link href="/states" className="text-green underline">
          browse by state
        </Link>
        .
      </p>
      <div className="mt-8">
        <PinSearch />
      </div>
    </div>
  );
}
