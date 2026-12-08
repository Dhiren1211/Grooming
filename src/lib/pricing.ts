import "server-only";
import { all } from "./db";

/**
 * Local market estimate for a canonical service (V3 §8). Uses only current,
 * verified published prices from comparable services within a radius. When
 * evidence is thin it says so instead of inventing a number.
 */
export const MIN_SAMPLE = 3;
export const MAX_AGE_DAYS = 120;

export type MarketEstimate =
  | { kind: "insufficient"; sample: number; radiusKm: number }
  | {
      kind: "estimate";
      medianMinor: number;
      lowMinor: number;
      highMinor: number;
      sample: number;
      radiusKm: number;
      currency: string;
      oldestVerified: string;
      confidence: "low" | "medium" | "high";
    };

export function distanceKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

function median(sorted: number[]) {
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : Math.round((sorted[mid - 1] + sorted[mid]) / 2);
}

export function marketEstimate(canonical: string, origin: { lat: number; lng: number }, currency: string, radiusKm = 10): MarketEstimate {
  const cutoff = new Date(Date.now() - MAX_AGE_DAYS * 864e5).toISOString();
  const rows = all<{ price_min: number; lat: number; lng: number; verified_at: string; org_id: string }>(
    `SELECT s.price_min, l.lat, l.lng, s.verified_at, s.org_id FROM services s
     JOIN locations l ON l.org_id = s.org_id AND l.active = 1
     JOIN organizations o ON o.id = s.org_id AND o.active = 1
     WHERE s.canonical = ? AND s.active = 1 AND s.currency = ? AND s.price_model IN ('fixed','from')
       AND s.price_min IS NOT NULL AND s.verified_at >= ?`,
    canonical,
    currency,
    cutoff,
  );
  // One observation per business so a large menu can't dominate.
  const byOrg = new Map<string, (typeof rows)[number]>();
  for (const r of rows) if (distanceKm(origin, r) <= radiusKm && !byOrg.has(r.org_id)) byOrg.set(r.org_id, r);
  const sample = [...byOrg.values()];
  if (sample.length < MIN_SAMPLE) return { kind: "insufficient", sample: sample.length, radiusKm };
  const prices = sample.map((r) => r.price_min).sort((a, b) => a - b);
  return {
    kind: "estimate",
    medianMinor: median(prices),
    lowMinor: prices[0],
    highMinor: prices[prices.length - 1],
    sample: sample.length,
    radiusKm,
    currency,
    oldestVerified: sample.map((r) => r.verified_at).sort()[0],
    confidence: sample.length >= 8 ? "high" : sample.length >= 5 ? "medium" : "low",
  };
}

export const CANONICAL_SERVICES: Record<string, string> = {
  classic_cut: "Classic haircut",
  skin_fade: "Skin fade",
  low_taper: "Low taper",
  textured_crop: "Textured crop",
  scissor_cut: "Scissor cut",
  two_block: "Two-block cut",
  down_perm: "Down perm",
  perm: "Perm",
  beard_trim: "Beard trim",
  cut_and_beard: "Haircut + beard",
  hot_towel_shave: "Hot towel shave",
  kids_cut: "Kids haircut",
  colour: "Colour",
  consultation: "Consultation",
};
