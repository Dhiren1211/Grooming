"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import type { Map as LeafletMap, LayerGroup } from "leaflet";
import { BadgeCheck, Clock, Footprints, Languages, MapPin, MessageCircle, Star, X } from "lucide-react";
import { Monogram, buttonClass, cx } from "./ui";
import { MARKET, LANGUAGE_NAMES } from "@/lib/market";
import "leaflet/dist/leaflet.css";

/** A shop on the map. Everything past lat/lng feeds the profile card shown when its pin is clicked. */
export type MapShop = {
  slug: string;
  name: string;
  area: string;
  lat: number;
  lng: number;
  detail?: string;
  tagline?: string;
  address?: string;
  rating?: number | null;
  reviews?: number;
  priceFrom?: string | null;
  openNow?: boolean;
  verified?: boolean;
  walkins?: boolean;
  languages?: string;
  kind?: "shop" | "independent";
};
type Point = { lat: number; lng: number };

/**
 * OpenStreetMap tiles by default (no key). Production traffic should move to a tile provider
 * whose terms allow it: set NEXT_PUBLIC_MAP_TILE_URL and NEXT_PUBLIC_MAP_ATTRIBUTION.
 */
const TILE_URL = process.env.NEXT_PUBLIC_MAP_TILE_URL || "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const ATTRIBUTION =
  process.env.NEXT_PUBLIC_MAP_ATTRIBUTION || '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

/** The card that opens over the map when a pin is clicked. */
function ShopCardOverlay({ shop, onClose }: { shop: MapShop; onClose: () => void }) {
  const langs = shop.languages?.split(",").filter(Boolean).map((l) => LANGUAGE_NAMES[l] ?? l) ?? [];
  return (
    <div
      role="dialog"
      aria-label={`${shop.name} profile`}
      className="absolute inset-x-3 bottom-3 z-[500] mx-auto max-w-[400px] animate-[mapcard_.22s_ease-out] overflow-hidden rounded-2xl border border-line bg-paper text-ink shadow-[0_24px_60px_-20px_rgb(0_0_0/0.75)] sm:left-4 sm:right-auto sm:mx-0 sm:w-[380px]"
    >
      <div className="relative flex items-start gap-3 border-b border-line bg-sand/60 p-4">
        <Monogram name={shop.name} />
        <div className="min-w-0 flex-1 pr-8">
          <p className="flex items-center gap-1.5 font-display text-[22px] leading-tight">
            <span className="truncate">{shop.name}</span>
            {shop.verified && <BadgeCheck aria-label="Verified" className="size-4 shrink-0 text-brass" />}
          </p>
          <p className="mt-0.5 flex items-center gap-1 text-[13px] text-ink-muted">
            <MapPin aria-hidden="true" className="size-3.5" />
            {shop.area}
            {shop.detail ? ` · ${shop.detail}` : ""}
            {shop.kind === "independent" ? " · Independent" : ""}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close profile"
          className="absolute right-3 top-3 inline-flex size-8 items-center justify-center rounded-full text-ink-muted transition hover:bg-ivory hover:text-ink"
        >
          <X aria-hidden="true" className="size-4" />
        </button>
      </div>
      <div className="flex flex-col gap-3 p-4">
        {shop.tagline && <p className="text-[14px] leading-relaxed text-charcoal">{shop.tagline}</p>}
        <dl className="grid grid-cols-3 gap-2 text-center">
          <div className="rounded-xl bg-ivory px-2 py-2.5">
            <dt className="text-[11px] uppercase tracking-[0.1em] text-ink-muted">Rating</dt>
            <dd className="mt-0.5 flex items-center justify-center gap-1 text-[15px] font-semibold tabular">
              {shop.rating ? (
                <>
                  <Star aria-hidden="true" className="size-3.5 fill-brass text-brass" />
                  {shop.rating.toFixed(1)}
                  <span className="text-[12px] font-normal text-ink-muted">({shop.reviews})</span>
                </>
              ) : (
                <span className="text-[13px] font-normal text-ink-muted">New</span>
              )}
            </dd>
          </div>
          <div className="rounded-xl bg-ivory px-2 py-2.5">
            <dt className="text-[11px] uppercase tracking-[0.1em] text-ink-muted">From</dt>
            <dd className="mt-0.5 text-[15px] font-semibold tabular">{shop.priceFrom ?? "Ask"}</dd>
          </div>
          <div className="rounded-xl bg-ivory px-2 py-2.5">
            <dt className="text-[11px] uppercase tracking-[0.1em] text-ink-muted">Now</dt>
            <dd className={cx("mt-0.5 flex items-center justify-center gap-1 text-[14px] font-semibold", shop.openNow ? "text-ok" : "text-ink-muted")}>
              <Clock aria-hidden="true" className="size-3.5" />
              {shop.openNow ? "Open" : "Closed"}
            </dd>
          </div>
        </dl>
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-ink-muted">
          {langs.length > 0 && (
            <span className="inline-flex items-center gap-1.5">
              <Languages aria-hidden="true" className="size-3.5" />
              {langs.join(", ")}
            </span>
          )}
          {shop.walkins && (
            <span className="inline-flex items-center gap-1.5">
              <Footprints aria-hidden="true" className="size-3.5" />
              Walk-ins
            </span>
          )}
        </div>
        <div className="mt-1 grid grid-cols-[1fr_1fr_auto] gap-2">
          <Link href={`/shops/${encodeURIComponent(shop.slug)}`} className={buttonClass({ variant: "secondary", size: "sm" })}>
            View profile
          </Link>
          <Link href={`/shops/${encodeURIComponent(shop.slug)}/book`} className={buttonClass({ variant: "gold", size: "sm" })}>
            Book
          </Link>
          <Link
            href={`/shops/${encodeURIComponent(shop.slug)}/message`}
            aria-label={`Message ${shop.name}`}
            className={cx(buttonClass({ variant: "secondary", size: "sm" }), "px-3")}
          >
            <MessageCircle aria-hidden="true" className="size-4" />
          </Link>
        </div>
      </div>
    </div>
  );
}

