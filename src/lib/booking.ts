import "server-only";
import { all, get, id, nowIso, run, tx } from "./db";
import { audit, notify } from "./audit";
import { addDays, todayInZone, weekdayOf, zonedToUtc, minutesInZone, formatDateTime } from "./time";
import type { Role } from "./auth";

/** Statuses that occupy a staff member's time. */
export const BLOCKING = ["pending", "confirmed", "reschedule_requested", "checked_in", "in_service"] as const;
const BLOCKING_SQL = BLOCKING.map((s) => `'${s}'`).join(",");

const SLOT_STEP_MIN = 15;
const MIN_LEAD_MIN = 30;
/** Unanswered requests expire so held slots return to the pool (V3 §13.3). */
export const PENDING_TTL_HOURS = 24;

export type AppointmentStatus =
  | "pending"
  | "confirmed"
  | "reschedule_requested"
  | "declined"
  | "cancelled"
  | "checked_in"
  | "in_service"
  | "completed"
  | "no_show"
  | "expired";

export const STATUS_LABEL: Record<AppointmentStatus, string> = {
  pending: "Awaiting barber",
  confirmed: "Confirmed",
  reschedule_requested: "Reschedule requested",
  declined: "Declined",
  cancelled: "Cancelled",
  checked_in: "Checked in",
  in_service: "In service",
  completed: "Completed",
  no_show: "No-show",
  expired: "Expired",
};

export const STATUS_TONE: Record<AppointmentStatus, "green" | "warn" | "danger" | "neutral" | "copper" | "outline"> = {
  pending: "warn",
  confirmed: "green",
  reschedule_requested: "warn",
  declined: "danger",
  cancelled: "outline",
  checked_in: "copper",
  in_service: "copper",
  completed: "neutral",
  no_show: "danger",
  expired: "outline",
};

type LocationRow = {
  id: string;
  org_id: string;
  timezone: string;
  currency: string;
  buffer_min: number;
  cancel_notice_hours: number;
};

type ServiceRow = {
  id: string;
  org_id: string;
  name: string;
  duration_min: number;
  price_model: string;
  price_min: number | null;
  price_max: number | null;
  currency: string;
  version: number;
  active: number;
};

export type Slot = { startIso: string; label: string; staffIds: string[] };

function location(locationId: string) {
  return get<LocationRow>(
    `SELECT id, org_id, timezone, currency, buffer_min, cancel_notice_hours FROM locations WHERE id = ? AND active = 1`,
    locationId,
  );
}

function hoursFor(locationId: string, dateYmd: string) {
  return get<{ open_min: number; close_min: number }>(
    `SELECT open_min, close_min FROM location_hours WHERE location_id = ? AND weekday = ?`,
    locationId,
    weekdayOf(dateYmd),
  );
}

/**
 * The minutes a barber works on a date. A barber with no weekly rows works the shop's hours;
 * a barber with rows but none for this weekday is off. Always clipped to the shop's hours.
 */
export function staffWindow(staffId: string, dateYmd: string, shop: { open_min: number; close_min: number }) {
  const rows = all<{ weekday: number; start_min: number; end_min: number }>(
    `SELECT weekday, start_min, end_min FROM staff_hours WHERE staff_id = ?`,
    staffId,
  );
  if (rows.length === 0) return { start: shop.open_min, end: shop.close_min };
  const r = rows.find((x) => x.weekday === weekdayOf(dateYmd));
  if (!r) return null;
  const start = Math.max(r.start_min, shop.open_min);
  const end = Math.min(r.end_min, shop.close_min);
  return end > start ? { start, end } : null;
}

export function eligibleStaff(serviceId: string, locationId: string) {
  return all<{ id: string; display_name: string; title: string; languages: string }>(
    `SELECT s.id, s.display_name, s.title, s.languages FROM staff s
     JOIN staff_services ss ON ss.staff_id = s.id
     WHERE ss.service_id = ? AND s.location_id = ? AND s.active = 1 ORDER BY s.display_name`,
    serviceId,
    locationId,
  );
}

