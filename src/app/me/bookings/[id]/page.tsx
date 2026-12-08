import Link from "next/link";
import { CalendarPlus, CalendarClock, CheckCircle2, MapPin, MessageSquare } from "lucide-react";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { Badge, Card, Notice, PriceTag, Field, Textarea, ButtonLink, buttonClass } from "@/components/ui";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { requireUser } from "@/lib/auth";
import { get } from "@/lib/db";
import { cancellationTerms, expireStale, sendDueReminders, STATUS_LABEL, STATUS_TONE, type AppointmentStatus } from "@/lib/booking";
import { formatMoney, publishedPriceLabel, PRICE_KIND_LABEL, type PriceModel } from "@/lib/money";
import { formatDateTime } from "@/lib/time";
import { cancelMyBooking, leaveReview } from "@/app/actions/booking";

export const metadata: Metadata = { title: "Booking" };

/** Google Calendar wants UTC stamps like 20261208T050000Z. */
const gcal = (iso: string) => iso.replace(/[-:]/g, "").replace(/\.\d{3}/, "");

const STEPS: AppointmentStatus[] = ["pending", "confirmed", "checked_in", "in_service", "completed"];

export default async function BookingDetail({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ new?: string; moved?: string }> }) {
  const { id } = await params;
  const { new: isNew, moved } = await searchParams;
  const user = await requireUser(`/me/bookings/${id}`);
  expireStale();
  sendDueReminders();
  const a = get<{
    id: string;
    status: AppointmentStatus;
    start_at: string;
    end_at: string;
    status_reason: string | null;
    price_snapshot: string;
    quote_minor: number | null;
    customer_note: string;
    consultation_id: string | null;
    customer_user_id: string;
    shop: string;
    slug: string;
    address: string;
    timezone: string;
    cancel_notice_hours: number;
    staff: string;
    payment_state: string;
    reviewed: number;
    lat: number;
    lng: number;
  }>(
    `SELECT a.*, o.name AS shop, o.slug, l.address, l.lat, l.lng, l.timezone, l.cancel_notice_hours, st.display_name AS staff,
            (SELECT COUNT(*) FROM reviews r WHERE r.appointment_id = a.id) AS reviewed
     FROM appointments a JOIN organizations o ON o.id = a.org_id JOIN locations l ON l.id = a.location_id JOIN staff st ON st.id = a.staff_id
     WHERE a.id = ?`,
    id,
  );
  if (!a || a.customer_user_id !== user.id) notFound();
  const snap = JSON.parse(a.price_snapshot) as {
    service_name: string;
    price_model: PriceModel;
    price_min: number | null;
    price_max: number | null;
    currency: string;
    duration_min: number;
  };
  const terms = cancellationTerms(a.start_at, a.cancel_notice_hours);
  const cancellable = a.status === "pending" || a.status === "confirmed";
  const stepIdx = STEPS.indexOf(a.status);

  return (
    <div className="page page-3xl">
      <nav aria-label="Breadcrumb" className="mb-4 text-sm text-ink-muted">
        <Link href="/me" className="hover:text-ink">Your bookings</Link> <span aria-hidden="true">/</span> {snap.service_name}
      </nav>

      {(isNew || moved) && ["pending", "confirmed"].includes(a.status) && (
        <section className="relative mb-6 overflow-hidden rounded-[var(--radius-card)] bg-ink p-7 text-ivory sm:p-9">
          <div aria-hidden="true" className="pointer-events-none absolute -right-20 -top-20 size-72 rounded-full bg-[radial-gradient(circle,rgb(216_207_188/0.2),transparent_65%)]" />
          <CheckCircle2 aria-hidden="true" className="size-9 text-brass-light" />
          <h1 className="mt-3 font-display text-[36px] leading-tight sm:text-[44px]">
            {moved ? "Booking moved" : a.status === "confirmed" ? "You’re booked" : "Request sent"}
          </h1>
          <p className="mt-2 max-w-xl text-ivory/75">
            {a.status === "pending"
              ? `${a.staff} will accept or decline — usually within a few hours. We’ll notify you here, and the request expires if there’s no answer within 24 hours.`
              : `See you ${formatDateTime(a.start_at, a.timezone)} at ${a.shop}.`}
          </p>
          <p className="mt-4 text-[15px] font-medium text-brass-light">{formatDateTime(a.start_at, a.timezone)} · {snap.service_name} · with {a.staff}</p>
        </section>
      )}

      <Card className="p-6 sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="font-display text-3xl font-medium tracking-tight">{snap.service_name}</h1>
            <p className="mt-1 text-ink-muted">{a.shop} · with {a.staff}</p>
          </div>
          <Badge tone={STATUS_TONE[a.status]}>{STATUS_LABEL[a.status]}</Badge>
        </div>

        {stepIdx >= 0 && (
          <ol className="mt-6 grid grid-cols-5 gap-1.5" aria-label="Booking progress">
            {STEPS.map((s, i) => (
              <li key={s} className="flex flex-col gap-1.5">
                <span className={`h-1.5 rounded-full ${i <= stepIdx ? "bg-action" : "bg-sand"}`} />
                <span className={`text-[11px] ${i === stepIdx ? "font-semibold text-ink" : "text-ink-muted"}`}>{STATUS_LABEL[s]}</span>
              </li>
            ))}
          </ol>
        )}

        {a.status_reason && (a.status === "declined" || a.status === "cancelled" || a.status === "expired") && (
          <div className="mt-5"><Notice tone="warn" title="Reason">{a.status_reason}</Notice></div>
        )}

        <dl className="mt-6 grid gap-4 border-t border-line pt-6 sm:grid-cols-2">
          <div><dt className="text-xs text-ink-muted">When</dt><dd className="font-medium">{formatDateTime(a.start_at, a.timezone)}</dd></div>
          <div><dt className="text-xs text-ink-muted">Where</dt><dd className="font-medium">{a.address}</dd></div>
          <div><dt className="text-xs text-ink-muted">Duration</dt><dd className="font-medium">About {snap.duration_min} min</dd></div>
          <div><dt className="text-xs text-ink-muted">Payment</dt><dd className="font-medium">{a.payment_state === "pay_at_shop" ? "Pay at the shop" : a.payment_state}</dd></div>
          {a.customer_note && <div className="sm:col-span-2"><dt className="text-xs text-ink-muted">Your note</dt><dd>{a.customer_note}</dd></div>}
          {a.consultation_id && (
            <div className="sm:col-span-2"><dt className="text-xs text-ink-muted">Consultation</dt><dd><Link href={`/consult/${a.consultation_id}`} className="font-medium text-ink underline decoration-brass/50 decoration-1 underline-offset-4 transition-colors hover:decoration-ink">Shared with the shop — view or stop sharing</Link></dd></div>
          )}
        </dl>

        <div className="mt-6 flex flex-wrap gap-8 border-t border-line pt-6">
          <PriceTag kind={PRICE_KIND_LABEL.published} value={publishedPriceLabel(snap)} note="Menu price when you booked" />
          <PriceTag
            kind={PRICE_KIND_LABEL.quote}
            value={a.quote_minor != null ? formatMoney(a.quote_minor, snap.currency) : "Not yet"}
            note={a.quote_minor != null ? "Agreed with your barber" : "Your barber confirms before starting"}
          />
        </div>
      </Card>

      {["pending", "confirmed", "checked_in"].includes(a.status) && (
        <div className="mt-4 flex flex-wrap gap-2">
          <a href={`/api/me/bookings/${a.id}/ics`} className={buttonClass({ variant: "secondary", size: "sm" })}><CalendarPlus aria-hidden="true" className="size-4" />Add to calendar</a>
          <a
            href={`https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(`${snap.service_name} at ${a.shop}`)}&dates=${gcal(a.start_at)}/${gcal(a.end_at)}&location=${encodeURIComponent(a.address)}`}
            target="_blank" rel="noopener noreferrer" className={buttonClass({ variant: "ghost", size: "sm" })}
          >Google Calendar ↗</a>
          <a href={`https://map.kakao.com/link/to/${encodeURIComponent(a.shop)},${a.lat},${a.lng}`} target="_blank" rel="noopener noreferrer" className={buttonClass({ variant: "secondary", size: "sm" })}>
            <MapPin aria-hidden="true" className="size-4" />Directions
          </a>
          <Link href={`/shops/${a.slug}/message`} className={buttonClass({ variant: "secondary", size: "sm" })}><MessageSquare aria-hidden="true" className="size-4" />Message the shop</Link>
          {cancellable && (
            <Link href={`/me/bookings/${a.id}/reschedule`} className={buttonClass({ size: "sm" })}><CalendarClock aria-hidden="true" className="size-4" />Change time</Link>
          )}
        </div>
      )}

      {cancellable && (
        <Card className="mt-6 p-6">
          <h2 className="font-sans text-[17px] font-semibold tracking-normal">Cancel booking</h2>
          <p className="mt-1 text-sm text-ink-muted">
            {terms.lateCancel
              ? `This is within ${a.cancel_notice_hours} hours of your appointment. The shop’s policy may apply to late cancellations — no money is taken online.`
              : `Free cancellation until ${a.cancel_notice_hours} hours before.`}
          </p>
          <ActionForm action={cancelMyBooking} className="mt-4 flex flex-col gap-3">
            <input type="hidden" name="id" value={a.id} />
            <Field label="Reason" htmlFor="reason" optional>
              <Textarea id="reason" name="reason" rows={2} maxLength={300} placeholder="Helps the shop plan…" />
            </Field>
            <div><SubmitButton variant="danger" pendingLabel="Cancelling…">Cancel this booking</SubmitButton></div>
          </ActionForm>
        </Card>
      )}

      {a.status === "completed" && a.reviewed === 0 && (
        <Card className="mt-6 p-6">
          <h2 className="font-sans text-[17px] font-semibold tracking-normal">How was it?</h2>
          <p className="mt-1 text-sm text-ink-muted">Reviews are published with your first name. Your consultation and photos are never included.</p>
          <ActionForm action={leaveReview} className="mt-4 flex flex-col gap-4">
            <input type="hidden" name="id" value={a.id} />
            <fieldset>
              <legend className="mb-2 text-sm font-medium">Rating</legend>
              <div className="flex gap-2">
                {[1, 2, 3, 4, 5].map((n) => (
                  <label key={n} className="flex size-11 cursor-pointer items-center justify-center rounded-xl border border-line-strong bg-paper text-sm font-medium has-[:checked]:border-action has-[:checked]:bg-action has-[:checked]:text-deep">
                    <input type="radio" name="rating" value={n} required className="sr-only" />
                    {n}
                  </label>
                ))}
              </div>
            </fieldset>
            <Field label="Comments" htmlFor="body" optional>
              <Textarea id="body" name="body" maxLength={1000} rows={3} />
            </Field>
            <div><SubmitButton pendingLabel="Publishing…">Publish review</SubmitButton></div>
          </ActionForm>
        </Card>
      )}

      {(a.status === "completed" || a.status === "cancelled" || a.status === "declined" || a.status === "expired") && (
        <div className="mt-6"><ButtonLink href={`/shops/${a.slug}/book`} variant="secondary">Book again at {a.shop}</ButtonLink></div>
      )}
    </div>
  );
}
