import Link from "next/link";
import { MARKET } from "@/lib/market";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { Card, ButtonLink, buttonClass } from "@/components/ui";
import { ConsultationResultView } from "@/components/consultation-result";
import { requireUser } from "@/lib/auth";
import { get } from "@/lib/db";
import { PURPOSES, type ConsultationResult } from "@/lib/consultation";
import { formatDateTime } from "@/lib/time";
import { deleteConsultation, removePhoto, withdrawShare } from "@/app/actions/consultation";
import { NearbyBarbers } from "@/components/nearby-barbers";
import { StylePreview } from "@/components/style-preview";
import { searchShops } from "@/lib/queries";
import { CANONICAL_SERVICES } from "@/lib/pricing";
import { publishedPriceLabel } from "@/lib/money";
import { PREVIEW_PROVIDER, previewEnabled } from "@/lib/preview";

/** The bookable service closest to a suggested style's name (a plain haircut when nothing matches). */
function serviceFor(styleName: string) {
  const n = styleName.toLowerCase();
  if (/fade/.test(n)) return "skin_fade";
  if (/taper/.test(n)) return "low_taper";
  if (/two.?block/.test(n)) return "two_block";
  if (/perm/.test(n)) return "down_perm";
  if (/crop|textur/.test(n)) return "textured_crop";
  if (/scissor|long|flow|layer/.test(n)) return "scissor_cut";
  if (/beard/.test(n)) return "cut_and_beard";
  return "classic_cut";
}

export const metadata: Metadata = { title: "Your consultation" };

