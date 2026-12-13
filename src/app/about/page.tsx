import type { Metadata } from "next";
import Link from "next/link";
import { Breadcrumbs } from "@/components/breadcrumbs";

export const metadata: Metadata = {
  title: "About this directory",
  description: "Who runs this unofficial Jan Aushadhi Kendra directory, where the data comes from, and what it leaves out.",
  alternates: { canonical: "/about" },
};

export default function AboutPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
      <Breadcrumbs items={[{ label: "About" }]} />
      <h1 className="mt-6 text-5xl font-bold">About this directory</h1>
      <div className="mt-6 space-y-5 text-lg text-ink-2 [&_h2]:mt-10 [&_h2]:text-3xl [&_h2]:font-bold [&_h2]:text-ink">
        <p>
          This is an <strong className="text-ink">independent, unofficial</strong> directory of Jan Aushadhi Kendras,
          the stores that sell generic medicines under the Pradhan Mantri Bhartiya Janaushadhi Pariyojana. It is not
          run by, endorsed by or affiliated with PMBI or the Government of India.
        </p>
        <h2>Where the data comes from</h2>
        <p>
          Store codes, addresses, PIN codes and map positions come from the public Jan Aushadhi store locator. An
          import job reads it once a month, adds new stores, updates changed ones and hides stores that have left
          the list.
        </p>
        <p>
          The locator also publishes a contact person&apos;s name and mobile number for each store. This site does not
          copy them. Phone numbers and opening hours here are added by verified store owners, or by visitors&apos;
          corrections that an admin has checked.
        </p>
        <h2>For store owners</h2>
        <p>
          Find your store, <Link href="/signup" className="text-green underline">create an account</Link> and claim
          it. Once a claim is approved you can add a business phone number, opening hours and notes.
        </p>
        <h2>Corrections</h2>
        <p>
          Wrong address or a closed store? Use &ldquo;Suggest a correction&rdquo; on the store&apos;s page. For the
          official list, check the government&apos;s own Jan Aushadhi website.
        </p>
      </div>
    </div>
  );
}
