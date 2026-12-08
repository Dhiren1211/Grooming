import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { BadgeCheck, Clock, Star } from "lucide-react";
import { shopBySlug } from "@/lib/queries";
import { publishedPriceLabel } from "@/lib/money";
import { BRAND } from "@/lib/brand";

export const metadata: Metadata = { title: "Book online", robots: { index: false } };

/** The widget a shop pastes into its own website: live menu and prices, booking opens on Tonsor. */
export default async function EmbedPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const shop = shopBySlug(slug);
  if (!shop) notFound();
  const rating = shop.reviews.length ? shop.reviews.reduce((s, r) => s + r.rating, 0) / shop.reviews.length : null;
  const services = shop.services.slice(0, 8);

  return (
    <div className="min-h-dvh bg-ivory p-5 text-ink">
      <div className="mx-auto flex max-w-xl flex-col gap-4">
        <header className="flex items-start justify-between gap-3">
          <div>
            <p className="flex items-center gap-1.5 font-display text-[28px] leading-tight">
              {shop.name}
              {shop.verified === 1 && <BadgeCheck aria-label="Verified business" className="size-5 text-brass" />}
            </p>
            <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink-muted">
              <span>{shop.area}, {shop.city}</span>
              <span className={shop.openNow ? "text-ok" : ""}><Clock aria-hidden="true" className="mr-1 inline size-3.5" />{shop.openNow ? "Open now" : "Closed now"}</span>
              {rating && <span><Star aria-hidden="true" className="mr-1 inline size-3.5 fill-brass text-brass" />{rating.toFixed(1)} ({shop.reviews.length})</span>}
            </p>
          </div>
        </header>
        <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-paper">
          {services.map((s) => (
            <li key={s.id}>
              <a
                href={`/shops/${shop.slug}/book?service=${s.id}`}
                target="_blank"
                rel="noopener"
                className="flex items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-sand"
              >
                <span>
                  <span className="block font-medium">{s.name}</span>
                  <span className="text-[12px] text-ink-muted">{s.duration_min} min</span>
                </span>
                <span className="tabular text-right font-medium">{publishedPriceLabel(s)}</span>
              </a>
            </li>
          ))}
        </ul>
        <a href={`/shops/${shop.slug}/book`} target="_blank" rel="noopener" className="inline-flex min-h-12 items-center justify-center rounded-full bg-bone px-6 font-semibold text-deep transition hover:bg-[#e9e2d2]">
          Book a time
        </a>
        <p className="text-center text-[11px] text-ink-muted">Live prices · booking by {BRAND}</p>
      </div>
    </div>
  );
}