/** Busy intervals (ms epoch) for a staff member overlapping a window. Includes buffers. */
function busyIntervals(staffId: string, fromIso: string, toIso: string, bufferMin: number, excludeApptId = "") {
  const appts = all<{ start_at: string; end_at: string }>(
    `SELECT start_at, end_at FROM appointments
     WHERE staff_id = ? AND status IN (${BLOCKING_SQL}) AND start_at < ? AND end_at > ? AND id != ?`,
    staffId,
    toIso,
    fromIso,
    excludeApptId,
  );
  const blocks = all<{ start_at: string; end_at: string }>(
    `SELECT start_at, end_at FROM external_blocks WHERE staff_id = ? AND start_at < ? AND end_at > ?`,
    staffId,
    toIso,
    fromIso,
  );
  const buf = bufferMin * 60000;
  return [
    ...appts.map((a) => [Date.parse(a.start_at), Date.parse(a.end_at) + buf] as const),
    ...blocks.map((b) => [Date.parse(b.start_at), Date.parse(b.end_at)] as const),
  ];
}

function overlaps(intervals: ReadonlyArray<readonly [number, number]>, start: number, end: number) {
  return intervals.some(([s, e]) => start < e && end > s);
}

/** Bookable start times for a service on a date, in the location's timezone. */
export function daySlots(locationId: string, serviceId: string, dateYmd: string, staffId?: string | null, opts: { excludeApptId?: string; leadMin?: number } = {}): Slot[] {
  const loc = location(locationId);
  const svc = get<ServiceRow>(`SELECT * FROM services WHERE id = ? AND active = 1`, serviceId);
  if (!loc || !svc || svc.org_id !== loc.org_id) return [];
  const hours = hoursFor(locationId, dateYmd);
  if (!hours) return [];

  const staffList = eligibleStaff(serviceId, locationId)
    .filter((s) => !staffId || s.id === staffId)
    .map((s) => ({ ...s, win: staffWindow(s.id, dateYmd, hours) }))
    .filter((s) => s.win);
  if (staffList.length === 0) return [];
  const dayStart = zonedToUtc(dateYmd, 0, loc.timezone).toISOString();
  const dayEnd = zonedToUtc(addDays(dateYmd, 1), 0, loc.timezone).toISOString();
  const busy = new Map(staffList.map((s) => [s.id, busyIntervals(s.id, dayStart, dayEnd, loc.buffer_min, opts.excludeApptId)]));
  const earliest = Date.now() + (opts.leadMin ?? MIN_LEAD_MIN) * 60000;
  const slots: Slot[] = [];

  for (let m = hours.open_min; m + svc.duration_min <= hours.close_min; m += SLOT_STEP_MIN) {
    const start = zonedToUtc(dateYmd, m, loc.timezone).getTime();
    if (start < earliest) continue;
    const end = start + (svc.duration_min + loc.buffer_min) * 60000;
    const free = staffList
      .filter((s) => m >= s.win!.start && m + svc.duration_min <= s.win!.end && !overlaps(busy.get(s.id)!, start, end))
      .map((s) => s.id);
    if (free.length) {
      slots.push({
        startIso: new Date(start).toISOString(),
        label: `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`,
        staffIds: free,
      });
    }
  }
  return slots;
}

/** Open-slot counts for a run of days, for the date strip. */
export function availabilityByDay(locationId: string, serviceId: string, fromYmd: string, days: number, staffId?: string | null, excludeApptId?: string) {
  return Array.from({ length: days }, (_, i) => {
    const date = addDays(fromYmd, i);
    const slots = daySlots(locationId, serviceId, date, staffId, { excludeApptId });
    return { date, count: slots.length, first: slots[0]?.label ?? null, closed: !hoursFor(locationId, date) };
  });
}

/** The earliest open slot in the next `days` days, per barber when staffId is given. */
export function nextOpening(locationId: string, serviceId: string, fromYmd: string, staffId?: string | null, days = 14) {
  for (let i = 0; i < days; i++) {
    const date = addDays(fromYmd, i);
    const first = daySlots(locationId, serviceId, date, staffId)[0];
    if (first) return { date, ...first };
  }
  return null;
}

export class BookingError extends Error {}

export type Actor = { userId: string; role: Role | "customer"; staffId: string | null };

/**
 * Creates a booking request. Revalidates availability inside a write
 * transaction (no double-booking) and honours an idempotency key so a retried
 * submit never creates a duplicate (V4 §14).
 */
