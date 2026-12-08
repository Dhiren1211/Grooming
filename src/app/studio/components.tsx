import Link from "next/link";
import { Badge, Input } from "@/components/ui";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { STATUS_LABEL, STATUS_TONE, type AppointmentStatus } from "@/lib/booking";
import { formatMoney, publishedPriceLabel, type PriceModel } from "@/lib/money";
import { formatTime, formatDate } from "@/lib/time";
import { setQuote, updateAppointment, updateTicket } from "@/app/actions/studio";
import { TICKET_LABEL, type Ticket } from "@/lib/queue";
import { all, nowIso } from "@/lib/db";
import type { Workspace } from "@/lib/permissions";

export type StudioAppt = {
  id: string;
  status: AppointmentStatus;
  start_at: string;
  end_at: string;
  staff_id: string;
  staff: string;
  staff_user_id: string | null;
  delegate_decisions: number;
  service: string;
  customer: string | null;
  guest_label: string | null;
  source: string;
  price_snapshot: string;
  quote_minor: number | null;
  consultation_id: string | null;
  customer_note: string;
};

export function loadAppointments(ws: Workspace, where: string, ...params: (string | number)[]): StudioAppt[] {
  return all<StudioAppt>(
    `SELECT a.id, a.status, a.start_at, a.end_at, a.staff_id, st.display_name AS staff, st.user_id AS staff_user_id, st.delegate_decisions,
            sv.name AS service, u.name AS customer, a.guest_label, a.source, a.price_snapshot, a.quote_minor, a.consultation_id, a.customer_note
     FROM appointments a JOIN staff st ON st.id = a.staff_id JOIN services sv ON sv.id = a.service_id LEFT JOIN users u ON u.id = a.customer_user_id
     WHERE a.org_id = ? ${where ? `AND ${where}` : ""} ORDER BY a.start_at`,
    ws.orgId,
    ...params,
  );
}

function canDecide(ws: Workspace, a: StudioAppt) {
  if (ws.staffId === a.staff_id) return true;
  return (ws.role === "owner" || ws.role === "manager") && (a.delegate_decisions === 1 || a.staff_user_id === null);
}

function canOperate(ws: Workspace, a: StudioAppt) {
  return ws.staffId === a.staff_id || ws.role === "owner" || ws.role === "manager" || ws.role === "reception";
}

export function AppointmentRow({ a, ws, showDate }: { a: StudioAppt; ws: Workspace; showDate?: boolean }) {
  const snap = JSON.parse(a.price_snapshot) as { price_model: PriceModel; price_min: number | null; price_max: number | null; currency: string };
  const who = a.customer ? a.customer.split(" ")[0] + (a.customer.split(" ")[1] ? ` ${a.customer.split(" ")[1][0]}.` : "") : a.guest_label ?? "Guest";

  return (
    <li className="flex flex-col gap-3 rounded-2xl border border-line bg-paper p-4">
      <div className="flex flex-wrap items-start gap-3">
        <div className="tabular w-20 shrink-0">
          <p className="font-semibold">{formatTime(a.start_at, ws.timezone)}</p>
          {showDate && <p className="text-xs text-ink-muted">{formatDate(a.start_at, ws.timezone)}</p>}
          <p className="text-xs text-ink-muted">to {formatTime(a.end_at, ws.timezone)}</p>
        </div>
        <div className="min-w-0 flex-1">
          <Link href={`/studio/bookings/${a.id}`} className="font-medium hover:underline hover:decoration-brass/60 hover:underline-offset-4">{a.service} · {who}</Link>
          <p className="text-sm text-ink-muted">
            with {a.staff} · {a.source === "platform" ? "Booked online" : a.source === "manual" ? "Recorded by staff" : "Walk-in"} · {publishedPriceLabel(snap)}
            {a.quote_minor != null && <> · <span className="font-medium text-charcoal">Quote {formatMoney(a.quote_minor, snap.currency)}</span></>}
          </p>
          {a.customer_note && <p className="mt-1 text-sm">“{a.customer_note}”</p>}
          {a.consultation_id && (
            <Link href={`/studio/consultations/${a.consultation_id}`} className="mt-1 inline-block text-sm font-medium text-ink underline decoration-brass/50 decoration-1 underline-offset-4 transition-colors hover:decoration-ink">
              View shared consultation
            </Link>
          )}
        </div>
        <Badge tone={STATUS_TONE[a.status]}>{STATUS_LABEL[a.status]}</Badge>
      </div>

      <AppointmentActions a={a} ws={ws} />
    </li>
  );
}

