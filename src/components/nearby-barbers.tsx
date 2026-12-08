"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { LocateFixed } from "lucide-react";
import { ShopMap, type MapShop } from "./shop-map";
import { Card, buttonClass, cx } from "./ui";

type Point = { lat: number; lng: number };
export type NearbyShop = MapShop & { price: string | null };

function km(a: Point, b: Point) {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/**
 * Barbers who offer the top pick, around the visitor. The position stays in the browser: it is
 * only used here to measure distances and is never sent to the server.
 */
export function NearbyBarbers({ shops, serviceKey, serviceLabel, consultationId }: { shops: NearbyShop[]; serviceKey: string; serviceLabel: string; consultationId: string }) {
  const [me, setMe] = useState<Point | null>(null);
  const [radius, setRadius] = useState(5);
  const [error, setError] = useState("");
  const [locating, setLocating] = useState(false);

  const list = useMemo(() => {
    const withDistance = shops.map((s) => ({ ...s, km: me ? km(me, s) : null }));
    const inRange = me ? withDistance.filter((s) => (s.km ?? 0) <= radius) : withDistance;
    return inRange.sort((a, b) => (a.km ?? 0) - (b.km ?? 0));
  }, [shops, me, radius]);

  const locate = () => {
    setError("");
    if (!("geolocation" in navigator)) return setError("This browser can’t share a location. Click the map instead.");
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        setMe({ lat: pos.coords.latitude, lng: pos.coords.longitude });
      },
      (err) => {
        setLocating(false);
        setError(err.code === err.PERMISSION_DENIED ? "Location is blocked for this site. Click the map to set where you are." : "Couldn’t get your location. Click the map instead.");
      },
      { timeout: 10_000, maximumAge: 300_000 },
    );
  };

  const searchHref = `/search?service=${serviceKey}${me ? `&lat=${me.lat.toFixed(5)}&lng=${me.lng.toFixed(5)}&radius=${radius}` : ""}`;

  return (
    <section aria-labelledby="near-h" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="near-h" className="font-display text-[32px] leading-tight">Barbers near you for a {serviceLabel.toLowerCase()}</h2>
          <p className="mt-1 text-sm text-ink-muted">Your location stays in this browser. It is only used to measure distances.</p>
        </div>
        <button type="button" onClick={locate} disabled={locating} className={cx(buttonClass({ variant: "secondary", size: "sm" }), "gap-2")}>
          <LocateFixed aria-hidden="true" className="size-4" />
          {locating ? "Finding you…" : me ? "Update my location" : "Use my location"}
        </button>
      </div>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <ShopMap shops={list} center={me} radiusKm={me ? radius : null} onPick={setMe} label={`Map of barbers offering ${serviceLabel}; click to set where you are`} className="h-[340px]" />
        <Card className="flex flex-col gap-3 p-5">
          <div className="flex items-baseline justify-between">
            <label htmlFor="near-radius" className="text-sm font-medium">Radius</label>
            <output htmlFor="near-radius" className="tabular text-sm text-ink-muted">{radius} km</output>
          </div>
          <input id="near-radius" type="range" min={1} max={25} value={radius} onChange={(e) => setRadius(Number(e.target.value))} disabled={!me} className="h-11 w-full cursor-pointer accent-action disabled:cursor-not-allowed disabled:opacity-50" />
          {!me && <p className="text-[13px] text-ink-muted">Use your location or click the map to filter by distance.</p>}
          <p className="text-sm text-ink-muted" aria-live="polite">{list.length} {list.length === 1 ? "shop" : "shops"}{me ? ` within ${radius} km` : ""}</p>
          <ul className="flex flex-col divide-y divide-line">
            {list.slice(0, 4).map((s) => (
              <li key={s.slug} className="flex items-center justify-between gap-3 py-2.5">
                <div className="min-w-0">
                  <Link href={`/shops/${s.slug}/book?consultation=${consultationId}`} className="block truncate font-medium hover:underline">{s.name}</Link>
                  <span className="text-[13px] text-ink-muted">{s.area}{s.km != null ? ` · ${s.km.toFixed(1)} km` : ""}</span>
                </div>
                {s.price && <span className="tabular shrink-0 text-sm">{s.price}</span>}
              </li>
            ))}
          </ul>
          {list.length === 0 && <p className="text-sm">No shop offers this within {radius} km yet. Widen the radius.</p>}
          <Link href={searchHref} className="mt-auto text-sm font-medium underline decoration-brass/50 underline-offset-4 hover:decoration-ink">See them all in search</Link>
        </Card>
      </div>
    </section>
  );
}
