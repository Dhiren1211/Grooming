import Link from "next/link";
import type { Metadata } from "next";
import { ArrowRight, BadgeCheck, Footprints, MapPin, Star } from "lucide-react";
import { Badge, ButtonLink, Card, EmptyState, Eyebrow, Field, Input, Monogram, Select, buttonClass } from "@/components/ui";
import { FilterToggle } from "@/components/filter-toggle";
import { RadiusField, SearchMap } from "@/components/search-location";
import { searchShops, AREA_CENTERS, LANGUAGE_NAMES, type SearchFilters } from "@/lib/queries";
import { CANONICAL_SERVICES, marketEstimate } from "@/lib/pricing";
import { formatMoney, publishedPriceLabel, parseMajor } from "@/lib/money";
import { MARKET } from "@/lib/market";

export const metadata: Metadata = { title: "Find a barber" };

type SP = Record<string, string | string[] | undefined>;
const str = (v: string | string[] | undefined) => (typeof v === "string" ? v : "");

/** lat/lng from the URL, only when both are real coordinates. */
function nearFrom(sp: SP) {
  const lat = Number(str(sp.lat));
  const lng = Number(str(sp.lng));
  if (!str(sp.lat) || !str(sp.lng) || !Number.isFinite(lat) || !Number.isFinite(lng)) return undefined;
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return undefined;
  return { lat, lng };
}

/** The current query without the map point, for "Use an area". */
function clearNear(sp: SP) {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(sp)) if (typeof v === "string" && k !== "lat" && k !== "lng") q.set(k, v);
  return q.toString();
}

