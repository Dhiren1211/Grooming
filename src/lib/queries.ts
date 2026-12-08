import "server-only";
import { all, get } from "./db";
import { distanceKm } from "./pricing";
import { todayInZone, weekdayOf, minutesInZone } from "./time";
import type { PriceModel } from "./money";
import { MARKET } from "./market";

export type ShopCard = {
  org_id: string;
  slug: string;
  name: string;
  kind: "shop" | "independent";
  tagline: string;
  verified: number;
  location_id: string;
  area: string;
  address: string;
  lat: number;
  lng: number;
  timezone: string;
  currency: string;
  languages: string;
  accessibility: string;
  walkins: number;
  rating: number | null;
  reviews: number;
  min_price: number | null;
  distance?: number;
  openNow?: boolean;
  matched?: { name: string; price_model: PriceModel; price_min: number | null; price_max: number | null; duration_min: number } | null;
};

export { LANGUAGE_NAMES } from "./market";
/** Neighbourhood centres of the pilot city, for the area filter. */
export const AREA_CENTERS = MARKET.areas;

export type SearchFilters = {
  q?: string;
  service?: string; // canonical
  area?: string;
  /** The visitor's own position, or a point picked on the map; wins over `area`. */
  near?: { lat: number; lng: number };
  radius?: number;
  maxPrice?: number; // minor
  language?: string;
  walkins?: boolean;
  openNow?: boolean;
  sort?: "relevance" | "distance" | "price" | "rating";
};

function isOpenNow(locationId: string, tz: string) {
  const today = todayInZone(tz);
  const h = get<{ open_min: number; close_min: number }>(
    `SELECT open_min, close_min FROM location_hours WHERE location_id = ? AND weekday = ?`,
    locationId,
    weekdayOf(today),
  );
  if (!h) return false;
  const m = minutesInZone(new Date(), tz);
  return m >= h.open_min && m < h.close_min;
}

export function searchShops(f: SearchFilters): ShopCard[] {
  const rows = all<ShopCard>(
    `SELECT o.id AS org_id, o.slug, o.name, o.kind, o.tagline, o.verified,
            l.id AS location_id, l.area, l.address, l.lat, l.lng, l.timezone, l.currency, l.languages, l.accessibility, l.walkins,
            (SELECT ROUND(AVG(rating), 1) FROM reviews r WHERE r.org_id = o.id AND r.status = 'published') AS rating,
            (SELECT COUNT(*) FROM reviews r WHERE r.org_id = o.id AND r.status = 'published') AS reviews,
            (SELECT MIN(price_min) FROM services s WHERE s.org_id = o.id AND s.active = 1 AND s.price_model IN ('fixed','from')) AS min_price
     FROM organizations o JOIN locations l ON l.org_id = o.id AND l.active = 1
     WHERE o.active = 1`,
  );
  const center = f.near ?? (f.area ? AREA_CENTERS[f.area] : undefined);
  const q = f.q?.trim().toLowerCase();

  let out = rows.map((r) => {
    const matched = f.service
      ? (get<ShopCard["matched"] & object>(
          `SELECT name, price_model, price_min, price_max, duration_min FROM services WHERE org_id = ? AND canonical = ? AND active = 1 LIMIT 1`,
          r.org_id,
          f.service,
        ) ?? null)
      : null;
    return {
      ...r,
      distance: center ? distanceKm(center, r) : undefined,
      openNow: isOpenNow(r.location_id, r.timezone),
      matched,
    };
  });

  if (f.service) out = out.filter((r) => r.matched);
  if (center && f.radius) out = out.filter((r) => (r.distance ?? 0) <= f.radius!);
  if (f.language) out = out.filter((r) => r.languages.split(",").includes(f.language!));
  if (f.walkins) out = out.filter((r) => r.walkins === 1);
  if (f.openNow) out = out.filter((r) => r.openNow);
  if (f.maxPrice) {
    out = out.filter((r) => {
      const p = r.matched ? r.matched.price_min : r.min_price;
      return p != null && p <= f.maxPrice!;
    });
  }
  if (q) {
    out = out.filter((r) => {
      const staff = all<{ display_name: string; specialties: string }>(
        `SELECT display_name, specialties FROM staff WHERE org_id = ? AND active = 1`,
        r.org_id,
      );
      const hay = [r.name, r.tagline, r.area, ...staff.map((s) => `${s.display_name} ${s.specialties}`)].join(" ").toLowerCase();
      return hay.includes(q);
    });
  }

  const sort = f.sort ?? (center ? "distance" : "relevance");
  const price = (r: ShopCard) => (r.matched ? r.matched.price_min : r.min_price) ?? Number.MAX_SAFE_INTEGER;
  out.sort((a, b) => {
    if (sort === "distance") return (a.distance ?? 0) - (b.distance ?? 0);
    if (sort === "price") return price(a) - price(b);
    if (sort === "rating") return (b.rating ?? 0) - (a.rating ?? 0) || b.reviews - a.reviews;
    // relevance: verified, open now, then distance. No paid placement exists in the pilot.
    return b.verified - a.verified || Number(b.openNow) - Number(a.openNow) || (a.distance ?? 0) - (b.distance ?? 0);
  });
  return out;
}

