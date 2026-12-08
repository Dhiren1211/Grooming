import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { ArrowLeft, CalendarClock, MessageSquare, Phone, StickyNote, UserRound, Wallet } from "lucide-react";
import { Badge, Card, Field, Input, Monogram, Notice, Select, Textarea, buttonClass, cx } from "@/components/ui";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { requireWorkspace, can } from "@/lib/permissions";
import { all, get } from "@/lib/db";
import { daySlots, eligibleStaff, STATUS_LABEL, STATUS_TONE } from "@/lib/booking";
import { formatMoney, publishedPriceLabel, type PriceModel } from "@/lib/money";
import { addDays, formatDateTime, formatTime, formatYmd, isValidYmd, todayInZone } from "@/lib/time";
import { MARKET, PAYMENT_METHOD_LABEL } from "@/lib/market";
import { addBookingNote, rescheduleStaffBooking } from "@/app/actions/studio";
import { recordPayment } from "@/app/actions/platform";
import { AppointmentActions, loadAppointments } from "../../components";

export const metadata: Metadata = { title: "Studio · Booking" };

const EVENT_LABEL: Record<string, string> = {
  "appointment.requested": "Requested online",
  "appointment.desk_created": "Booked by the shop",
  "appointment.confirmed": "Accepted",
  "appointment.declined": "Declined",
  "appointment.cancelled": "Cancelled",
  "appointment.checked_in": "Checked in",
  "appointment.in_service": "Service started",
  "appointment.completed": "Completed",
  "appointment.no_show": "Marked no-show",
  "appointment.expired": "Expired without an answer",
  "appointment.rescheduled": "Moved",
  "appointment.quote_set": "Quote set",
};

type SP = { rdate?: string; rstaff?: string; created?: string };

