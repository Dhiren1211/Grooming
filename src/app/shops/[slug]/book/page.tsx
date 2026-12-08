import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { Check, Clock, Languages, Sparkles, Sun, Sunrise, Sunset } from "lucide-react";
import { Card, Eyebrow, Monogram, Notice, PriceTag, Textarea, Field, Select, buttonClass, cx } from "@/components/ui";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { LANGUAGE_NAMES, shopBySlug } from "@/lib/queries";
import { currentUser } from "@/lib/auth";
import { all } from "@/lib/db";
import { availabilityByDay, daySlots, eligibleStaff, nextOpening } from "@/lib/booking";
import { marketEstimate } from "@/lib/pricing";
import { formatMoney, publishedPriceLabel, PRICE_KIND_LABEL } from "@/lib/money";
import { addDays, formatDateTime, formatYmd, isValidYmd, todayInZone } from "@/lib/time";
import { requestBooking } from "@/app/actions/booking";
import { PURPOSES } from "@/lib/consultation";

export const metadata: Metadata = { title: "Book" };

type SP = Record<string, string | string[] | undefined>;
const s = (v: string | string[] | undefined) => (typeof v === "string" ? v : "");

export default async function BookPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<SP> }) {
  const { slug } = await params;
  const sp = await searchParams;
  const shop = shopBySlug(slug);
  if (!shop) notFound();
  const user = await currentUser();

  const service = shop.services.find((x) => x.id === s(sp.service));
  const staffList = service ? eligibleStaff(service.id, shop.location_id) : [];
  const staffId = staffList.some((x) => x.id === s(sp.staff)) ? s(sp.staff) : "";
  const barberChosen = Boolean(service) && (s(sp.staff) === "any" || Boolean(staffId) || staffList.length === 1);
  const today = todayInZone(shop.timezone);
  const strip = service && barberChosen ? availabilityByDay(shop.location_id, service.id, today, 14, staffId || null) : [];
  // With no day picked, open on the first day that still has a time.
  const date = isValidYmd(s(sp.date)) && s(sp.date) >= today ? s(sp.date) : strip.find((d) => d.count > 0)?.date ?? today;
  const slots = service && barberChosen ? daySlots(shop.location_id, service.id, date, staffId || null) : [];
  const slot = slots.find((x) => x.startIso === s(sp.slot));
  const next = service && barberChosen && slots.length === 0 ? nextOpening(shop.location_id, service.id, addDays(date, 1), staffId || null, 30) : null;
  const barberCards = service && !barberChosen
    ? staffList.map((st) => ({ ...st, next: nextOpening(shop.location_id, service.id, today, st.id, 14) }))
    : [];
  const categories = [...new Set(shop.services.map((x) => x.category))];
  const consultations = user
    ? all<{ id: string; purpose: string; created_at: string }>(
        `SELECT id, purpose, created_at FROM consultations WHERE customer_user_id = ? AND deleted_at IS NULL AND result_json IS NOT NULL ORDER BY created_at DESC LIMIT 10`,
        user.id,
      )
    : [];
  const preselectConsult = s(sp.consultation);

  const href = (patch: Record<string, string>) => {
    const q = new URLSearchParams({ service: service?.id ?? "", staff: staffId || (barberChosen ? "any" : ""), date: s(sp.date), ...patch });
    if (preselectConsult) q.set("consultation", preselectConsult);
    for (const [k, v] of [...q.entries()]) if (!v) q.delete(k);
    return `/shops/${slug}/book?${q.toString()}`;
  };

  const step = !service ? 1 : !barberChosen ? 2 : !slot ? 3 : 4;
  const barberName = staffId ? staffList.find((x) => x.id === staffId)?.display_name : "Any available barber";
  const part = (label: string) => Number(label.slice(0, 2));
  const dayParts = [
    { key: "Morning", icon: Sunrise, items: slots.filter((x) => part(x.label) < 12) },
    { key: "Afternoon", icon: Sun, items: slots.filter((x) => part(x.label) >= 12 && part(x.label) < 17) },
    { key: "Evening", icon: Sunset, items: slots.filter((x) => part(x.label) >= 17) },
  ].filter((p) => p.items.length > 0);

  return (
    <div className="page">
      <nav aria-label="Breadcrumb" className="mb-6 text-sm text-ink-muted">
        <Link href="/search" className="hover:text-ink">Find a barber</Link> <span aria-hidden="true">/</span>{" "}
        <Link href={`/shops/${slug}`} className="hover:text-ink">{shop.name}</Link> <span aria-hidden="true">/</span> <span className="text-ink">Book</span>
      </nav>
      <Eyebrow className="mb-3">Book a time</Eyebrow>
      <h1 className="font-display text-[42px] leading-[1.02] sm:text-[56px]">{shop.name}</h1>

      <ol className="mt-8 flex max-w-2xl items-center gap-3 text-sm" aria-label="Booking steps">
        {["Service", "Barber", "Time", "Confirm"].map((label, i) => (
          <li key={label} aria-current={step === i + 1 ? "step" : undefined} className="flex flex-1 items-center gap-3 last:flex-none">
            <span className={cx("inline-flex items-center gap-2 whitespace-nowrap", step === i + 1 ? "font-medium text-ink" : step > i + 1 ? "text-ink" : "text-ink-muted")}>
              <span
                className={cx(
                  "inline-flex size-7 items-center justify-center rounded-full text-[13px] tabular",
                  step === i + 1 ? "bg-ink text-ivory" : step > i + 1 ? "bg-brass-soft text-brass" : "border border-line-strong",
                )}
              >
                {step > i + 1 ? <Check aria-hidden="true" className="size-3.5" /> : i + 1}
              </span>
              <span className={cx(step !== i + 1 && "max-sm:sr-only")}>{label}</span>
            </span>
            {i < 3 && <span aria-hidden="true" className={cx("h-px min-w-6 flex-1", step > i + 1 ? "bg-brass" : "bg-line-strong")} />}
          </li>
        ))}
      </ol>

      <div className="mt-10 grid gap-10 lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-14">
      <div className="min-w-0">

      {/* Step 1: service */}
      <section aria-labelledby="step-service">
        <h2 id="step-service" className="mb-4 text-[28px] leading-tight"><span className="mr-2 text-brass">1.</span> Choose a service</h2>
        {service ? (
          <Card className="flex items-center justify-between gap-4 p-5">
            <div>
              <p className="text-lg font-medium">{service.name}</p>
              <p className="text-sm text-ink-muted">{service.duration_min} min · {publishedPriceLabel(service)}</p>
            </div>
            <Link href={`/shops/${slug}/book${preselectConsult ? `?consultation=${preselectConsult}` : ""}`} className="text-sm font-medium text-ink underline decoration-brass/50 decoration-1 underline-offset-4 transition-colors hover:decoration-ink">Change</Link>
          </Card>
        ) : (
          <div className="flex flex-col gap-7">
            {categories.map((cat) => (
              <div key={cat}>
                <h3 className="mb-3 text-[13px] font-semibold uppercase tracking-[0.12em] text-brass">{cat}</h3>
                <ul className="grid gap-3 sm:grid-cols-2">
                  {shop.services.filter((x) => x.category === cat).map((x) => (
                    <li key={x.id}>
                      <Link
                        href={`/shops/${slug}/book?service=${x.id}${preselectConsult ? `&consultation=${preselectConsult}` : ""}`}
                        className="lift group flex h-full flex-col gap-2 rounded-2xl border border-line bg-paper p-5 shadow-[var(--shadow-soft)] hover:border-bone/60"
                      >
                        <span className="flex items-start justify-between gap-4">
                          <span className="text-[17px] font-medium text-ink">{x.name}</span>
                          <span className="shrink-0 text-right tabular font-medium text-ink">{publishedPriceLabel(x)}</span>
                        </span>
                        {x.description && <span className="line-clamp-2 text-sm leading-relaxed text-ink-muted">{x.description}</span>}
                        <span className="mt-auto inline-flex items-center gap-1.5 pt-1 text-[13px] text-ink-muted"><Clock aria-hidden="true" className="size-3.5" />{x.duration_min} min</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Step 2: barber */}
      {service && (
        <section className="mt-12" aria-labelledby="step-barber">
          <h2 id="step-barber" className="mb-4 text-[28px] leading-tight"><span className="mr-2 text-brass">2.</span> Pick your barber</h2>
          {barberChosen ? (
            <Card className="flex items-center justify-between gap-4 p-5">
              <div className="flex items-center gap-3">
                {staffId ? <Monogram name={barberName ?? ""} size="sm" /> : <span className="inline-flex size-9 items-center justify-center rounded-full bg-brass-soft text-brass"><Sparkles aria-hidden="true" className="size-4" /></span>}
                <p className="text-lg font-medium">{barberName}</p>
              </div>
              {staffList.length > 1 && <Link href={href({ staff: "", date: "", slot: "" })} className="text-sm font-medium text-ink underline decoration-brass/50 decoration-1 underline-offset-4 transition-colors hover:decoration-ink">Change</Link>}
            </Card>
          ) : (
            <ul className="grid gap-3 sm:grid-cols-2">
              <li>
                <Link href={href({ staff: "any", slot: "" })} className="lift flex h-full items-center gap-4 rounded-2xl border border-line bg-paper p-5 shadow-[var(--shadow-soft)] hover:border-bone/60">
                  <span className="inline-flex size-12 shrink-0 items-center justify-center rounded-full bg-brass-soft text-brass"><Sparkles aria-hidden="true" className="size-5" /></span>
                  <span>
                    <span className="block text-[17px] font-medium">Any available barber</span>
                    <span className="block text-sm text-ink-muted">Most open times · we pick whoever is free</span>
                  </span>
                </Link>
              </li>
              {barberCards.map((st) => (
                <li key={st.id}>
                  <Link href={href({ staff: st.id, slot: "" })} className="lift flex h-full items-center gap-4 rounded-2xl border border-line bg-paper p-5 shadow-[var(--shadow-soft)] hover:border-bone/60">
                    <Monogram name={st.display_name} />
                    <span className="min-w-0">
                      <span className="block text-[17px] font-medium">{st.display_name}</span>
                      <span className="block text-sm text-ink-muted">{st.title}</span>
                      <span className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px]">
                        <span className="inline-flex items-center gap-1 text-ink-muted"><Languages aria-hidden="true" className="size-3.5" />{st.languages.split(",").map((l) => LANGUAGE_NAMES[l] ?? l).join(", ")}</span>
                        <span className={st.next ? "text-ok" : "text-ink-muted"}>{st.next ? `Next: ${st.next.date === today ? "today" : formatYmd(st.next.date)} ${st.next.label}` : "Fully booked for 2 weeks"}</span>
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {/* Step 3: date & time */}
      {service && barberChosen && (
        <section className="mt-12" aria-labelledby="step-time">
          <h2 id="step-time" className="mb-4 text-[28px] leading-tight"><span className="mr-2 text-brass">3.</span> Choose a day and time</h2>
          <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-2" role="group" aria-label="Date">
            {strip.map((d) => {
              const [wd, ...rest] = formatYmd(d.date).split(",");
              const full = d.count === 0;
              return (
                <Link
                  key={d.date}
                  href={href({ date: d.date, slot: "" })}
                  aria-current={d.date === date ? "date" : undefined}
                  aria-disabled={full || undefined}
                  className={cx(
                    "flex min-h-[4.5rem] min-w-[4.75rem] shrink-0 flex-col items-center justify-center rounded-2xl border px-3 text-sm transition-colors duration-150",
                    d.date === date ? "border-ink bg-ink font-medium text-ivory" : full ? "border-line bg-transparent text-ink-muted/60" : "border-line bg-paper hover:border-ink",
                  )}
                >
                  <span className="text-[12px]">{d.date === today ? "Today" : wd}</span>
                  <span className="tabular font-display text-[20px] leading-tight">{rest.join("").trim().split(" ").reverse()[0] ?? ""}</span>
                  <span className={cx("text-[11px]", d.date === date ? "text-ivory/70" : full ? "" : "text-ok")}>{d.closed ? "Closed" : full ? "Full" : `${d.count} open`}</span>
                </Link>
              );
            })}
          </div>

          <div className="mt-5">
            {slots.length === 0 ? (
              <div className="flex flex-col items-start gap-3 rounded-2xl border border-dashed border-line-strong p-6">
                <p className="font-medium">No open times on {formatYmd(date)}</p>
                <p className="text-sm text-ink-muted">The shop is closed, the barber is off, or every time is taken.</p>
                {next ? (
                  <Link href={href({ date: next.date, slot: next.startIso })} className={buttonClass({ variant: "secondary", size: "sm" })}>
                    Next opening: {formatYmd(next.date)} at {next.label}
                  </Link>
                ) : staffId ? (
                  <Link href={href({ staff: "any", slot: "" })} className={buttonClass({ variant: "secondary", size: "sm" })}>Try any available barber</Link>
                ) : null}
              </div>
            ) : (
              <div className="flex flex-col gap-5">
                {dayParts.map((p) => (
                  <div key={p.key}>
                    <p className="mb-2 inline-flex items-center gap-2 text-sm font-medium text-ink-muted"><p.icon aria-hidden="true" className="size-4 text-brass" />{p.key}</p>
                    <ul className="grid grid-cols-3 gap-2 sm:grid-cols-5 xl:grid-cols-6">
                      {p.items.map((x) => (
                        <li key={x.startIso}>
                          <Link
                            href={href({ date, slot: x.startIso })}
                            aria-current={slot?.startIso === x.startIso ? "true" : undefined}
                            className={cx(
                              "tabular flex min-h-11 items-center justify-center rounded-xl border text-sm transition-colors duration-150",
                              slot?.startIso === x.startIso ? "border-ink bg-ink text-ivory" : "border-line-strong bg-paper hover:border-ink",
                            )}
                          >
                            {x.label}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
                <p className="text-[13px] text-ink-muted">Times shown in shop time ({shop.timezone.replace("_", " ")}).</p>
              </div>
            )}
          </div>
        </section>
      )}

      {/* Step 3: review */}
      {service && slot && (
        <section className="mt-12" aria-labelledby="step-review">
          <h2 id="step-review" className="mb-4 text-[28px] leading-tight"><span className="mr-2 text-brass">4.</span> Review & request</h2>
          <Card className="p-6">
            <dl className="grid gap-4 sm:grid-cols-2">
              <div>
                <dt className="text-xs text-ink-muted">When</dt>
                <dd className="font-medium">{formatDateTime(slot.startIso, shop.timezone)}</dd>
              </div>
              <div>
                <dt className="text-xs text-ink-muted">Barber</dt>
                <dd className="font-medium">
                  {staffId ? barberName : "First available barber — assigned when you send the request"}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-ink-muted">Service</dt>
                <dd className="font-medium">{service.name} · about {service.duration_min} min</dd>
              </div>
              <div>
                <dt className="text-xs text-ink-muted">Payment</dt>
                <dd className="font-medium">Pay at the shop — nothing is charged online</dd>
              </div>
            </dl>

            <div className="mt-6 flex flex-wrap gap-8 border-t border-line pt-5">
              <PriceTag kind={PRICE_KIND_LABEL.published} value={publishedPriceLabel(service)} note="From the shop’s menu" />
              {(() => {
                const est = marketEstimate(service.canonical, shop, shop.currency);
                return est.kind === "estimate" ? (
                  <PriceTag kind={PRICE_KIND_LABEL.estimate} value={formatMoney(est.medianMinor, est.currency)} note={`Median of ${est.sample} nearby shops`} />
                ) : (
                  <PriceTag kind={PRICE_KIND_LABEL.estimate} value="Not enough data" note="Fewer than 3 comparable shops" />
                );
              })()}
            </div>
            {(service.price_model === "quote" || service.price_model === "range" || service.price_model === "from") && (
              <div className="mt-4">
                <Notice tone="warn">
                  The final price depends on your hair and the result you want. Your barber will confirm a quote before starting — you can say no.
                </Notice>
              </div>
            )}

            {user ? (
              <ActionForm action={requestBooking} className="mt-6 flex flex-col gap-4">
                <input type="hidden" name="locationId" value={shop.location_id} />
                <input type="hidden" name="serviceId" value={service.id} />
                <input type="hidden" name="staffId" value={staffId} />
                <input type="hidden" name="startIso" value={slot.startIso} />
                <input type="hidden" name="idem" value={crypto.randomUUID()} />
                {consultations.length > 0 && (
                  <Field
                    label="Share a consultation"
                    htmlFor="consultationId"
                    optional
                    hint="Your barber sees the notes and any photo you added. Nothing is shared unless you choose one here."
                  >
                    <Select id="consultationId" name="consultationId" defaultValue={preselectConsult}>
                      <option value="">Don’t share a consultation</option>
                      {consultations.map((c) => (
                        <option key={c.id} value={c.id}>
                          {PURPOSES[c.purpose as keyof typeof PURPOSES] ?? c.purpose} · {formatDateTime(c.created_at, shop.timezone)}
                        </option>
                      ))}
                    </Select>
                  </Field>
                )}
                <Field label="Note for your barber" htmlFor="note" optional>
                  <Textarea id="note" name="note" maxLength={500} placeholder="Anything they should know before you arrive…" />
                </Field>
                <p className="text-sm text-ink-muted">
                  {shop.policy_text} Your barber accepts or declines the request; it expires if they don’t answer within 24 hours.
                </p>
                <div>
                  <SubmitButton size="lg" pendingLabel="Sending request…">Send booking request</SubmitButton>
                </div>
              </ActionForm>
            ) : (
              <div className="mt-6 flex flex-wrap items-center gap-3">
                <Link href={`/login?next=${encodeURIComponent(href({ slot: slot.startIso }))}`} className={buttonClass({ size: "lg" })}>
                  Sign in to request this time
                </Link>
                <span className="text-sm text-ink-muted">You need an account so the shop can reach you.</span>
              </div>
            )}
          </Card>
        </section>
      )}
      </div>

      {/* The booking so far: fills in as the customer chooses */}
      <aside aria-label="Your booking" className="lg:sticky lg:top-24 lg:self-start">
        <div className="rounded-[var(--radius-card)] bg-ink p-6 text-ivory">
          <p className="text-[13px] font-medium text-brass-light">Your booking</p>
          <p className="mt-1 font-display text-[28px] leading-tight">{shop.name}</p>
          <p className="mt-1 text-sm text-ivory/65">{shop.address}</p>
          <dl className="mt-6 flex flex-col divide-y divide-ivory/10 text-sm">
            <div className="flex justify-between gap-4 py-3">
              <dt className="text-ivory/60">Service</dt>
              <dd className="text-right font-medium">{service ? service.name : <span className="text-ivory/45">Not chosen</span>}</dd>
            </div>
            <div className="flex justify-between gap-4 py-3">
              <dt className="text-ivory/60">Barber</dt>
              <dd className="text-right font-medium">{barberChosen ? (staffId ? barberName : "Any available") : <span className="text-ivory/45">—</span>}</dd>
            </div>
            <div className="flex justify-between gap-4 py-3">
              <dt className="text-ivory/60">When</dt>
              <dd className="text-right font-medium">{slot ? formatDateTime(slot.startIso, shop.timezone) : <span className="text-ivory/45">Not chosen</span>}</dd>
            </div>
            <div className="flex items-baseline justify-between gap-4 py-3">
              <dt className="text-ivory/60">Published price</dt>
              <dd className="text-right font-display text-2xl tabular">{service ? publishedPriceLabel(service) : <span className="font-sans text-sm text-ivory/45">—</span>}</dd>
            </div>
          </dl>
          <p className="mt-4 border-t border-ivory/10 pt-4 text-[13px] leading-relaxed text-ivory/65">Pay at the shop. Nothing is charged online. Your barber answers within 24 hours.</p>
        </div>
      </aside>
      </div>
    </div>
  );
}