export type ServiceRow = {
  id: string;
  name: string;
  category: string;
  canonical: string;
  description: string;
  duration_min: number;
  price_model: PriceModel;
  price_min: number | null;
  price_max: number | null;
  currency: string;
  verified_at: string;
  active: number;
  version: number;
};

export function shopBySlug(slug: string) {
  const shop = get<{
    org_id: string;
    slug: string;
    name: string;
    kind: "shop" | "independent";
    tagline: string;
    description: string;
    verified: number;
    location_id: string;
    address: string;
    area: string;
    city: string;
    lat: number;
    lng: number;
    timezone: string;
    currency: string;
    languages: string;
    accessibility: string;
    cancel_notice_hours: number;
    policy_text: string;
    walkins: number;
  }>(
    `SELECT o.id AS org_id, o.slug, o.name, o.kind, o.tagline, o.description, o.verified,
            l.id AS location_id, l.address, l.area, l.city, l.lat, l.lng, l.timezone, l.currency, l.languages, l.accessibility,
            l.cancel_notice_hours, l.policy_text, l.walkins
     FROM organizations o JOIN locations l ON l.org_id = o.id AND l.active = 1
     WHERE o.slug = ? AND o.active = 1`,
    slug,
  );
  if (!shop) return null;
  const services = all<ServiceRow>(
    `SELECT * FROM services WHERE org_id = ? AND active = 1 ORDER BY category, price_min`,
    shop.org_id,
  );
  const staff = all<{ id: string; display_name: string; title: string; bio: string; languages: string; specialties: string }>(
    `SELECT id, display_name, title, bio, languages, specialties FROM staff WHERE org_id = ? AND active = 1 ORDER BY display_name`,
    shop.org_id,
  );
  const hours = all<{ weekday: number; open_min: number; close_min: number }>(
    `SELECT weekday, open_min, close_min FROM location_hours WHERE location_id = ? ORDER BY weekday`,
    shop.location_id,
  );
  const reviews = all<{ id: string; rating: number; body: string; reply: string | null; created_at: string; name: string; service: string }>(
    `SELECT r.id, r.rating, r.body, r.reply, r.created_at, u.name, sv.name AS service
     FROM reviews r JOIN users u ON u.id = r.user_id JOIN appointments a ON a.id = r.appointment_id JOIN services sv ON sv.id = a.service_id
     WHERE r.org_id = ? AND r.status = 'published' ORDER BY r.created_at DESC LIMIT 20`,
    shop.org_id,
  );
  return { ...shop, services, staff, hours, reviews, openNow: isOpenNow(shop.location_id, shop.timezone) };
}

export const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