/** Status actions for one booking: accept, check in, start, complete, no-show, decline or cancel, quote. */
export function AppointmentActions({ a, ws }: { a: StudioAppt; ws: Workspace }) {
  const snap = JSON.parse(a.price_snapshot) as { price_model: PriceModel; price_min: number | null; price_max: number | null; currency: string };
  const decide = canDecide(ws, a);
  const operate = canOperate(ws, a);
  const isPast = a.start_at <= nowIso();
  return (
    <>
      {a.status === "pending" && !decide && (
        <p className="text-xs text-ink-muted">Waiting for {a.staff} to accept or decline. Only the performing barber decides unless they delegate.</p>
      )}

      {(decide || operate) && ["pending", "confirmed", "checked_in", "in_service"].includes(a.status) && (
        <div className="flex flex-wrap items-start gap-2">
          <ActionForm action={updateAppointment} className="flex flex-wrap items-center gap-2">
            <input type="hidden" name="id" value={a.id} />
            {a.status === "pending" && decide && <SubmitButton size="sm" name="op" value="accept" pendingLabel="Accepting…">Accept</SubmitButton>}
            {a.status === "confirmed" && operate && <SubmitButton size="sm" name="op" value="checkin" pendingLabel="Checking in…">Check in</SubmitButton>}
            {a.status === "checked_in" && operate && <SubmitButton size="sm" name="op" value="start" pendingLabel="Starting…">Start service</SubmitButton>}
            {a.status === "in_service" && operate && <SubmitButton size="sm" name="op" value="complete" pendingLabel="Completing…">Complete</SubmitButton>}
            {(a.status === "confirmed" || a.status === "checked_in") && operate && isPast && (
              <SubmitButton size="sm" variant="secondary" name="op" value="noshow" pendingLabel="Saving…">No-show</SubmitButton>
            )}
          </ActionForm>

          {(a.status === "pending" || a.status === "confirmed" || a.status === "checked_in") && (decide || operate) && (
            <details className="group">
              <summary className="inline-flex min-h-9 cursor-pointer items-center rounded-full px-3 text-sm text-ink-muted hover:bg-sand/60 hover:text-ink">
                {a.status === "pending" && decide ? "Decline…" : "Cancel…"}
              </summary>
              <ActionForm action={updateAppointment} className="mt-2 flex flex-wrap items-center gap-2">
                <input type="hidden" name="id" value={a.id} />
                <label htmlFor={`r-${a.id}`} className="sr-only">Reason shown to the customer</label>
                <Input id={`r-${a.id}`} name="reason" required maxLength={300} placeholder="Reason the customer will see…" className="min-h-9 w-64 py-1.5 text-sm" />
                <SubmitButton size="sm" variant="danger" name="op" value={a.status === "pending" && decide ? "decline" : "cancel"} pendingLabel="Saving…">
                  {a.status === "pending" && decide ? "Decline request" : "Cancel booking"}
                </SubmitButton>
              </ActionForm>
            </details>
          )}

          {(ws.staffId === a.staff_id || ws.role === "owner" || ws.role === "manager") &&
            ["pending", "confirmed", "checked_in"].includes(a.status) &&
            snap.price_model !== "fixed" && (
              <details>
                <summary className="inline-flex min-h-9 cursor-pointer items-center rounded-full px-3 text-sm text-ink-muted hover:bg-sand/60 hover:text-ink">
                  {a.quote_minor != null ? "Change quote…" : "Set quote…"}
                </summary>
                <ActionForm action={setQuote} className="mt-2 flex items-center gap-2">
                  <input type="hidden" name="id" value={a.id} />
                  <label htmlFor={`q-${a.id}`} className="sr-only">Quote amount ({snap.currency})</label>
                  <Input id={`q-${a.id}`} name="amount" inputMode="decimal" required placeholder={`Amount in ${snap.currency}…`} className="min-h-9 w-40 py-1.5 text-sm" autoComplete="off" />
                  <SubmitButton size="sm" variant="secondary" pendingLabel="Saving…">Save quote</SubmitButton>
                </ActionForm>
              </details>
            )}
        </div>
      )}
    </>
  );
}