export function createBooking(input: {
  customerUserId: string;
  locationId: string;
  serviceId: string;
  staffId: string | null;
  startIso: string;
  idempotencyKey: string;
  note: string;
  consultationId: string | null;
}): { appointmentId: string; duplicate: boolean } {
  return tx(() => {
    const existing = get<{ id: string; customer_user_id: string }>(
      `SELECT id, customer_user_id FROM appointments WHERE idempotency_key = ?`,
      input.idempotencyKey,
    );
    if (existing) {
      if (existing.customer_user_id !== input.customerUserId) throw new BookingError("Invalid request.");
      return { appointmentId: existing.id, duplicate: true };
    }

    const loc = location(input.locationId);
    const svc = get<ServiceRow>(`SELECT * FROM services WHERE id = ? AND active = 1`, input.serviceId);
    if (!loc || !svc || svc.org_id !== loc.org_id) throw new BookingError("This service is no longer available.");

    const start = Date.parse(input.startIso);
    if (Number.isNaN(start)) throw new BookingError("Pick a valid time.");
    if (start < Date.now() + MIN_LEAD_MIN * 60000) throw new BookingError("That time has passed. Pick a later slot.");

    const dateYmd = todayInZone(loc.timezone, new Date(start));
    const hours = hoursFor(loc.id, dateYmd);
    const startMin = minutesInZone(new Date(start), loc.timezone);
    if (!hours || startMin < hours.open_min || startMin + svc.duration_min > hours.close_min) {
      throw new BookingError("That time is outside opening hours.");
    }

    const candidates = eligibleStaff(svc.id, loc.id).filter((s) => !input.staffId || s.id === input.staffId);
    if (candidates.length === 0) throw new BookingError("No barber here offers this service.");
    const end = start + svc.duration_min * 60000;
    const chosen = freeStaffAt(loc, candidates, dateYmd, hours, startMin, svc.duration_min, start)[0];
    if (!chosen) throw new BookingError("Someone just took that slot. Pick another of the times still open.");

    if (input.consultationId) {
      const c = get<{ customer_user_id: string }>(
        `SELECT customer_user_id FROM consultations WHERE id = ? AND deleted_at IS NULL`,
        input.consultationId,
      );
      if (!c || c.customer_user_id !== input.customerUserId) throw new BookingError("Consultation not found.");
      // Attaching a consultation to a booking is an explicit share with this shop.
      run(
        `UPDATE consultations SET shared_org_id = ?, shared_at = ? WHERE id = ?`,
        loc.org_id,
        nowIso(),
        input.consultationId,
      );
    }

    const apptId = id("apt");
    const snapshot = JSON.stringify({
      service_name: svc.name,
      service_version: svc.version,
      price_model: svc.price_model,
      price_min: svc.price_min,
      price_max: svc.price_max,
      currency: svc.currency,
      duration_min: svc.duration_min,
    });
    const now = nowIso();
    run(
      `INSERT INTO appointments (id, org_id, location_id, customer_user_id, staff_id, service_id, start_at, end_at, status, source,
         price_snapshot, consultation_id, customer_note, idempotency_key, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', 'platform', ?, ?, ?, ?, ?, ?)`,
      apptId,
      loc.org_id,
      loc.id,
      input.customerUserId,
      chosen.id,
      svc.id,
      new Date(start).toISOString(),
      new Date(end).toISOString(),
      snapshot,
      input.consultationId,
      input.note.slice(0, 500),
      input.idempotencyKey,
      now,
      now,
    );
    audit({
      actor: input.customerUserId,
      orgId: loc.org_id,
      action: "appointment.requested",
      resourceType: "appointment",
      resourceId: apptId,
      data: { staff_id: chosen.id, service_id: svc.id, start_at: new Date(start).toISOString() },
    });
    const barberUser = get<{ user_id: string | null }>(`SELECT user_id FROM staff WHERE id = ?`, chosen.id);
    notify(
      barberUser?.user_id ?? null,
      "request",
      `New request: ${svc.name}, ${formatDateTime(new Date(start).toISOString(), loc.timezone)}`,
      `req:${apptId}`,
      "/studio/bookings",
    );
    return { appointmentId: apptId, duplicate: false };
  });
}

/** Candidates who work at that minute and have nothing overlapping (buffer included). */
function freeStaffAt<T extends { id: string }>(
  loc: LocationRow,
  candidates: T[],
  dateYmd: string,
  hours: { open_min: number; close_min: number },
  startMin: number,
  durationMin: number,
  startMs: number,
  excludeApptId = "",
) {
  const end = startMs + durationMin * 60000;
  const window = [new Date(startMs - 864e5).toISOString(), new Date(end + 864e5).toISOString()] as const;
  return candidates.filter((s) => {
    const win = staffWindow(s.id, dateYmd, hours);
    if (!win || startMin < win.start || startMin + durationMin > win.end) return false;
    return !overlaps(busyIntervals(s.id, window[0], window[1], loc.buffer_min, excludeApptId), startMs, end + loc.buffer_min * 60000);
  });
}

