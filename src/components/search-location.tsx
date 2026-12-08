"use client";

import { useState, useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { LocateFixed, MousePointerClick } from "lucide-react";
import { ShopMap, type MapShop } from "./shop-map";
import { buttonClass, cx } from "./ui";

type Point = { lat: number; lng: number };

/** Radius filter as a slider; its value travels in the search form like any other field. */
export function RadiusField({ defaultValue }: { defaultValue: number }) {
  const [km, setKm] = useState(defaultValue);
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between">
        <label htmlFor="radius" className="text-sm font-medium">Radius</label>
        <output htmlFor="radius" className="tabular text-sm text-ink-muted">{km} km</output>
      </div>
      <input
        id="radius"
        name="radius"
        type="range"
        min={1}
        max={25}
        step={1}
        value={km}
        onChange={(e) => setKm(Number(e.target.value))}
        className="h-11 w-full cursor-pointer accent-action"
      />
    </div>
  );
}

/**
 * The results map. "Use my location" asks the browser for the visitor's position, and a click on
 * the map searches around that point; both write lat/lng into the URL, so the server filters.
 */
export function SearchMap({ shops, center, radiusKm, centreLabel }: { shops: MapShop[]; center: Point | null; radiusKm: number | null; centreLabel: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");

  const go = (p: Point) => {
    const next = new URLSearchParams(params.toString());
    next.set("lat", p.lat.toFixed(5));
    next.set("lng", p.lng.toFixed(5));
    next.delete("area");
    if (!next.get("radius")) next.set("radius", "5");
    startTransition(() => router.replace(`${pathname}?${next.toString()}`, { scroll: false }));
  };

  const locate = () => {
    setError("");
    if (!("geolocation" in navigator)) return setError("This browser can’t share a location. Click the map instead.");
    navigator.geolocation.getCurrentPosition(
      (pos) => go({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
      (err) =>
        setError(
          err.code === err.PERMISSION_DENIED
            ? "Location is blocked for this site. Allow it in the browser, or click the map to search there."
            : "Couldn’t get your location. Click the map to search there instead.",
        ),
      { enableHighAccuracy: false, timeout: 10_000, maximumAge: 300_000 },
    );
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={locate} disabled={pending} className={cx(buttonClass({ variant: "secondary", size: "sm" }), "gap-2")}>
          <LocateFixed aria-hidden="true" className="size-4" />
          {pending ? "Searching…" : "Use my location"}
        </button>
        <span className="inline-flex items-center gap-1.5 text-[13px] text-ink-muted">
          <MousePointerClick aria-hidden="true" className="size-3.5" />
          {centreLabel}
        </span>
      </div>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      <ShopMap shops={shops} center={center} radiusKm={radiusKm} onPick={go} label="Map of matching barbershops; click to search around a point" />
    </div>
  );
}