export default async function ConsultationView({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ shop?: string }> }) {
  const { id } = await params;
  const { shop } = await searchParams;
  const user = await requireUser(`/consult/${id}`);
  const c = get<{
    id: string;
    customer_user_id: string;
    purpose: keyof typeof PURPOSES;
    result_json: string | null;
    ai_source: string | null;
    photo_media_id: string | null;
    shared_org_id: string | null;
    shared_name: string | null;
    desired_impression: string | null;
    created_at: string;
  }>(
    `SELECT c.*, o.name AS shared_name FROM consultations c LEFT JOIN organizations o ON o.id = c.shared_org_id
     WHERE c.id = ? AND c.deleted_at IS NULL`,
    id,
  );
  if (!c || c.customer_user_id !== user.id || !c.result_json) notFound();
  const result = JSON.parse(c.result_json) as ConsultationResult;
  const shopRow = shop ? get<{ slug: string; name: string }>(`SELECT slug, name FROM organizations WHERE slug = ?`, shop) : undefined;

  // Shops that offer the top pick; the visitor's distance to each is measured in their browser.
  let serviceKey = serviceFor(result.options[0]?.name ?? "");
  let offering = searchShops({ service: serviceKey });
  if (offering.length === 0) {
    serviceKey = "classic_cut";
    offering = searchShops({ service: serviceKey });
  }
  const nearby = offering.map((r) => ({
    slug: r.slug,
    name: r.name,
    area: r.area,
    lat: r.lat,
    lng: r.lng,
    price: r.matched ? publishedPriceLabel({ ...r.matched, currency: r.currency }) : null,
    priceFrom: r.matched ? publishedPriceLabel({ ...r.matched, currency: r.currency }) : null,
    tagline: r.tagline,
    rating: r.rating,
    reviews: r.reviews,
    openNow: r.openNow,
    verified: r.verified === 1,
    walkins: r.walkins === 1,
    languages: r.languages,
    kind: r.kind,
  }));

  const top = result.options[0];
  const bookAction = shopRow ? (
    <ButtonLink href={`/shops/${shopRow.slug}/book?consultation=${c.id}`} variant="gold" size="lg">Book at {shopRow.name}</ButtonLink>
  ) : (
    <ButtonLink href={`/search?service=${serviceKey}`} variant="gold" size="lg">Find a barber</ButtonLink>
  );
  const quiet = "inline-flex min-h-11 items-center px-1 text-[15px] font-medium text-ivory/75 underline decoration-ivory/25 underline-offset-[6px] transition-colors hover:text-ivory hover:decoration-ivory";

  return (
    <>
      {/* The top pick, set like a lookbook cover on the ink ground */}
      <section aria-labelledby="pick-h" className="relative overflow-hidden bg-ink text-ivory">
        <div aria-hidden="true" className="pointer-events-none absolute -right-40 -top-40 size-[640px] rounded-full bg-[radial-gradient(closest-side,rgb(201_163_91/0.22),transparent)]" />
        <div className="relative mx-auto grid w-[min(100%-48px,1280px)] gap-12 py-16 max-sm:w-[calc(100%-40px)] sm:py-20 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:items-end">
          <div className="flex min-w-0 flex-col gap-6">
            <p className="eyebrow-rule text-[13px] font-medium tracking-[0.02em] text-brass-light">
              Style consultation · {PURPOSES[c.purpose] ?? c.purpose}
            </p>
            <div>
              <p className="font-mono text-[12px] uppercase tracking-[0.16em] text-ivory/55">Your top pick</p>
              <h1 id="pick-h" className="mt-3 font-display text-[52px] leading-[0.95] sm:text-[84px]">{top?.name ?? "Your style notes"}</h1>
            </div>
            {c.desired_impression && (
              <p className="font-display text-[26px] italic leading-snug text-brass-light sm:text-[30px]">“{c.desired_impression}”</p>
            )}
            <p className="max-w-2xl text-[17px] leading-relaxed text-ivory/70">{result.summary}</p>
            <div className="flex flex-wrap items-center gap-x-6 gap-y-3 pt-2">
              {bookAction}
              <a href="#preview" className={quiet}>See it on you</a>
              <a href="#cut-card" className={quiet}>Open the cut card</a>
            </div>
          </div>

          {top && (
            <aside aria-label="Top pick at a glance" className="rounded-[var(--radius-card)] border border-ivory/10 bg-charcoal/80 p-6 sm:p-7">
              {c.photo_media_id && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={`/api/media/${c.photo_media_id}`} alt="Your consultation photo" width={480} height={300} className="mb-6 aspect-[16/10] w-full rounded-xl object-cover" />
              )}
              <dl className="grid grid-cols-2 gap-6">
                <div>
                  <dt className="text-[13px] text-ivory/55">Every morning</dt>
                  <dd className="mt-1 font-display text-[56px] leading-none">{top.styling_minutes}<span className="ml-1 text-[22px] text-ivory/60">min</span></dd>
                </div>
                <div>
                  <dt className="text-[13px] text-ivory/55">Upkeep</dt>
                  <dd className="mt-2 text-[17px] font-medium leading-snug">{top.upkeep}</dd>
                </div>
                <div className="col-span-2 border-t border-ivory/10 pt-5">
                  <dt className="text-[13px] text-ivory/55">Keep in mind</dt>
                  <dd className="mt-1 text-[15px] leading-relaxed text-ivory/80">{top.limitations}</dd>
                </div>
              </dl>
              <p className="mt-6 flex flex-wrap gap-x-3 gap-y-1 text-[12px] text-ivory/50">
                <span>{c.ai_source === "claude" ? "AI-written suggestions" : "Style-guide suggestions"}</span>
                <span aria-hidden="true">·</span>
                <span>Illustrative, not guaranteed</span>
                <span aria-hidden="true">·</span>
                <span>{formatDateTime(c.created_at, MARKET.timezone)}</span>
              </p>
            </aside>
          )}
        </div>
      </section>

      <div className="page flex flex-col gap-24">
        <ConsultationResultView result={result} source={c.ai_source} previewable withSummary={false} />
        <StylePreview
          consultationId={c.id}
          options={result.options.map((o) => o.name)}
          savedPhotoId={c.photo_media_id}
          enabled={previewEnabled()}
          provider={PREVIEW_PROVIDER}
        />
        <NearbyBarbers shops={nearby} serviceKey={serviceKey} serviceLabel={CANONICAL_SERVICES[serviceKey]} consultationId={c.id} />

        {/* Who sees this consultation, and the controls over it */}
        <section aria-labelledby="privacy-h" className="flex flex-col gap-5">
          <div>
            <h2 id="privacy-h" className="font-display text-[32px] leading-tight">Private to you</h2>
            <p className="mt-1 text-sm text-ink-muted">Nobody sees these notes until you choose them for a booking.</p>
          </div>
          <div className="grid gap-4 md:grid-cols-3">
            <Card className="flex flex-col gap-3 p-5">
              <h3 className="text-[17px] font-semibold">Sharing</h3>
              {c.shared_org_id ? (
                <>
                  <p className="text-sm">Shared with <span className="font-medium">{c.shared_name}</span> for your booking.</p>
                  <form action={withdrawShare} className="mt-auto">
                    <input type="hidden" name="id" value={c.id} />
                    <button className={buttonClass({ variant: "secondary", size: "sm" })}>Stop sharing</button>
                  </form>
                </>
              ) : (
                <p className="text-sm text-ink-muted">Not shared. Choose this consultation when you book to share it with that shop only.</p>
              )}
            </Card>
            <Card className="flex flex-col gap-3 p-5">
              <h3 className="text-[17px] font-semibold">Photo</h3>
              {c.photo_media_id ? (
                <div className="flex items-center gap-4">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={`/api/media/${c.photo_media_id}`} alt="Your consultation photo" width={64} height={64} className="size-16 rounded-xl object-cover" />
                  <form action={removePhoto}>
                    <input type="hidden" name="id" value={c.id} />
                    <button className={buttonClass({ variant: "danger", size: "sm" })}>Delete photo</button>
                  </form>
                </div>
              ) : (
                <p className="text-sm text-ink-muted">No photo attached. Previews can use a photo you choose there instead.</p>
              )}
            </Card>
            <Card className="flex flex-col gap-3 p-5">
              <h3 className="text-[17px] font-semibold">This consultation</h3>
              <Link href="/consult" className="text-sm font-medium underline decoration-brass/50 decoration-1 underline-offset-4 hover:decoration-ink">Start a new consultation</Link>
              <details className="text-sm">
                <summary className="min-h-9 cursor-pointer font-medium text-danger">Delete this consultation</summary>
                <p className="mt-2 text-ink-muted">Removes the notes and photo permanently. Bookings that used it keep only their booking details.</p>
                <form action={deleteConsultation} className="mt-3">
                  <input type="hidden" name="id" value={c.id} />
                  <button className={buttonClass({ variant: "danger", size: "sm" })}>Yes, delete permanently</button>
                </form>
              </details>
            </Card>
          </div>
        </section>
      </div>
    </>
  );
}