/**
 * Moves a booking to a new time (and optionally a new barber), re-checking availability inside
 * the write lock. A customer moving a confirmed booking sends it back to the barber to accept.
 */
export function rescheduleAppointment(apptId: string, input: { startIso: string; staffId: string | null }, actor: Actor) {
  return tx(() => {
    const a = get<{
      id: string; org_id: string; location_id: string; staff_id: string; service_id: string; status: AppointmentStatus;
      start_at: string; customer_user_id: string | null; price_snapshot: string;
    }>(`SELECT id, org_id, location_id, staff_id, service_id, status, start_at, customer_user_id, price_snapshot FROM appointments WHERE id = ?`, apptId);
    if (!a) throw new BookingError("Booking not found.");
    if (!["pending", "confirmed"].includes(a.status)) throw new BookingError("Only upcoming bookings can be moved.");
    const isCustomer = actor.role === "customer";
    if (isCustomer && a.customer_user_id !== actor.userId) throw new BookingError("Not allowed.");
    if (!isCustomer && actor.role === "barber" && actor.staffId !== a.staff_id) throw new BookingError("You can move only your own bookings.");

    const loc = location(a.location_id);
    if (!loc) throw new BookingError("This shop is closed.");
    const duration = (JSON.parse(a.price_snapshot) as { duration_min: number }).duration_min;
    const start = Date.parse(input.startIso);
    if (Number.isNaN(start)) throw new BookingError("Pick a valid time.");
    if (start < Date.now() + (isCustomer ? MIN_LEAD_MIN : 0) * 60000) throw new BookingError("That time has passed. Pick a later one.");
    const dateYmd = todayInZone(loc.timezone, new Date(start));
    const hours = hoursFor(loc.id, dateYmd);
    const startMin = minutesInZone(new Date(start), loc.timezone);
    if (!hours || startMin < hours.open_min || startMin + duration > hours.close_min) throw new BookingError("That time is outside opening hours.");

    const candidates = eligibleStaff(a.service_id, loc.id).filter((s) => (input.staffId ? s.id === input.staffId : true));
    // Keep the same barber when they're free; "any" falls back to whoever is.
    const ordered = [...candidates.filter((s) => s.id === a.staff_id), ...candidates.filter((s) => s.id !== a.staff_id)];
    const chosen = freeStaffAt(loc, ordered, dateYmd, hours, startMin, duration, start, a.id)[0];
    if (!chosen) throw new BookingError("That time was just taken. Pick another.");

    const nextStatus: AppointmentStatus = isCustomer && a.status === "confirmed" ? "pending" : a.status;
    const newStart = new Date(start).toISOString();
    run(
      `UPDATE appointments SET start_at = ?, end_at = ?, staff_id = ?, status = ?, reschedule_count = reschedule_count + 1, updated_at = ?,
         created_at = CASE WHEN ? = 'pending' AND status != 'pending' THEN ? ELSE created_at END WHERE id = ?`,
      newStart, new Date(start + duration * 60000).toISOString(), chosen.id, nextStatus, nowIso(), nextStatus, nowIso(), a.id,
    );
    audit({
      actor: actor.userId, orgId: a.org_id, action: "appointment.rescheduled", resourceType: "appointment", resourceId: a.id,
      data: { from: a.start_at, to: newStart, staff_from: a.staff_id, staff_to: chosen.id },
    });
    const when = formatDateTime(newStart, loc.timezone);
    if (isCustomer) {
      const barber = get<{ user_id: string | null }>(`SELECT user_id FROM staff WHERE id = ?`, chosen.id);
      notify(barber?.user_id ?? null, "reschedule", `A customer moved their booking to ${when}${nextStatus === "pending" ? " — please accept again" : ""}.`, `rs:${a.id}:${newStart}`, `/studio/bookings/${a.id}`);
    } else {
      notify(a.customer_user_id, "reschedule", `The shop moved your booking to ${when}.`, `rs:${a.id}:${newStart}`, `/me/bookings/${a.id}`);
    }
    return { status: nextStatus, staffId: chosen.id, startIso: newStart };
  });
}