export default async function StudioBookingDetail({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<SP> }) {
  const { id } = await params;
  const sp = await searchParams;
  const ws = await requireWorkspace("dashboard.view");
  const a = loadAppointments(ws, "a.id = ?", id)[0];
  if (!a) notFound();
  if (ws.role === "barber" && ws.staffId !== a.staff_id) notFound();

  const extra = get<{
    customer_user_id: string | null; email: string | null; guest_phone: string | null; payment_state: string; service_id: string;
    created_at: string; reschedule_count: number; status_reason: string | null;
  }>(
    `SELECT a.customer_user_id, u.email, a.guest_phone, a.payment_state, a.service_id, a.created_at, a.reschedule_count, a.status_reason
     FROM appointments a LEFT JOIN users u ON u.id = a.customer_user_id WHERE a.id = ?`,
    id,
  )!;
  const snap = JSON.parse(a.price_snapshot) as { price_model: PriceModel; price_min: number | null; price_max: number | null; currency: string; duration_min: number };
  const name = a.customer ?? a.guest_label ?? "Guest";

  const history = extra.customer_user_id
    ? get<{ visits: number; noshows: number; last: string | null; spent: number }>(
        `SELECT SUM(status = 'completed') AS visits, SUM(status = 'no_show') AS noshows,
                MAX(CASE WHEN status = 'completed' THEN start_at END) AS last,
                (SELECT COALESCE(SUM(amount_minor), 0) FROM payments p JOIN appointments x ON x.id = p.appointment_id
                  WHERE x.org_id = ? AND x.customer_user_id = ? AND p.state = 'paid') AS spent
         FROM appointments WHERE org_id = ? AND customer_user_id = ?`,
        ws.orgId, extra.customer_user_id, ws.orgId, extra.customer_user_id,
      )
    : null;
  const profile = extra.customer_user_id
    ? get<{ preferences: string; notes: string }>(`SELECT preferences, notes FROM customer_profiles WHERE org_id = ? AND customer_key = ?`, ws.orgId, extra.customer_user_id)
    : null;
  const conversation = extra.customer_user_id
    ? get<{ id: string }>(`SELECT id FROM conversations WHERE org_id = ? AND customer_user_id = ?`, ws.orgId, extra.customer_user_id)
    : null;
  const notes = all<{ id: string; body: string; created_at: string; author: string }>(
    `SELECT n.id, n.body, n.created_at, u.name AS author FROM appointment_notes n JOIN users u ON u.id = n.author_user_id WHERE n.appointment_id = ? ORDER BY n.created_at DESC`,
    id,
  );
  const events = all<{ action: string; created_at: string; reason: string | null; data: string | null; actor: string | null }>(
    `SELECT e.action, e.created_at, e.reason, e.data, u.name AS actor FROM audit_events e LEFT JOIN users u ON u.id = e.actor_user_id
     WHERE e.resource_type = 'appointment' AND e.resource_id = ? ORDER BY e.created_at`,
    id,
  );
  const paid = all<{ amount_minor: number; method: string; state: string }>(`SELECT amount_minor, method, state FROM payments WHERE appointment_id = ? ORDER BY created_at`, id);

  // Reschedule picker: a day and a barber, then the open times that day (this booking's own slot counts as free).
  const movable = ["pending", "confirmed"].includes(a.status) && (ws.role !== "barber" || ws.staffId === a.staff_id);
  const today = todayInZone(ws.timezone);
  const startDay = todayInZone(ws.timezone, new Date(a.start_at));
  const rdate = sp.rdate && isValidYmd(sp.rdate) && sp.rdate >= today ? sp.rdate : startDay >= today ? startDay : today;
  const team = movable ? eligibleStaff(extra.service_id, ws.locationId) : [];
  const rstaff = sp.rstaff === "any" ? "" : team.some((t) => t.id === sp.rstaff) ? sp.rstaff! : a.staff_id;
  const slots = movable ? daySlots(ws.locationId, extra.service_id, rdate, rstaff || null, { excludeApptId: a.id, leadMin: 0 }) : [];
  const amountDefault = a.quote_minor ?? snap.price_min ?? 0;

  return (
    <>
      <Link href="/studio/bookings" className="mb-4 inline-flex items-center gap-1.5 text-sm text-ink-muted hover:text-ink">
        <ArrowLeft aria-hidden="true" className="size-4" />All bookings
      </Link>
      {sp.created && <div className="mb-5"><Notice tone="green" title="Booking created">It’s confirmed and on the calendar.</Notice></div>}

      <header className="mb-6 flex flex-wrap items-start gap-4">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-display text-[40px] leading-tight">{a.service}</h1>
            <Badge tone={STATUS_TONE[a.status]}>{STATUS_LABEL[a.status]}</Badge>
            {extra.reschedule_count > 0 && <Badge tone="outline">Moved {extra.reschedule_count}×</Badge>}
          </div>
          <p className="mt-1 text-ink-muted">
            {formatDateTime(a.start_at, ws.timezone)} – {formatTime(a.end_at, ws.timezone)} · with {a.staff} ·{" "}
            {a.source === "platform" ? "Booked online" : a.source === "manual" ? "Booked by the shop" : "Walk-in"}
          </p>
        </div>
        <Link href={`/studio/calendar?date=${startDay}`} className={buttonClass({ variant: "secondary", size: "sm" })}>
          <CalendarClock aria-hidden="true" className="size-4" />See on calendar
        </Link>
      </header>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="flex min-w-0 flex-col gap-6">
          <Card className="p-6">
            <dl className="grid gap-5 sm:grid-cols-3">
              <div><dt className="text-xs text-ink-muted">Menu price</dt><dd className="mt-0.5 font-medium tabular">{publishedPriceLabel(snap)}</dd></div>
              <div><dt className="text-xs text-ink-muted">Quote</dt><dd className="mt-0.5 font-medium tabular">{a.quote_minor != null ? formatMoney(a.quote_minor, snap.currency) : "—"}</dd></div>
              <div><dt className="text-xs text-ink-muted">Payment</dt><dd className="mt-0.5 font-medium">{extra.payment_state === "paid" ? "Paid" : "Pay at the shop"}</dd></div>
              <div><dt className="text-xs text-ink-muted">Duration</dt><dd className="mt-0.5 font-medium">{snap.duration_min} min</dd></div>
              <div><dt className="text-xs text-ink-muted">Requested</dt><dd className="mt-0.5 font-medium">{formatDateTime(extra.created_at, ws.timezone)}</dd></div>
              <div><dt className="text-xs text-ink-muted">Reference</dt><dd className="mt-0.5 font-mono text-[13px]">{a.id.slice(4, 12).toUpperCase()}</dd></div>
            </dl>
            {a.customer_note && <p className="mt-5 rounded-xl bg-sand/60 px-4 py-3 text-[15px]">“{a.customer_note}”</p>}
            {extra.status_reason && ["declined", "cancelled", "expired"].includes(a.status) && (
              <div className="mt-5"><Notice tone="warn" title="Reason">{extra.status_reason}</Notice></div>
            )}
            {a.consultation_id && (
              <Link href={`/studio/consultations/${a.consultation_id}`} className="mt-4 inline-block text-sm font-medium underline decoration-brass/50 underline-offset-4 hover:decoration-ink">
                View the shared consultation
              </Link>
            )}
            <div className="mt-5 flex flex-col gap-3 border-t border-line pt-5">
              <AppointmentActions a={a} ws={ws} />
              {!["pending", "confirmed", "checked_in", "in_service"].includes(a.status) && <p className="text-sm text-ink-muted">This booking is closed. Nothing more to do here.</p>}
            </div>
          </Card>

          {movable && (
            <Card className="p-6">
              <h2 className="flex items-center gap-2 font-display text-[26px]"><CalendarClock aria-hidden="true" className="size-5 text-brass" />Move this booking</h2>
              <p className="mt-1 text-sm text-ink-muted">Pick a day and a barber, then one of the open times. The customer is told straight away.</p>
              <form className="mt-4 flex flex-wrap items-end gap-3">
                <Field label="Day" htmlFor="rdate"><Input id="rdate" name="rdate" type="date" min={today} defaultValue={rdate} className="min-h-10" /></Field>
                <Field label="Barber" htmlFor="rstaff">
                  <Select id="rstaff" name="rstaff" defaultValue={rstaff || "any"} className="min-h-10">
                    <option value="any">Anyone free</option>
                    {team.map((t) => <option key={t.id} value={t.id}>{t.display_name}</option>)}
                  </Select>
                </Field>
                <button className={buttonClass({ variant: "secondary", size: "sm" })}>Show times</button>
              </form>
              <div className="mt-3 flex gap-1.5 overflow-x-auto pb-1">
                {Array.from({ length: 7 }, (_, i) => addDays(today, i)).map((d) => (
                  <Link key={d} href={`?rdate=${d}&rstaff=${rstaff || "any"}`} className={cx("shrink-0 rounded-full border px-3 py-1.5 text-[13px]", d === rdate ? "border-ink bg-ink text-ivory" : "border-line-strong hover:border-ink")}>
                    {d === today ? "Today" : formatYmd(d)}
                  </Link>
                ))}
              </div>
              {slots.length === 0 ? (
                <p className="mt-4 rounded-xl border border-dashed border-line-strong p-4 text-sm text-ink-muted">No open times on {formatYmd(rdate)} for {rstaff ? team.find((t) => t.id === rstaff)?.display_name : "anyone"}. Try another day or barber.</p>
              ) : (
                <ActionForm action={rescheduleStaffBooking} className="mt-4 flex flex-col gap-4">
                  <input type="hidden" name="id" value={a.id} />
                  <input type="hidden" name="staffId" value={rstaff} />
                  <fieldset>
                    <legend className="sr-only">New time</legend>
                    <div className="grid grid-cols-4 gap-2 sm:grid-cols-6 lg:grid-cols-8">
                      {slots.map((s) => (
                        <label key={s.startIso} className={cx(
                          "tabular flex min-h-10 cursor-pointer items-center justify-center rounded-xl border text-sm transition-colors has-[:checked]:border-ink has-[:checked]:bg-ink has-[:checked]:text-ivory",
                          s.startIso === a.start_at ? "border-brass/60 bg-brass-soft" : "border-line-strong bg-paper hover:border-ink",
                        )}>
                          <input type="radio" name="startIso" value={s.startIso} required className="sr-only" />{s.label}
                        </label>
                      ))}
                    </div>
                  </fieldset>
                  <div><SubmitButton size="sm" pendingLabel="Moving…">Move booking</SubmitButton></div>
                </ActionForm>
              )}
            </Card>
          )}

          <Card className="p-6">
            <h2 className="flex items-center gap-2 font-display text-[26px]"><StickyNote aria-hidden="true" className="size-5 text-brass" />Team notes</h2>
            <p className="mt-1 text-sm text-ink-muted">Only your team sees these. The customer never does.</p>
            <ActionForm action={addBookingNote} resetOnOk className="mt-4 flex flex-col gap-3">
              <input type="hidden" name="id" value={a.id} />
              <label htmlFor="note-body" className="sr-only">New note</label>
              <Textarea id="note-body" name="body" rows={2} maxLength={1000} placeholder="e.g. Prefers scissors on top, sensitive scalp…" />
              <div><SubmitButton size="sm" variant="secondary" pendingLabel="Saving…">Add note</SubmitButton></div>
            </ActionForm>
            {notes.length > 0 && (
              <ul className="mt-5 flex flex-col divide-y divide-line">
                {notes.map((n) => (
                  <li key={n.id} className="py-3">
                    <p className="text-[15px] leading-relaxed">{n.body}</p>
                    <p className="mt-1 text-[12px] text-ink-muted">{n.author} · {formatDateTime(n.created_at, ws.timezone)}</p>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card className="p-6">
            <h2 className="font-display text-[26px]">History</h2>
            <ol className="mt-4 flex flex-col gap-0">
              {events.map((e, i) => {
                const d = e.data ? (JSON.parse(e.data) as { from?: string; to?: string }) : {};
                return (
                  <li key={i} className="relative grid grid-cols-[1.25rem_minmax(0,1fr)] gap-3 pb-5 last:pb-0">
                    <span aria-hidden="true" className="relative flex justify-center">
                      <span className="mt-1.5 size-2.5 rounded-full bg-brass" />
                      {i < events.length - 1 && <span className="absolute top-4 h-[calc(100%-0.5rem)] w-px bg-line-strong" />}
                    </span>
                    <div>
                      <p className="text-[15px] font-medium">
                        {EVENT_LABEL[e.action] ?? e.action.replace("appointment.", "").replace("_", " ")}
                        {e.action === "appointment.rescheduled" && d.to && <span className="font-normal text-ink-muted"> to {formatDateTime(d.to, ws.timezone)}</span>}
                      </p>
                      <p className="text-[12px] text-ink-muted">{e.actor ?? "System"} · {formatDateTime(e.created_at, ws.timezone)}{e.reason ? ` · “${e.reason}”` : ""}</p>
                    </div>
                  </li>
                );
              })}
              {events.length === 0 && <li className="text-sm text-ink-muted">No changes recorded yet.</li>}
            </ol>
          </Card>
        </div>

        <aside className="flex flex-col gap-6 xl:sticky xl:top-24 xl:self-start">
          <Card className="p-6">
            <div className="flex items-center gap-3">
              <Monogram name={name} />
              <div className="min-w-0">
                <p className="truncate font-semibold">{name}</p>
                <p className="text-[13px] text-ink-muted">{extra.customer_user_id ? "Has an account" : "Guest booking"}</p>
              </div>
            </div>
            <dl className="mt-4 flex flex-col gap-2 text-sm">
              {extra.guest_phone && <div className="flex items-center gap-2"><Phone aria-hidden="true" className="size-4 text-ink-muted" /><dd>{extra.guest_phone}</dd></div>}
              {history && (
                <div className="mt-1 grid grid-cols-3 gap-2 rounded-xl bg-sand/60 p-3 text-center">
                  <div><dt className="text-[11px] text-ink-muted">Visits</dt><dd className="font-display text-2xl tabular">{history.visits ?? 0}</dd></div>
                  <div><dt className="text-[11px] text-ink-muted">No-shows</dt><dd className={cx("font-display text-2xl tabular", (history.noshows ?? 0) > 0 && "text-danger")}>{history.noshows ?? 0}</dd></div>
                  <div><dt className="text-[11px] text-ink-muted">Spent</dt><dd className="pt-1.5 text-[13px] font-medium tabular">{formatMoney(history.spent ?? 0, ws.currency)}</dd></div>
                </div>
              )}
              {history?.last && <p className="text-[13px] text-ink-muted">Last visit {formatDateTime(history.last, ws.timezone)}</p>}
            </dl>
            {profile && (profile.preferences || profile.notes) && (
              <div className="mt-4 border-t border-line pt-4 text-sm">
                {profile.preferences && <p><span className="text-ink-muted">Prefers:</span> {profile.preferences}</p>}
                {profile.notes && <p className="mt-1"><span className="text-ink-muted">Notes:</span> {profile.notes}</p>}
              </div>
            )}
            <div className="mt-4 flex flex-wrap gap-2">
              {extra.customer_user_id && can(ws.role, "customers.view") && (
                <Link href={`/studio/customers?c=${extra.customer_user_id}`} className={buttonClass({ variant: "secondary", size: "sm" })}><UserRound aria-hidden="true" className="size-4" />Profile</Link>
              )}
              {conversation && can(ws.role, "inbox.manage") && (
                <Link href={`/studio/inbox?c=${conversation.id}`} className={buttonClass({ variant: "secondary", size: "sm" })}><MessageSquare aria-hidden="true" className="size-4" />Messages</Link>
              )}
            </div>
          </Card>

          {can(ws.role, "payments.manage") && (
            <Card className="p-6">
              <h2 className="flex items-center gap-2 font-display text-[24px]"><Wallet aria-hidden="true" className="size-5 text-brass" />Payment</h2>
              {paid.length > 0 && (
                <ul className="mt-3 flex flex-col gap-1.5 text-sm">
                  {paid.map((p, i) => (
                    <li key={i} className="flex justify-between"><span>{PAYMENT_METHOD_LABEL[p.method] ?? p.method} · {p.state}</span><span className="tabular font-medium">{formatMoney(p.amount_minor, ws.currency)}</span></li>
                  ))}
                </ul>
              )}
              {extra.payment_state !== "paid" && !["cancelled", "declined", "expired"].includes(a.status) ? (
                <ActionForm action={recordPayment} className="mt-4 flex flex-col gap-3">
                  <input type="hidden" name="appointment" value={a.id} />
                  <input type="hidden" name="label" value={`${a.service} · ${name}`} />
                  <input type="hidden" name="key" value={`appt-${a.id}`} />
                  <Field label={`Amount (${ws.currency})`} htmlFor="pay-amount"><Input id="pay-amount" name="amount" inputMode="numeric" defaultValue={amountDefault ? String(amountDefault) : ""} required autoComplete="off" /></Field>
                  <Field label="Method" htmlFor="pay-method">
                    <Select id="pay-method" name="method" defaultValue="card">
                      {MARKET.paymentMethods.map((m) => <option key={m} value={m}>{PAYMENT_METHOD_LABEL[m] ?? m}</option>)}
                    </Select>
                  </Field>
                  <SubmitButton size="sm" pendingLabel="Recording…">Record payment</SubmitButton>
                </ActionForm>
              ) : (
                paid.length === 0 && <p className="mt-2 text-sm text-ink-muted">{extra.payment_state === "paid" ? "Marked paid." : "No payment for a closed booking."}</p>
              )}
            </Card>
          )}
        </aside>
      </div>
    </>
  );
}
