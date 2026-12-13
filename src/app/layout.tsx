import type { Metadata, Viewport } from "next";
import { Anek_Latin, IBM_Plex_Mono, Mukta } from "next/font/google";
import Link from "next/link";
import { Suspense } from "react";
import { UserMenu } from "@/components/user-menu";
import { env } from "@/lib/env";
import "./globals.css";

const anek = Anek_Latin({ subsets: ["latin"], variable: "--font-anek", axes: ["wdth"] });
const mukta = Mukta({ subsets: ["latin"], variable: "--font-mukta", weight: ["400", "500", "600", "700"] });
const plexMono = IBM_Plex_Mono({ subsets: ["latin"], variable: "--font-plex-mono", weight: ["400", "500"] });

export const metadata: Metadata = {
  metadataBase: new URL(env.siteUrl),
  title: {
    default: "Generic Pharmacy Directory: find a Jan Aushadhi Kendra near you",
    template: "%s · Generic Pharmacy Directory",
  },
  description:
    "Find a Jan Aushadhi Kendra (generic medicine store) by PIN code, district or your location. An independent, unofficial directory built on public store data.",
  applicationName: "Generic Pharmacy Directory",
  openGraph: { type: "website", siteName: "Generic Pharmacy Directory", locale: "en_IN" },
};

export const viewport: Viewport = {
  themeColor: "#0b6e4f",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en-IN" className={`${anek.variable} ${mukta.variable} ${plexMono.variable} antialiased`}>
      <body className="flex min-h-dvh flex-col">
        <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:m-2 focus:bg-card focus:p-2">
          Skip to content
        </a>
        <p className="bg-ink px-4 py-1.5 text-center text-[13px] leading-snug text-paper">
          <strong className="font-semibold">Unofficial.</strong> An independent directory, not affiliated with PMBI or
          the Government of India.
        </p>
        <header className="border-b border-rule">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
            <Link href="/" className="group flex items-center gap-2.5 no-underline">
              <Mark />
              <span className="font-display text-[1.35rem] leading-none font-semibold [font-variation-settings:'wdth'_80]">
                Generic Pharmacy
                <span className="block text-[0.7rem] font-medium tracking-[0.22em] text-ink-3 uppercase">Directory</span>
              </span>
            </Link>
            <nav className="flex items-center gap-1 text-[15px] sm:gap-3">
              <Link href="/states" className="hidden rounded-lg px-3 py-2 hover:bg-paper-2 sm:block">
                Browse states
              </Link>
              <Suspense fallback={<span className="h-10 w-20" aria-hidden />}>
                <UserMenu />
              </Suspense>
            </nav>
          </div>
        </header>
        <main id="main" className="flex-1">
          {children}
        </main>
        <Footer />
      </body>
    </html>
  );
}

/** A plus inside a pill: reads as "pharmacy" without borrowing any official emblem. */
function Mark() {
  return (
    <svg width="34" height="34" viewBox="0 0 34 34" aria-hidden className="shrink-0">
      <rect x="1" y="1" width="32" height="32" rx="9" fill="var(--color-green)" />
      <path d="M14 8h6v6h6v6h-6v6h-6v-6H8v-6h6z" fill="var(--color-paper)" />
      <circle cx="26.5" cy="7.5" r="3.5" fill="var(--color-highlight)" />
    </svg>
  );
}

function Footer() {
  return (
    <footer className="mt-16 border-t border-rule bg-paper-2/60">
      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 text-[15px] text-ink-2 sm:grid-cols-[1.4fr_1fr_1fr] sm:px-6">
        <div>
          <p className="font-display text-lg font-semibold text-ink">Generic Pharmacy Directory</p>
          <p className="mt-2 max-w-md">
            Independent directory · not affiliated with PMBI (Pharmaceuticals &amp; Medical Devices Bureau of India) or
            the Government of India. Store locations come from the public Jan Aushadhi store locator and are refreshed
            monthly. Always call ahead before you travel.
          </p>
        </div>
        <div>
          <p className="font-semibold text-ink">Find</p>
          <ul className="mt-2 space-y-1.5">
            <li>
              <Link href="/states" className="hover:underline">
                All states
              </Link>
            </li>
            <li>
              <Link href="/near" className="hover:underline">
                Stores near me
              </Link>
            </li>
            <li>
              <Link href="/search" className="hover:underline">
                Search by PIN or area
              </Link>
            </li>
          </ul>
        </div>
        <div>
          <p className="font-semibold text-ink">Run a Kendra?</p>
          <ul className="mt-2 space-y-1.5">
            <li>Find your store, then claim it to add a phone number and opening hours.</li>
            <li>
              <Link href="/about" className="hover:underline">
                About this site
              </Link>
            </li>
          </ul>
        </div>
      </div>
    </footer>
  );
}