/**
 * A booking the shop enters itself (phone, desk, messaging). Confirmed straight away;
 * still guarded against double-booking and the barber's hours.
 */
export function createDeskBooking(input: {
  actorUserId: string;
  orgId: string;
  locationId: string;
  serviceId: string;
  staffId: string | null;
  startIso: string;
  customerUserId: string | null;
  guestName: string;
  guestPhone: string;
  note: string;
}) {
  return tx(() => {
    const loc = location(input.locationId);
    const svc = get<ServiceRow>(`SELECT * FROM services WHERE id = ? AND active = 1`, input.serviceId);
    if (!loc || loc.org_id !== input.orgId || !svc || svc.org_id !== loc.org_id) throw new BookingError("Pick one of your active services.");
    const start = Date.parse(input.startIso);
    if (Number.isNaN(start)) throw new BookingError("Pick a valid date and time.");
    if (start < Date.now() - 5 * 60000) throw new BookingError("That time has passed.");
    const dateYmd = todayInZone(loc.timezone, new Date(start));
    const hours = hoursFor(loc.id, dateYmd);
    const startMin = minutesInZone(new Date(start), loc.timezone);
    if (!hours) throw new BookingError("The shop is closed that day.");
    if (startMin < hours.open_min || startMin + svc.duration_min > hours.close_min) throw new BookingError("That time is outside opening hours.");
    const candidates = eligibleStaff(svc.id, loc.id).filter((s) => !input.staffId || s.id === input.staffId);
    if (candidates.length === 0) throw new BookingError("That barber doesn’t offer this service.");
    const chosen = freeStaffAt(loc, candidates, dateYmd, hours, startMin, svc.duration_min, start)[0];
    if (!chosen) throw new BookingError(input.staffId ? "That barber is busy or off at that time." : "Nobody is free at that time.");

    const apptId = id("apt");
    const now = nowIso();
    run(
      `INSERT INTO appointments (id, org_id, location_id, customer_user_id, guest_label, guest_phone, staff_id, service_id, start_at, end_at, status, source,
         price_snapshot, customer_note, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'confirmed', 'manual', ?, ?, ?, ?)`,
      apptId, loc.org_id, loc.id, input.customerUserId, input.guestName.slice(0, 80) || null, input.guestPhone.slice(0, 30) || null,
      chosen.id, svc.id, new Date(start).toISOString(), new Date(start + svc.duration_min * 60000).toISOString(),
      JSON.stringify({
        service_name: svc.name, service_version: svc.version, price_model: svc.price_model, price_min: svc.price_min,
        price_max: svc.price_max, currency: svc.currency, duration_min: svc.duration_min,
      }),
      input.note.slice(0, 500), now, now,
    );
    audit({ actor: input.actorUserId, orgId: loc.org_id, action: "appointment.desk_created", resourceType: "appointment", resourceId: apptId, data: { staff_id: chosen.id } });
    notify(input.customerUserId, "confirmed", `${svc.name} booked for ${formatDateTime(new Date(start).toISOString(), loc.timezone)}.`, `desk:${apptId}`, `/me/bookings/${apptId}`);
    return { appointmentId: apptId, staffId: chosen.id };
  });
}

/** In-app reminders for confirmed bookings starting within 24 hours. Deduped per booking. */
export function sendDueReminders() {
  const soon = all<{ id: string; customer_user_id: string; start_at: string; timezone: string; shop: string; service: string }>(
    `SELECT a.id, a.customer_user_id, a.start_at, l.timezone, o.name AS shop, sv.name AS service
     FROM appointments a JOIN locations l ON l.id = a.location_id JOIN organizations o ON o.id = a.org_id JOIN services sv ON sv.id = a.service_id
     WHERE a.status = 'confirmed' AND a.customer_user_id IS NOT NULL AND a.start_at > ? AND a.start_at < ?`,
    nowIso(),
    new Date(Date.now() + 24 * 3600e3).toISOString(),
  );
  for (const a of soon) {
    notify(a.customer_user_id, "reminder", `Reminder: ${a.service} at ${a.shop}, ${formatDateTime(a.start_at, a.timezone)}.`, `remind:${a.id}:${a.start_at}`, `/me/bookings/${a.id}`);
  }
}

