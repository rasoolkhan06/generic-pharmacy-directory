"use client";

import { useEffect, useRef, useState } from "react";
import "maplibre-gl/dist/maplibre-gl.css";

/**
 * A small interactive map from OpenFreeMap tiles (free, no key). MapLibre is loaded only when the map
 * scrolls into view, so store pages stay light on slow connections.
 */
export function StoreMap({ lat, lng, label }: { lat: number; lng: number; label: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    let map: import("maplibre-gl").Map | undefined;
    let cancelled = false;

    const observer = new IntersectionObserver(
      async ([entry]) => {
        if (!entry.isIntersecting) return;
        observer.disconnect();
        try {
          const maplibre = await import("maplibre-gl");
          if (cancelled) return;
          map = new maplibre.Map({
            container: el,
            style: "https://tiles.openfreemap.org/styles/positron",
            center: [lng, lat],
            zoom: 15,
            cooperativeGestures: true,
            attributionControl: { compact: true },
          });
          map.addControl(new maplibre.NavigationControl({ showCompass: false }), "top-right");
          // MapLibre positions the marker element with its own transform, so the rotated drop is a child.
          const pin = document.createElement("div");
          pin.setAttribute("aria-hidden", "true");
          pin.innerHTML = '<div class="store-pin"></div>';
          new maplibre.Marker({ element: pin, anchor: "bottom" }).setLngLat([lng, lat]).addTo(map);
          map.on("error", () => setFailed(true));
        } catch {
          setFailed(true);
        }
      },
      { rootMargin: "200px" },
    );
    observer.observe(el);
    return () => {
      cancelled = true;
      observer.disconnect();
      map?.remove();
    };
  }, [lat, lng]);

  return (
    <div className="relative overflow-hidden rounded-xl border border-rule bg-paper-2">
      <div ref={box} role="img" aria-label={`Map showing ${label}`} className="h-72 w-full sm:h-80" />
      {failed && (
        <p className="absolute inset-x-0 bottom-0 bg-card/95 px-3 py-2 text-sm text-ink-2">
          The map couldn&apos;t load. Use the directions link instead.
        </p>
      )}
    </div>
  );
}
