import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { Accessibility, BadgeCheck, CalendarCheck, Clock, Flag, Footprints, Hourglass, Languages, MapPin, MessageCircle, ScrollText, Sparkles, Star } from "lucide-react";
import { all } from "@/lib/db";
import { currentUser } from "@/lib/auth";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { joinWaitlist, openCustomerCase } from "@/app/actions/customer";
import { Badge, ButtonLink, EmptyState, Monogram, buttonClass, cx } from "@/components/ui";
import { shopBySlug, LANGUAGE_NAMES, WEEKDAYS } from "@/lib/queries";
import { marketEstimate } from "@/lib/pricing";
import { formatMoney, publishedPriceLabel } from "@/lib/money";
import { minutesToLabel, todayInZone, weekdayOf, formatDate } from "@/lib/time";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const shop = shopBySlug((await params).slug);
  return { title: shop ? `${shop.name} · ${shop.area}` : "Shop not found" };
}

const SECTION = "scroll-mt-28 border-t border-line pt-12";
const H2 = "font-display text-[28px] leading-tight text-ink sm:text-[34px]";

function Stars({ value, className }: { value: number; className?: string }) {
  return (
    <span className={cx("inline-flex gap-0.5", className)} aria-hidden="true">
      {[1, 2, 3, 4, 5].map((i) => (
        <Star key={i} className={cx("size-4", i <= Math.round(value) ? "fill-brass text-brass" : "fill-none text-line-strong")} />
      ))}
    </span>
  );
}