export function TicketRow({ t, wait, ws }: { t: Ticket; wait: { ahead: number; lowMin: number; highMin: number }; ws: Workspace }) {
  const ops: { op: string; label: string; variant?: "secondary" }[] =
    t.status === "waiting"
      ? [{ op: "call", label: "Call" }]
      : t.status === "called"
        ? [{ op: "start", label: "Start" }, { op: "requeue", label: "Back to waiting", variant: "secondary" }, { op: "noshow", label: "Didn’t show", variant: "secondary" }]
        : t.status === "in_service"
          ? [{ op: "complete", label: "Complete" }]
          : t.status === "paused"
            ? [{ op: "resume", label: "Resume" }, { op: "complete", label: "Complete", variant: "secondary" }]
            : [];
  return (
    <li className="flex flex-col gap-3 rounded-2xl border border-line bg-paper p-4">
      <div className="flex flex-wrap items-start gap-3">
        <span className="tabular rounded-xl bg-ink px-2.5 py-1.5 font-semibold text-ivory">{t.code}</span>
        <div className="min-w-0 flex-1">
          <p className="font-medium">{t.guest_label} · {t.service_name}</p>
          <p className="text-sm text-ink-muted">
            {t.staff_name ? `with ${t.staff_name}` : "Any barber"} · about {t.est_duration_min} min
            {t.quote_minor != null && ` · quote ${formatMoney(t.quote_minor, ws.currency)}`}
          </p>
          {t.status === "waiting" && (
            <p className="text-sm text-charcoal">
              Estimated wait {wait.lowMin}–{wait.highMin} min · {wait.ahead} ahead
            </p>
          )}
          {t.impact_ack && <p className="mt-1 text-xs text-warn">Override acknowledged: {t.impact_ack}</p>}
          {t.consultation_id && (
            <Link href={`/studio/consultations/${t.consultation_id}`} className="mt-1 inline-block text-sm font-medium text-ink underline decoration-brass/50 decoration-1 underline-offset-4 transition-colors hover:decoration-ink">View consultation</Link>
          )}
        </div>
        <Badge tone={t.status === "in_service" ? "copper" : t.status === "called" ? "green" : t.status === "paused" ? "warn" : "neutral"}>{TICKET_LABEL[t.status]}</Badge>
      </div>
      <div className="flex flex-wrap items-start gap-2">
        {ops.length > 0 && (
          <ActionForm action={updateTicket} className="flex flex-wrap gap-2">
            <input type="hidden" name="id" value={t.id} />
            {ops.map((o) => (
              <SubmitButton key={o.op} size="sm" variant={o.variant ?? "primary"} name="op" value={o.op} pendingLabel="Saving…">{o.label}</SubmitButton>
            ))}
          </ActionForm>
        )}
        {(t.status === "in_service" || t.status === "waiting") && (
          <details>
            <summary className="inline-flex min-h-9 cursor-pointer items-center rounded-full px-3 text-sm text-ink-muted hover:bg-sand/60 hover:text-ink">
              {t.status === "in_service" ? "Pause…" : "Cancel…"}
            </summary>
            <ActionForm action={updateTicket} className="mt-2 flex flex-wrap items-center gap-2">
              <input type="hidden" name="id" value={t.id} />
              <label htmlFor={`tr-${t.id}`} className="sr-only">Reason</label>
              <Input id={`tr-${t.id}`} name="reason" required maxLength={200} placeholder="Reason…" className="min-h-9 w-56 py-1.5 text-sm" />
              <SubmitButton size="sm" variant="danger" name="op" value={t.status === "in_service" ? "pause" : "cancel"} pendingLabel="Saving…">
                {t.status === "in_service" ? "Pause" : "Cancel ticket"}
              </SubmitButton>
            </ActionForm>
          </details>
        )}
      </div>
    </li>
  );
}