export default async function SearchPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const near = nearFrom(sp);
  const radiusParam = Math.min(25, Math.max(1, Math.round(Number(str(sp.radius))))) || undefined;
  const filters: SearchFilters = {
    q: str(sp.q),
    service: CANONICAL_SERVICES[str(sp.service)] ? str(sp.service) : undefined,
    area: !near && AREA_CENTERS[str(sp.area)] ? str(sp.area) : undefined,
    near,
    // A centre without a radius would list every shop: 5 km is the default once there is one.
    radius: radiusParam ?? (near || AREA_CENTERS[str(sp.area)] ? 5 : undefined),
    maxPrice: str(sp.max) ? (parseMajor(str(sp.max), MARKET.currency) ?? undefined) : undefined,
    language: LANGUAGE_NAMES[str(sp.lang)] ? str(sp.lang) : undefined,
    walkins: str(sp.walkins) === "1",
    openNow: str(sp.open) === "1",
    sort: (["relevance", "distance", "price", "rating"] as const).find((s) => s === str(sp.sort)),
  };
  const results = searchShops(filters);
  const center = near ?? (filters.area ? AREA_CENTERS[filters.area] : null);
  const estimate = filters.service
    ? marketEstimate(filters.service, center ?? MARKET.center, MARKET.currency, filters.radius ?? 15)
    : null;
  const activeCount = [filters.q, filters.service, filters.area, near, filters.maxPrice, filters.language, filters.walkins, filters.openNow].filter(Boolean).length;
  const place = near ? "near you" : filters.area ? `near ${filters.area}` : "in every area";
  const mapShops = results.map((r) => ({
    slug: r.slug,
    name: r.name,
    area: r.area,
    lat: r.lat,
    lng: r.lng,
    detail: r.distance != null ? `${r.distance.toFixed(1)} km` : undefined,
    tagline: r.tagline,
    rating: r.rating,
    reviews: r.reviews,
    priceFrom: r.matched ? publishedPriceLabel({ ...r.matched, currency: r.currency }) : r.min_price != null ? formatMoney(r.min_price, r.currency) : null,
    openNow: r.openNow,
    verified: r.verified === 1,
    walkins: r.walkins === 1,
    languages: r.languages,
    kind: r.kind,
  }));

  return (
    <div className="page">
      <div className="mb-12">
        <Eyebrow className="mb-3">Find a barber</Eyebrow>
        <h1 className="font-display text-[42px] leading-[1.02] sm:text-[56px]">
          {filters.service ? CANONICAL_SERVICES[filters.service] : "Barbers & shops"}
          <span className="text-ink-muted"> {place}</span>
        </h1>
        <p className="mt-3 text-[17px] text-ink-muted">
          Sorted by {filters.sort ?? (center ? "distance" : "relevance")}. No paid placements in the Busan pilot.
        </p>
      </div>

      <div className="grid gap-10 lg:grid-cols-[18rem_minmax(0,1fr)]">
        {/* Filters (GET form → URL state) */}
        <aside aria-label="Filters">
          <FilterToggle count={activeCount}>
          <form className="flex flex-col gap-4 rounded-[var(--radius-card)] border border-line bg-paper p-5 shadow-[var(--shadow-soft)] lg:sticky lg:top-24">
            <div className="flex items-baseline justify-between">
              <h2 className="font-display text-2xl">Filters</h2>
              {activeCount > 0 && <span className="text-[13px] text-ink-muted tabular">{activeCount} active</span>}
            </div>
            <Field label="Search" htmlFor="q">
              <Input id="q" name="q" defaultValue={filters.q} placeholder="Name, barber or style…" autoComplete="off" />
            </Field>
            <Field label="Service" htmlFor="service">
              <Select id="service" name="service" defaultValue={filters.service ?? ""}>
                <option value="">Any service</option>
                {Object.entries(CANONICAL_SERVICES).map(([k, v]) => (
                  <option key={k} value={k}>{v}</option>
                ))}
              </Select>
            </Field>
            {near ? (
              <div className="flex flex-col gap-1.5">
                <span className="text-sm font-medium">Location</span>
                <div className="flex min-h-11 items-center justify-between gap-2 rounded-xl border border-line-strong bg-ivory px-3 text-[15px]">
                  <span>Near you</span>
                  <Link href={`/search?${clearNear(sp)}`} className="text-[13px] font-medium text-ink-muted underline decoration-brass/50 underline-offset-4 hover:text-ink">Use an area</Link>
                </div>
                <input type="hidden" name="lat" value={near.lat.toFixed(5)} />
                <input type="hidden" name="lng" value={near.lng.toFixed(5)} />
              </div>
            ) : (
              <Field label="Area" htmlFor="area">
                <Select id="area" name="area" defaultValue={filters.area ?? ""}>
                  <option value="">Anywhere</option>
                  {Object.keys(AREA_CENTERS).map((a) => (
                    <option key={a} value={a}>{a}</option>
                  ))}
                </Select>
              </Field>
            )}
            <RadiusField defaultValue={filters.radius ?? 5} />
            <p className="-mt-2 text-xs text-ink-muted">
              {center ? "Straight-line distance from the search centre, not travel time." : "Applies once you pick an area, use your location or click the map."}
            </p>
            <Field label="Max price (₩)" htmlFor="max">
              <Input id="max" name="max" inputMode="decimal" defaultValue={str(sp.max)} placeholder="e.g. 30000…" autoComplete="off" />
            </Field>
            <Field label="Language spoken" htmlFor="lang">
              <Select id="lang" name="lang" defaultValue={filters.language ?? ""}>
                <option value="">Any language</option>
                {Object.entries(LANGUAGE_NAMES).map(([k, v]) => (
                  <option key={k} value={k}>{v}</option>
                ))}
              </Select>
            </Field>
            <fieldset className="flex flex-col gap-1">
              <legend className="mb-1 text-sm font-medium">Show only</legend>
              <label className="flex min-h-10 cursor-pointer items-center gap-3 rounded-lg text-[15px]">
                <input type="checkbox" name="open" value="1" defaultChecked={filters.openNow} className="size-4 accent-action" /> Open now
              </label>
              <label className="flex min-h-10 cursor-pointer items-center gap-3 rounded-lg text-[15px]">
                <input type="checkbox" name="walkins" value="1" defaultChecked={filters.walkins} className="size-4 accent-action" /> Takes walk-ins
              </label>
            </fieldset>
            <Field label="Sort by" htmlFor="sort">
              <Select id="sort" name="sort" defaultValue={filters.sort ?? ""}>
                <option value="">Best match</option>
                <option value="distance">Distance</option>
                <option value="price">Price</option>
                <option value="rating">Rating</option>
              </Select>
            </Field>
            <div className="flex gap-2">
              <button className={`${buttonClass()} flex-1`}>Apply</button>
              {activeCount > 0 && (
                <Link href="/search" className={buttonClass({ variant: "ghost" })}>Clear</Link>
              )}
            </div>
          </form>
          </FilterToggle>
        </aside>

        <section aria-label="Results" className="flex min-w-0 flex-col gap-4">
          <SearchMap
            shops={mapShops}
            center={center}
            radiusKm={center ? (filters.radius ?? null) : null}
            centreLabel={center ? "Click the map to search around another point" : "Or click the map to search around a point"}
          />
          {estimate && (
            <Card className="flex flex-wrap items-center gap-x-6 gap-y-2 border-brass/25 bg-brass-soft/60 p-5 text-sm">
              <span className="text-[13px] font-medium text-brass">Local estimate</span>
              {estimate.kind === "estimate" ? (
                <>
                  <span className="tabular font-display text-2xl">{formatMoney(estimate.medianMinor, estimate.currency)}</span>
                  <span className="text-ink-muted">
                    Median of {estimate.sample} shops within {estimate.radiusKm} km · range {formatMoney(estimate.lowMinor, estimate.currency)}–
                    {formatMoney(estimate.highMinor, estimate.currency)} · {estimate.confidence} confidence
                  </span>
                </>
              ) : (
                <span className="text-ink-muted">
                  Not enough local data yet ({estimate.sample} comparable {estimate.sample === 1 ? "shop" : "shops"}) — we don’t show a typical price below 3.
                </span>
              )}
              <Link href="/how-prices-work" className="ml-auto font-medium text-ink underline decoration-brass/50 decoration-1 underline-offset-4 transition-colors hover:decoration-ink">How this works</Link>
            </Card>
          )}

          <p className="text-sm text-ink-muted" aria-live="polite">
            {results.length} {results.length === 1 ? "result" : "results"}
          </p>

          {results.length === 0 ? (
            <EmptyState
              title="No barbers match all of that"
              action={<ButtonLink href="/search" variant="secondary">Clear all filters</ButtonLink>}
            >
              Try a wider distance, a different day, or a related service. We only list shops that have joined — we never make up results.
            </EmptyState>
          ) : (
            <ul className="flex flex-col gap-3">
              {results.map((r) => (
                <li key={r.org_id}>
                  <Card className="group relative flex flex-col gap-5 p-6 lift sm:flex-row sm:items-center">
                    <Monogram name={r.name} size="lg" />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-[26px] leading-tight">
                          <Link href={`/shops/${r.slug}`} className="after:absolute after:inset-0 after:rounded-[var(--radius-card)] focus-visible:outline-none">
                            {r.name}
                          </Link>
                        </h2>
                        {r.verified === 1 && (
                          <Badge tone="green"><BadgeCheck aria-hidden="true" className="size-3.5" />Verified business</Badge>
                        )}
                        {r.kind === "independent" && <Badge tone="copper">Independent</Badge>}
                      </div>
                      <p className="mt-1 truncate text-ink-muted">{r.tagline}</p>
                      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-charcoal">
                        <span className="inline-flex items-center gap-1">
                          <MapPin aria-hidden="true" className="size-3.5 text-ink-muted" />
                          {r.area}
                          {r.distance != null && <span className="tabular text-ink-muted"> · {r.distance.toFixed(1)} km</span>}
                        </span>
                        <span className={r.openNow ? "text-ok" : "text-ink-muted"}>{r.openNow ? "Open now" : "Closed now"}</span>
                        {r.walkins === 1 && (
                          <span className="inline-flex items-center gap-1"><Footprints aria-hidden="true" className="size-3.5 text-ink-muted" />Walk-ins</span>
                        )}
                        {r.reviews > 0 ? (
                          <span className="inline-flex items-center gap-1 tabular">
                            <Star aria-hidden="true" className="size-3.5 fill-brass text-brass" />
                            {r.rating} ({r.reviews})
                          </span>
                        ) : (
                          <span className="text-ink-muted">No reviews yet</span>
                        )}
                        <span className="text-ink-muted">{r.languages.split(",").map((l) => LANGUAGE_NAMES[l] ?? l).join(", ")}</span>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-5 sm:text-right">
                      <div>
                      {r.matched ? (
                        <>
                          <p className="text-[13px] font-medium text-ink-muted">Published price</p>
                          <p className="tabular font-display text-[28px] leading-none">{publishedPriceLabel({ ...r.matched, currency: r.currency })}</p>
                          <p className="text-xs text-ink-muted">{r.matched.name} · {r.matched.duration_min} min</p>
                        </>
                      ) : r.min_price != null ? (
                        <>
                          <p className="text-[13px] font-medium text-ink-muted">Services from</p>
                          <p className="tabular font-display text-[28px] leading-none">{formatMoney(r.min_price, r.currency)}</p>
                        </>
                      ) : null}
                      </div>
                      <span aria-hidden="true" className="hidden size-10 items-center justify-center rounded-full border border-line-strong text-ink transition-all duration-200 group-hover:border-ink group-hover:bg-ink group-hover:text-ivory sm:inline-flex"><ArrowRight className="size-4" /></span>
                    </div>
                  </Card>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
