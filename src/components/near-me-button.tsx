"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

type State = { kind: "idle" } | { kind: "locating" } | { kind: "error"; message: string };

const MESSAGES: Record<number, string> = {
  1: "Location permission was denied. Search by PIN code instead, or allow location for this site.",
  2: "Your location isn't available right now. Try again, or search by PIN code.",
  3: "Finding your location took too long. Try again, or search by PIN code.",
};

/** Asks the browser for a position once, then hands rounded coordinates to the /near page. */
export function NearMeButton({ className = "" }: { className?: string }) {
  const router = useRouter();
  const [state, setState] = useState<State>({ kind: "idle" });

  function locate() {
    if (!("geolocation" in navigator)) {
      setState({ kind: "error", message: "This browser can't share a location. Search by PIN code instead." });
      return;
    }
    setState({ kind: "locating" });
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        // Three decimals is about 100 m: close enough to rank stores, coarse enough not to pin a home.
        const lat = coords.latitude.toFixed(3);
        const lng = coords.longitude.toFixed(3);
        router.push(`/near?lat=${lat}&lng=${lng}`);
      },
      (err) => setState({ kind: "error", message: MESSAGES[err.code] ?? MESSAGES[2] }),
      { enableHighAccuracy: false, timeout: 15000, maximumAge: 300000 },
    );
  }

  return (
    <div className={className}>
      <button type="button" onClick={locate} disabled={state.kind === "locating"} className="btn btn-ghost w-full sm:w-auto">
        <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden fill="none" stroke="currentColor" strokeWidth="2.2">
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v3M12 19v3M2 12h3M19 12h3" strokeLinecap="round" />
        </svg>
        {state.kind === "locating" ? "Finding you…" : "Use my location"}
      </button>
      <p role="status" aria-live="polite" className="mt-2 text-sm text-danger empty:hidden">
        {state.kind === "error" ? state.message : ""}
      </p>
    </div>
  );
}