/** Marks overdue pending requests as expired so their slots free up. */
export function expireStale() {
  const cutoff = new Date(Date.now() - PENDING_TTL_HOURS * 3600e3).toISOString();
  const stale = all<{ id: string; org_id: string; customer_user_id: string | null }>(
    `SELECT id, org_id, customer_user_id FROM appointments WHERE status = 'pending' AND (created_at < ? OR start_at < ?)`,
    cutoff,
    nowIso(),
  );
  for (const a of stale) {
    run(`UPDATE appointments SET status = 'expired', status_reason = 'No response in time', updated_at = ? WHERE id = ?`, nowIso(), a.id);
    audit({ actor: null, orgId: a.org_id, action: "appointment.expired", resourceType: "appointment", resourceId: a.id });
    notify(a.customer_user_id, "expired", "A booking request expired before the barber answered. Pick another time.", `exp:${a.id}`, "/me");
  }
}


const TRANSITIONS: Record<string, AppointmentStatus[]> = {
  pending: ["confirmed", "declined", "cancelled"],
  confirmed: ["checked_in", "cancelled", "no_show"],
  checked_in: ["in_service", "no_show", "cancelled"],
  in_service: ["completed"],
};

/**
 * Applies a state transition with authorisation:
 *  - accept/decline: the performing barber, or a manager only when the barber
 *    has delegated decisions or has no account (V3 §3.5)
 *  - customer: cancel own pending/confirmed booking
 *  - staff ops (check-in, start, complete, no-show): bookings.manage or the assigned barber
 */
export function transitionAppointment(apptId: string, to: AppointmentStatus, actor: Actor, reason?: string) {
  return tx(() => {
    const a = get<{
      id: string;
      org_id: string;
      staff_id: string;
      status: AppointmentStatus;
      customer_user_id: string | null;
      start_at: string;
      location_id: string;
    }>(`SELECT id, org_id, staff_id, status, customer_user_id, start_at, location_id FROM appointments WHERE id = ?`, apptId);
    if (!a) throw new BookingError("Booking not found.");
    if (!(TRANSITIONS[a.status] ?? []).includes(to)) {
      throw new BookingError(`Can’t change a ${a.status.replace("_", " ")} booking to ${to.replace("_", " ")}.`);
    }
    const staff = get<{ user_id: string | null; delegate_decisions: number }>(
      `SELECT user_id, delegate_decisions FROM staff WHERE id = ?`,
      a.staff_id,
    )!;
    const isAssigned = actor.staffId === a.staff_id;
    const isManager = actor.role === "owner" || actor.role === "manager";

    if (actor.role === "customer") {
      if (a.customer_user_id !== actor.userId || to !== "cancelled") throw new BookingError("Not allowed.");
    } else if (to === "confirmed" || to === "declined") {
      const managerMayDecide = isManager && (staff.delegate_decisions === 1 || staff.user_id === null);
      if (!isAssigned && !managerMayDecide) {
        throw new BookingError("Only the performing barber can accept or decline this request.");
      }
    } else if (!isAssigned && !isManager && actor.role !== "reception") {
      throw new BookingError("Not allowed.");
    }

    if (to === "no_show" && Date.parse(a.start_at) > Date.now()) {
      throw new BookingError("You can mark a no-show only after the start time.");
    }
    if ((to === "cancelled" || to === "declined") && actor.role !== "customer" && !reason?.trim()) {
      throw new BookingError("Add a short reason — the customer will see it.");
    }

    run(
      `UPDATE appointments SET status = ?, status_reason = ?, updated_at = ? WHERE id = ?`,
      to,
      reason?.slice(0, 300) ?? null,
      nowIso(),
      a.id,
    );
    audit({
      actor: actor.userId,
      orgId: a.org_id,
      action: `appointment.${to}`,
      resourceType: "appointment",
      resourceId: a.id,
      reason: reason ?? null,
      data: { from: a.status },
    });
    const msg: Partial<Record<AppointmentStatus, string>> = {
      confirmed: "Your booking is confirmed.",
      declined: `Your booking request was declined${reason ? `: ${reason}` : "."}`,
      cancelled: actor.role === "customer" ? "" : `The shop cancelled your booking${reason ? `: ${reason}` : "."}`,
    };
    if (msg[to]) notify(a.customer_user_id, to, msg[to]!, `${to}:${a.id}`, "/me");
    return a;
  });
}

/** Whether a customer cancel is inside the free-cancellation window. */
export function cancellationTerms(startIso: string, noticeHours: number) {
  const hoursLeft = (Date.parse(startIso) - Date.now()) / 3600e3;
  return { lateCancel: hoursLeft < noticeHours, hoursLeft };
}