export default async function ShopPage({ params }: Props) {
  const shop = shopBySlug((await params).slug);
  if (!shop) notFound();

  const todayWd = weekdayOf(todayInZone(shop.timezone));
  const todayHours = shop.hours.find((h) => h.weekday === todayWd);
  const todayLabel = todayHours ? `${minutesToLabel(todayHours.open_min)} – ${minutesToLabel(todayHours.close_min)}` : "Closed today";
  const avg = shop.reviews.length ? shop.reviews.reduce((s, r) => s + r.rating, 0) / shop.reviews.length : null;
  const dist = [5, 4, 3, 2, 1].map((n) => ({ n, count: shop.reviews.filter((r) => r.rating === n).length }));
  // Menu order a customer reads in: the cut first, extras and quotes last.
  const ORDER = ["Haircut", "Fade", "Beard", "Shave", "Combo", "Colour"];
  const rank = (c: string) => (ORDER.indexOf(c) === -1 ? ORDER.length : ORDER.indexOf(c));
  const categories = [...new Set(shop.services.map((s) => s.category))].sort((a, b) => rank(a) - rank(b));
  const languages = shop.languages.split(",").map((l) => LANGUAGE_NAMES[l] ?? l).join(", ");
  const mapHref = `https://www.openstreetmap.org/?mlat=${shop.lat}&mlon=${shop.lng}#map=17/${shop.lat}/${shop.lng}`;
  const bookHref = `/shops/${shop.slug}/book`;
  const user = await currentUser();
  const portfolio = all<{ id: string; caption: string; staff: string | null }>(
    `SELECT p.id, p.caption, st.display_name AS staff FROM portfolio_items p LEFT JOIN staff st ON st.id = p.staff_id WHERE p.org_id = ? AND p.status = 'published' ORDER BY p.created_at DESC LIMIT 9`,
    shop.org_id,
  );
  const today = todayInZone(shop.timezone);

  const jump = [
    { id: "menu", label: "Services" },
    { id: "team", label: "Team" },
    ...(portfolio.length ? [{ id: "work", label: "Work" }] : []),
    { id: "reviews", label: "Reviews" },
    { id: "visit", label: "Hours & location" },
  ];

  return (
    <div className="page !pt-8 max-lg:!pb-28">
      <nav aria-label="Breadcrumb" className="mb-8 text-sm text-ink-muted">
        <Link href="/search" className="hover:text-ink">Find a barber</Link> <span aria-hidden="true">/</span> <span className="text-ink">{shop.name}</span>
      </nav>

      {/* Header: who, where, and the facts a customer checks first */}
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_380px] lg:gap-12">
        <header className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-medium text-brass">{shop.kind === "independent" ? "Independent barber" : "Barbershop"} · {shop.area}, {shop.city}</span>
            {shop.verified === 1 ? (
              <Badge tone="green"><BadgeCheck aria-hidden="true" className="size-3.5" />Verified business</Badge>
            ) : (
              <Badge tone="outline">Not yet verified</Badge>
            )}
          </div>
          <h1 className="mt-3 font-display text-[44px] leading-[1.02] text-ink sm:text-[64px]">{shop.name}</h1>
          <p className="mt-4 max-w-2xl text-xl leading-snug text-charcoal">{shop.tagline}</p>
          {shop.description && <p className="mt-3 max-w-2xl leading-relaxed text-ink-muted">{shop.description}</p>}

          <dl className="mt-8 grid grid-cols-2 gap-px overflow-hidden rounded-[var(--radius-card)] border border-line bg-line sm:grid-cols-4">
            <div className="bg-paper p-4">
              <dt className="text-[13px] text-ink-muted">Today</dt>
              <dd className="mt-1 font-medium tabular">{todayLabel}</dd>
              <dd className={cx("text-[13px] font-medium", shop.openNow ? "text-ok" : "text-ink-muted")}>{shop.openNow ? "Open now" : "Closed now"}</dd>
            </div>
            <div className="bg-paper p-4">
              <dt className="text-[13px] text-ink-muted">Reviews</dt>
              {avg != null ? (
                <>
                  <dd className="mt-1 font-medium tabular">{avg.toFixed(1)} of 5</dd>
                  <dd className="text-[13px] text-ink-muted">{shop.reviews.length} {shop.reviews.length === 1 ? "review" : "reviews"}</dd>
                </>
              ) : (
                <dd className="mt-1 font-medium">None yet</dd>
              )}
            </div>
            <div className="bg-paper p-4">
              <dt className="text-[13px] text-ink-muted">Walk-ins</dt>
              <dd className="mt-1 inline-flex items-center gap-1.5 font-medium">
                {shop.walkins === 1 ? <><Footprints aria-hidden="true" className="size-4 text-ink-muted" />Welcome</> : "Appointments only"}
              </dd>
            </div>
            <div className="bg-paper p-4">
              <dt className="text-[13px] text-ink-muted">Free cancellation</dt>
              <dd className="mt-1 font-medium tabular">Up to {shop.cancel_notice_hours} h before</dd>
            </div>
          </dl>

          <nav aria-label="On this page" className="mt-8 flex gap-1 overflow-x-auto">
            {jump.map((j) => (
              <a key={j.id} href={`#${j.id}`} className="inline-flex min-h-11 items-center whitespace-nowrap rounded-full border border-line-strong px-4 text-sm font-medium text-charcoal transition-colors hover:border-charcoal hover:text-ink">
                {j.label}
              </a>
            ))}
          </nav>
        </header>

        {/* The booking card: always the next step, sticky on desktop */}
        <aside className="lg:row-span-2">
          <div className="flex flex-col gap-5 rounded-[var(--radius-card)] bg-ink p-6 text-ivory lg:sticky lg:top-24">
            <div>
              <p className="text-[13px] text-ivory/70">Book at {shop.name}</p>
              <p className="mt-1 font-display text-2xl">Pick a service and a time</p>
              <p className="mt-2 text-sm leading-relaxed text-ivory/75">Your request goes to the barber who will cut. They answer within 24 hours, and you pay at the shop.</p>
            </div>
            <div className="flex flex-col gap-2">
              <Link href={bookHref} className={cx(buttonClass({ variant: "gold", size: "lg" }), "w-full")}>
                <CalendarCheck aria-hidden="true" className="size-4" />Book a time
              </Link>
              <Link href={`/consult?shop=${shop.slug}`} className={cx(buttonClass({ variant: "ghost", size: "lg" }), "w-full border border-ivory/25 text-ivory hover:bg-ivory/10")}>
                <Sparkles aria-hidden="true" className="size-4" />Start a consultation
              </Link>
              <Link href={`/shops/${shop.slug}/message`} className={cx(buttonClass({ variant: "ghost", size: "lg" }), "w-full border border-ivory/25 text-ivory hover:bg-ivory/10")}>
                <MessageCircle aria-hidden="true" className="size-4" />Message the shop
              </Link>
            </div>
            <ul className="flex flex-col gap-2.5 border-t border-ivory/15 pt-5 text-sm text-ivory/85">
              <li className="flex gap-2"><Clock aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-ivory/60" />Today {todayLabel}</li>
              <li className="flex gap-2"><MapPin aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-ivory/60" />{shop.address}</li>
              <li className="flex gap-2"><Languages aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-ivory/60" />{languages}</li>
            </ul>
          </div>
        </aside>

        <div className="flex min-w-0 flex-col gap-16">
          {/* Services as a menu: name, leader, price — the price label never hides where it came from */}
          <section id="menu" aria-labelledby="menu-h" className={SECTION}>
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <h2 id="menu-h" className={H2}>Services and prices</h2>
                <p className="mt-2 text-ink-muted">Published by the shop. Your barber confirms the price before starting.</p>
              </div>
              <Link href="/how-prices-work" className="text-sm font-medium text-ink underline decoration-brass/50 decoration-1 underline-offset-4 transition-colors hover:decoration-ink">How prices work</Link>
            </div>
            <div className="mt-8 flex flex-col gap-10">
              {categories.map((cat) => {
                const items = shop.services.filter((s) => s.category === cat);
                return (
                  <div key={cat}>
                    <h3 className="mb-1 flex items-baseline gap-2 text-sm font-medium text-ink-muted">
                      {cat}<span className="tabular font-normal">· {items.length}</span>
                    </h3>
                    <ul className="divide-y divide-line">
                      {items.map((s) => {
                        const est = marketEstimate(s.canonical, shop, shop.currency);
                        return (
                          <li key={s.id} className="group flex flex-col gap-3 py-5 sm:flex-row sm:items-center sm:gap-6">
                            <div className="min-w-0 flex-1">
                              <div className="flex items-baseline gap-3">
                                <span className="text-lg font-medium text-ink">{s.name}</span>
                                <span aria-hidden="true" className="hidden min-w-8 flex-1 translate-y-[-4px] border-b border-dotted border-line-strong sm:block" />
                                <span className="ml-auto shrink-0 tabular text-lg font-medium text-ink sm:ml-0">{publishedPriceLabel(s)}</span>
                              </div>
                              <p className="mt-1 text-[15px] text-ink-muted">{s.description}</p>
                              <p className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[13px] text-ink-muted">
                                <span className="inline-flex items-center gap-1"><Clock aria-hidden="true" className="size-3.5" />About {s.duration_min} min</span>
                                <span>{s.price_model === "quote" ? "Quoted after consultation" : `Menu price, checked ${formatDate(s.verified_at, shop.timezone)}`}</span>
                                {est.kind === "estimate" && <span>Nearby typical {formatMoney(est.medianMinor, est.currency)} ({est.sample} shops)</span>}
                              </p>
                            </div>
                            <Link href={`${bookHref}?service=${s.id}`} className={cx(buttonClass({ variant: "secondary", size: "sm" }), "self-start sm:self-center group-hover:border-charcoal")}>
                              Book<span className="sr-only"> {s.name}</span>
                            </Link>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                );
              })}
            </div>
          </section>

          <section id="team" aria-labelledby="team-h" className={SECTION}>
            <h2 id="team-h" className={H2}>The team</h2>
            <p className="mt-2 text-ink-muted">Each barber accepts or declines their own requests.</p>
            <ul className="mt-8 grid gap-4 sm:grid-cols-2">
              {shop.staff.map((st) => (
                <li key={st.id} className="flex flex-col gap-4 rounded-[var(--radius-card)] border border-line bg-paper p-6">
                  <div className="flex items-center gap-4">
                    <Monogram name={st.display_name} size="lg" />
                    <div className="min-w-0">
                      <p className="text-lg font-medium text-ink">{st.display_name}</p>
                      <p className="text-sm text-ink-muted">{st.title}</p>
                    </div>
                  </div>
                  {st.bio && <p className="leading-relaxed text-charcoal">{st.bio}</p>}
                  <div className="mt-auto flex flex-wrap gap-1.5">
                    {st.specialties.split(",").map((x) => x.trim()).filter(Boolean).map((x) => (
                      <Badge key={x} tone="neutral">{x}</Badge>
                    ))}
                  </div>
                  <p className="text-[13px] text-ink-muted">Speaks {st.languages.split(",").map((l) => LANGUAGE_NAMES[l] ?? l).join(", ")}</p>
                </li>
              ))}
            </ul>
          </section>

          {portfolio.length > 0 && (
            <section id="work" aria-labelledby="work-h" className={SECTION}>
              <h2 id="work-h" className={H2}>Recent work</h2>
              <ul className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3">
                {portfolio.map((p) => (
                  <li key={p.id} className="group overflow-hidden rounded-2xl border border-line bg-sand">
                    {/* eslint-disable-next-line @next/next/no-img-element -- uploads served by our own route */}
                    <img src={`/api/portfolio/${p.id}`} alt={p.caption || `Haircut by ${p.staff ?? shop.name}`} loading="lazy" className="aspect-square w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]" />
                    {(p.caption || p.staff) && <p className="truncate px-3 py-2 text-[13px] text-ink-muted">{p.caption || p.staff}</p>}
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section id="reviews" aria-labelledby="reviews-h" className={SECTION}>
            <h2 id="reviews-h" className={H2}>Reviews</h2>
            <p className="mt-2 text-ink-muted">Only customers with a completed visit can leave one.</p>
            {shop.reviews.length === 0 || avg == null ? (
              <div className="mt-8"><EmptyState title="No reviews yet">Reviews appear here after customers’ first completed visits.</EmptyState></div>
            ) : (
              <div className="mt-8 grid gap-8 md:grid-cols-[240px_minmax(0,1fr)]">
                <div className="flex flex-col gap-3">
                  <p className="font-display text-[56px] leading-none tabular text-ink">{avg.toFixed(1)}</p>
                  <Stars value={avg} />
                  <p className="text-sm text-ink-muted">{shop.reviews.length} {shop.reviews.length === 1 ? "review" : "reviews"}</p>
                  <dl className="mt-2 flex flex-col gap-1.5">
                    {dist.map((d) => (
                      <div key={d.n} className="grid grid-cols-[2.5rem_1fr_1.5rem] items-center gap-2 text-[13px] text-ink-muted">
                        <dt>{d.n} star</dt>
                        <dd className="h-1.5 overflow-hidden rounded-full bg-sand">
                          <span className="block h-full rounded-full bg-brass" style={{ width: `${(d.count / shop.reviews.length) * 100}%` }} />
                        </dd>
                        <dd className="tabular text-right">{d.count}</dd>
                      </div>
                    ))}
                  </dl>
                </div>
                <ul className="flex flex-col divide-y divide-line">
                  {shop.reviews.map((r) => (
                    <li key={r.id} className="py-5 first:pt-0">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="font-medium text-ink">{r.name.split(" ")[0]} <span className="font-normal text-ink-muted">· {r.service}</span></p>
                        <span role="img" aria-label={`${r.rating} out of 5`}><Stars value={r.rating} /></span>
                      </div>
                      {r.body && <p className="mt-2 leading-relaxed text-charcoal">{r.body}</p>}
                      {r.reply && (
                        <p className="mt-3 border-l-2 border-brass/50 pl-3 text-sm text-charcoal">
                          <span className="font-medium">Reply from the shop: </span>{r.reply}
                        </p>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <div className="mt-12">
              <h3 className="text-lg font-medium text-ink">Portfolio</h3>
              <div className="mt-4">
                <EmptyState title="No portfolio published yet">
                  Shops publish only photos they have the rights and the customer’s permission to share. This shop hasn’t added any yet.
                </EmptyState>
              </div>
            </div>
          </section>

          <section id="visit" aria-labelledby="visit-h" className={SECTION}>
            <h2 id="visit-h" className={H2}>Hours and location</h2>
            <div className="mt-8 grid gap-8 md:grid-cols-2">
              <div>
                <p className="mb-3 text-[13px] text-ink-muted">Times in {shop.timezone.replace("_", " ")}</p>
                <dl className="flex flex-col">
                  {WEEKDAYS.map((d, i) => {
                    const h = shop.hours.find((x) => x.weekday === i);
                    const today = i === todayWd;
                    return (
                      <div key={d} className={cx("flex justify-between gap-4 border-b border-line py-2.5", today && "font-medium text-ink")}>
                        <dt className="flex items-center gap-2">{d}{today && <Badge tone="green">Today</Badge>}</dt>
                        <dd className={cx("tabular", !h && "text-ink-muted")}>{h ? `${minutesToLabel(h.open_min)} – ${minutesToLabel(h.close_min)}` : "Closed"}</dd>
                      </div>
                    );
                  })}
                </dl>
              </div>
              <div className="flex flex-col gap-4 text-[15px]">
                <p className="flex gap-2.5"><MapPin aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-ink-muted" />{shop.address}</p>
                <p className="flex gap-2.5"><Languages aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-ink-muted" />{languages}</p>
                {shop.accessibility && <p className="flex gap-2.5"><Accessibility aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-ink-muted" />{shop.accessibility}</p>}
                <a href={mapHref} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center font-medium text-ink underline decoration-brass/50 decoration-1 underline-offset-4 transition-colors hover:decoration-ink">
                  Open in map ↗
                </a>
                <div className="rounded-[var(--radius-card)] border border-line bg-paper p-5">
                  <p className="mb-2 flex items-center gap-2 font-medium text-ink"><ScrollText aria-hidden="true" className="size-4 text-ink-muted" />Shop policies</p>
                  <p className="leading-relaxed text-charcoal">{shop.policy_text}</p>
                  <p className="mt-2 text-ink-muted">Free cancellation up to {shop.cancel_notice_hours} hours before.</p>
                </div>
              </div>
            </div>
          </section>

          <section aria-labelledby="extra-h" className={SECTION}>
            <h2 id="extra-h" className="sr-only">Waitlist and reports</h2>
            <div className="grid gap-4 md:grid-cols-2">
              <div className="rounded-[var(--radius-card)] border border-line bg-paper p-5">
                <p className="flex items-center gap-2 font-medium"><Hourglass aria-hidden="true" className="size-4 text-brass" />Day fully booked?</p>
                <p className="mt-1 text-sm text-ink-muted">Join the waitlist. If a time opens, you get an offer that lasts 2 hours.</p>
                {user ? (
                  <ActionForm action={joinWaitlist} resetOnOk className="mt-3 grid gap-2 sm:grid-cols-[1fr_9.5rem]">
                    <input type="hidden" name="shop" value={shop.slug} />
                    <label htmlFor="wl-s" className="sr-only">Service</label>
                    <select id="wl-s" name="service" className="min-h-11 rounded-xl border border-line-strong bg-paper px-3 text-sm">
                      {shop.services.map((sv) => <option key={sv.id} value={sv.id}>{sv.name}</option>)}
                    </select>
                    <label htmlFor="wl-d" className="sr-only">Day</label>
                    <input id="wl-d" name="day" type="date" min={today} defaultValue={today} className="min-h-11 rounded-xl border border-line-strong bg-paper px-3 text-sm" />
                    <div className="sm:col-span-2"><SubmitButton size="sm" variant="secondary">Join the waitlist</SubmitButton></div>
                  </ActionForm>
                ) : (
                  <Link href={`/login?next=/shops/${shop.slug}`} className="mt-3 inline-block text-sm font-medium underline decoration-brass/50 underline-offset-4">Sign in to join</Link>
                )}
              </div>
              <details className="rounded-[var(--radius-card)] border border-line bg-paper p-5">
                <summary className="flex cursor-pointer items-center gap-2 font-medium"><Flag aria-hidden="true" className="size-4 text-ink-muted" />Something wrong with this listing?</summary>
                {user ? (
                  <ActionForm action={openCustomerCase} resetOnOk className="mt-3 flex flex-col gap-2">
                    <input type="hidden" name="shop" value={shop.slug} />
                    <input type="hidden" name="kind" value="report_profile" />
                    <input type="hidden" name="ref" value={`org:${shop.slug}`} />
                    <label htmlFor="rp-s" className="sr-only">What’s wrong</label>
                    <input id="rp-s" name="subject" required minLength={4} placeholder="e.g. Prices out of date, closed down…" className="min-h-11 rounded-xl border border-line-strong bg-paper px-3 text-sm" />
                    <label htmlFor="rp-b" className="sr-only">Details</label>
                    <textarea id="rp-b" name="body" rows={3} placeholder="Details (optional)" className="rounded-xl border border-line-strong bg-paper px-3 py-2 text-sm" />
                    <div><SubmitButton size="sm" variant="secondary">Send to the trust team</SubmitButton></div>
                  </ActionForm>
                ) : (
                  <p className="mt-2 text-sm text-ink-muted"><Link href={`/login?next=/shops/${shop.slug}`} className="underline">Sign in</Link> to report it.</p>
                )}
              </details>
            </div>
          </section>
        </div>
      </div>

      {/* Phone: the booking action stays in reach */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-ivory/95 px-4 py-3 backdrop-blur lg:hidden">
        <div className="mx-auto flex max-w-xl items-center gap-3">
          <div className="min-w-0 flex-1 text-sm">
            <p className="truncate font-medium text-ink">{shop.name}</p>
            <p className={shop.openNow ? "text-ok" : "text-ink-muted"}>{shop.openNow ? `Open · ${todayLabel}` : `Closed now · ${todayLabel}`}</p>
          </div>
          <ButtonLink href={bookHref}>Book a time</ButtonLink>
        </div>
      </div>
    </div>
  );
}