/**
 * Shops as pins, the search centre as a dark dot and the radius as a circle. Clicking a pin opens
 * the shop's profile card over the map; `onPick` makes a click elsewhere move the search centre.
 */
export function ShopMap({
  shops,
  center,
  radiusKm,
  onPick,
  label,
  className = "h-[360px]",
}: {
  shops: MapShop[];
  center: Point | null;
  radiusKm: number | null;
  onPick?: (p: Point) => void;
  label: string;
  className?: string;
}) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<LeafletMap | null>(null);
  const layer = useRef<LayerGroup | null>(null);
  const pick = useRef(onPick);
  const [selected, setSelected] = useState<string | null>(null);
  const fitted = useRef("");
  useEffect(() => {
    pick.current = onPick;
  }, [onPick]);

  // Create the map once (Leaflet needs the browser, so it loads here, never on the server).
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const L = (await import("leaflet")).default;
      if (cancelled || !el.current || map.current) return;
      const m = L.map(el.current, { scrollWheelZoom: false, attributionControl: true });
      L.tileLayer(TILE_URL, { maxZoom: 19, attribution: ATTRIBUTION }).addTo(m);
      m.on("click", (e) => {
        setSelected(null);
        pick.current?.({ lat: e.latlng.lat, lng: e.latlng.lng });
      });
      layer.current = L.layerGroup().addTo(m);
      map.current = m;
      m.setView([MARKET.center.lat, MARKET.center.lng], MARKET.zoom);
      el.current.dispatchEvent(new Event("tonsor:redraw"));
    })();
    return () => {
      cancelled = true;
      map.current?.remove();
      map.current = null;
      layer.current = null;
    };
  }, []);

  // Redraw pins, centre and circle whenever they change.
  useEffect(() => {
    const node = el.current;
    if (!node) return;
    const draw = async () => {
      const m = map.current;
      const g = layer.current;
      if (!m || !g) return;
      const L = (await import("leaflet")).default;
      g.clearLayers();
      const bounds = L.latLngBounds([]);
      for (const s of shops) {
        const on = s.slug === selected;
        const icon = L.divIcon({
          className: "tonsor-pin",
          html: `<span class="tonsor-pin__dot${on ? " is-on" : ""}${s.openNow ? " is-open" : ""}"></span>`,
          iconSize: [30, 30],
          iconAnchor: [15, 15],
        });
        L.marker([s.lat, s.lng], { icon, title: s.name, alt: s.name, keyboard: true, riseOnHover: true, zIndexOffset: on ? 1000 : 0 })
          .on("click", (e) => {
            L.DomEvent.stopPropagation(e);
            setSelected(s.slug);
            m.panTo([s.lat, s.lng], { animate: true });
          })
          .on("keypress", (e) => {
            const k = (e.originalEvent as KeyboardEvent).key;
            if (k === "Enter" || k === " ") setSelected(s.slug);
          })
          .bindTooltip(s.name, { direction: "top", offset: [0, -14] })
          .addTo(g);
        bounds.extend([s.lat, s.lng]);
      }
      // Fit the view only when the set of shops or the centre changes, not when a pin is selected.
      const key = JSON.stringify([shops.map((s) => s.slug), center, radiusKm]);
      const refit = key !== fitted.current;
      fitted.current = key;
      if (center) {
        L.circleMarker([center.lat, center.lng], { radius: 7, color: "#fffbf4", weight: 3, fillColor: "#11120d", fillOpacity: 1 })
          .bindTooltip("Search centre")
          .addTo(g);
        if (radiusKm) {
          const c = L.circle([center.lat, center.lng], { radius: radiusKm * 1000, color: "#d8cfbc", weight: 1.5, fillColor: "#d8cfbc", fillOpacity: 0.08, interactive: false }).addTo(g);
          if (refit) m.fitBounds(c.getBounds(), { padding: [24, 24] });
          return;
        }
        bounds.extend([center.lat, center.lng]);
      }
      if (refit && bounds.isValid()) m.fitBounds(bounds, { padding: [40, 40], maxZoom: 14 });
    };
    node.addEventListener("tonsor:redraw", draw);
    draw();
    return () => node.removeEventListener("tonsor:redraw", draw);
  }, [shops, center, radiusKm, selected]);

  const shop = shops.find((s) => s.slug === selected) ?? null;

  useEffect(() => {
    if (!shop) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setSelected(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [shop]);

  return (
    <div className={`relative z-0 w-full overflow-hidden rounded-[var(--radius-card)] border border-line bg-sand ${className}`}>
      <div ref={el} role="region" aria-label={label} className="absolute inset-0" />
      {!shop && shops.length > 0 && (
        <p className="pointer-events-none absolute left-3 top-3 z-[400] rounded-full bg-deep/85 px-3 py-1.5 text-[12px] font-medium text-cream backdrop-blur">
          Tap a pin to see the shop
        </p>
      )}
      {shop && <ShopCardOverlay shop={shop} onClose={() => setSelected(null)} />}
    </div>
  );
}
