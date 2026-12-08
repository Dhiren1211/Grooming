import Link from "next/link";
import type { Metadata } from "next";
import { ArrowLeft } from "lucide-react";
import { Card, Field, Input, PageHeader, Textarea, buttonClass, cx } from "@/components/ui";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { requireWorkspace } from "@/lib/permissions";
import { all } from "@/lib/db";
import { daySlots, eligibleStaff } from "@/lib/booking";
import { publishedPriceLabel, type PriceModel } from "@/lib/money";
import { addDays, formatYmd, isValidYmd, todayInZone } from "@/lib/time";
import { createStaffBooking } from "@/app/actions/studio";

export const metadata: Metadata = { title: "Studio · New booking" };

type SP = { service?: string; staff?: string; date?: string; time?: string };

export default async function NewBookingPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const ws = await requireWorkspace("bookings.manage");
  const services = all<{ id: string; name: string; duration_min: number; price_model: PriceModel; price_min: number | null; price_max: number | null; currency: string }>(
    `SELECT id, name, duration_min, price_model, price_min, price_max, currency FROM services WHERE org_id = ? AND active = 1 ORDER BY category, price_min`,
    ws.orgId,
  );
  const service = services.find((s) => s.id === sp.service) ?? services[0];
  const team = service ? eligibleStaff(service.id, ws.locationId) : [];
  const staff = team.some((t) => t.id === sp.staff) ? sp.staff! : "";
  const today = todayInZone(ws.timezone);
  const date = sp.date && isValidYmd(sp.date) && sp.date >= today ? sp.date : today;
  const slots = service ? daySlots(ws.locationId, service.id, date, staff || null, { leadMin: 0 }) : [];
  const time = sp.time && /^\d{2}:\d{2}$/.test(sp.time) ? sp.time : slots[0]?.label ?? "";
  const q = (patch: Partial<SP>) => {
    const p = new URLSearchParams({ service: service?.id ?? "", staff, date, time, ...patch });
    for (const [k, v] of [...p.entries()]) if (!v) p.delete(k);
    return `/studio/bookings/new?${p}`;
  };

  return (
    <>
      <Link href="/studio/bookings" className="mb-4 inline-flex items-center gap-1.5 text-sm text-ink-muted hover:text-ink">
        <ArrowLeft aria-hidden="true" className="size-4" />All bookings
      </Link>
      <PageHeader eyebrow="Bookings" title="New booking" description="For bookings that come in by phone, message or at the desk. It’s confirmed straight away and protected against double-booking." />

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <Card className="p-6 sm:p-8">
          <ol className="flex flex-col gap-8">
            <li>
              <h2 className="mb-3 text-[22px]"><span className="mr-2 text-brass">1.</span>Service</h2>
              <div className="flex flex-wrap gap-2">
                {services.map((s) => (
                  <Link key={s.id} href={q({ service: s.id, time: "" })} aria-current={s.id === service?.id ? "true" : undefined}
                    className={cx("rounded-2xl border px-4 py-2.5 text-sm transition-colors", s.id === service?.id ? "border-ink bg-ink text-ivory" : "border-line-strong bg-paper hover:border-ink")}>
                    <span className="font-medium">{s.name}</span> <span className="opacity-70">· {s.duration_min} min · {publishedPriceLabel(s)}</span>
                  </Link>
                ))}
              </div>
            </li>
            <li>
              <h2 className="mb-3 text-[22px]"><span className="mr-2 text-brass">2.</span>Barber</h2>
              <div className="flex flex-wrap gap-2">
                {[{ id: "", display_name: "Anyone free" }, ...team].map((t) => (
                  <Link key={t.id || "any"} href={q({ staff: t.id, time: "" })} aria-current={t.id === staff ? "true" : undefined}
                    className={cx("min-h-10 rounded-full border px-4 py-2 text-sm font-medium transition-colors", t.id === staff ? "border-ink bg-ink text-ivory" : "border-line-strong bg-paper hover:border-ink")}>
                    {t.display_name}
                  </Link>
                ))}
              </div>
            </li>
            <li>
              <h2 className="mb-3 text-[22px]"><span className="mr-2 text-brass">3.</span>Day and time</h2>
              <div className="flex gap-1.5 overflow-x-auto pb-1">
                {Array.from({ length: 14 }, (_, i) => addDays(today, i)).map((d) => (
                  <Link key={d} href={q({ date: d, time: "" })} className={cx("shrink-0 rounded-full border px-3 py-1.5 text-[13px]", d === date ? "border-ink bg-ink text-ivory" : "border-line-strong hover:border-ink")}>
                    {d === today ? "Today" : formatYmd(d)}
                  </Link>
                ))}
              </div>
              {slots.length === 0 ? (
                <p className="mt-3 rounded-xl border border-dashed border-line-strong p-4 text-sm text-ink-muted">No open times on {formatYmd(date)}. You can still type a time below — it’s checked against the calendar when you save.</p>
              ) : (
                <div className="mt-3 grid grid-cols-4 gap-2 sm:grid-cols-6 lg:grid-cols-8">
                  {slots.map((s) => (
                    <Link key={s.startIso} href={q({ time: s.label })} className={cx("tabular flex min-h-10 items-center justify-center rounded-xl border text-sm", s.label === time ? "border-ink bg-ink text-ivory" : "border-line-strong bg-paper hover:border-ink")}>
                      {s.label}
                    </Link>
                  ))}
                </div>
              )}
            </li>
          </ol>

          {service && (
            <ActionForm action={createStaffBooking} className="mt-8 grid gap-4 border-t border-line pt-8 sm:grid-cols-2">
              <h2 className="text-[22px] sm:col-span-2"><span className="mr-2 text-brass">4.</span>Customer</h2>
              <input type="hidden" name="serviceId" value={service.id} />
              <input type="hidden" name="staffId" value={staff} />
              <Field label="Date" htmlFor="nb-date"><Input id="nb-date" name="date" type="date" min={today} defaultValue={date} required /></Field>
              <Field label="Start time" htmlFor="nb-time"><Input id="nb-time" name="time" type="time" step={300} defaultValue={time} required /></Field>
              <Field label="Customer name" htmlFor="nb-name" hint="For a guest without an account."><Input id="nb-name" name="guestName" maxLength={80} autoComplete="off" /></Field>
              <Field label="Phone" htmlFor="nb-phone" optional><Input id="nb-phone" name="phone" type="tel" maxLength={30} autoComplete="off" /></Field>
              <div className="sm:col-span-2">
                <Field label="Or their account email" htmlFor="nb-email" optional hint="Links the booking to their account, so they see it and get reminders.">
                  <Input id="nb-email" name="email" type="email" autoComplete="off" />
                </Field>
              </div>
              <div className="sm:col-span-2">
                <Field label="Note" htmlFor="nb-note" optional><Textarea id="nb-note" name="note" rows={2} maxLength={500} /></Field>
              </div>
              <div className="sm:col-span-2"><SubmitButton size="lg" pendingLabel="Booking…">Confirm booking</SubmitButton></div>
            </ActionForm>
          )}
        </Card>

        <aside className="flex flex-col gap-3 xl:sticky xl:top-24 xl:self-start">
          <div className="rounded-[var(--radius-card)] bg-ink p-6 text-ivory">
            <p className="text-[13px] font-medium text-brass-light">Summary</p>
            <dl className="mt-3 flex flex-col divide-y divide-ivory/10 text-sm">
              <div className="flex justify-between gap-3 py-2.5"><dt className="text-ivory/60">Service</dt><dd className="text-right font-medium">{service?.name ?? "—"}</dd></div>
              <div className="flex justify-between gap-3 py-2.5"><dt className="text-ivory/60">Barber</dt><dd className="text-right font-medium">{team.find((t) => t.id === staff)?.display_name ?? "Anyone free"}</dd></div>
              <div className="flex justify-between gap-3 py-2.5"><dt className="text-ivory/60">When</dt><dd className="text-right font-medium">{formatYmd(date)}{time ? ` · ${time}` : ""}</dd></div>
              <div className="flex justify-between gap-3 py-2.5"><dt className="text-ivory/60">Price</dt><dd className="text-right font-medium">{service ? publishedPriceLabel(service) : "—"}</dd></div>
            </dl>
          </div>
          <Link href={`/studio/calendar?date=${date}`} className={buttonClass({ variant: "secondary", size: "sm" })}>Check the calendar for this day</Link>
        </aside>
      </div>
    </>
  );
}
