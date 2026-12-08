import "server-only";
import { all, get, id, nowIso, run, tx } from "./db";
import { audit } from "./audit";
import { deleteMedia } from "./media";

export type TicketStatus = "waiting" | "called" | "in_service" | "paused" | "completed" | "cancelled" | "no_show";
export const ACTIVE_TICKET: TicketStatus[] = ["waiting", "called", "in_service", "paused"];

export const TICKET_LABEL: Record<TicketStatus, string> = {
  waiting: "Waiting",
  called: "Called",
  in_service: "In service",
  paused: "Paused",
  completed: "Completed",
  cancelled: "Cancelled",
  no_show: "No-show",
};

export type Ticket = {
  id: string;
  code: string;
  guest_label: string;
  status: TicketStatus;
  service_id: string;
  service_name: string;
  staff_id: string | null;
  staff_name: string | null;
  est_duration_min: number;
  quote_minor: number | null;
  consultation_id: string | null;
  impact_ack: string | null;
  created_at: string;
  started_at: string | null;
  called_at: string | null;
};

export function activeTickets(locationId: string): Ticket[] {
  return all<Ticket>(
    `SELECT t.id, t.code, t.guest_label, t.status, t.service_id, sv.name AS service_name, t.staff_id, st.display_name AS staff_name,
            t.est_duration_min, t.quote_minor, t.consultation_id, t.impact_ack, t.created_at, t.started_at, t.called_at
     FROM queue_tickets t
     JOIN services sv ON sv.id = t.service_id
     LEFT JOIN staff st ON st.id = t.staff_id
     WHERE t.location_id = ? AND t.status IN ('waiting','called','in_service','paused')
     ORDER BY t.created_at`,
    locationId,
  );
}

type Interval = { start: number; end: number };

/**
 * When will this staff member be free, given who is in the chair and who is
 * already waiting for them? Returns an estimate, never a promise (V4 §15).
 */
function staffFreeAt(staffId: string, tickets: Ticket[], now: number): number {
  let t = now;
  for (const k of tickets.filter((x) => x.staff_id === staffId)) {
    if (k.status === "in_service" && k.started_at) {
      t = Math.max(t, Date.parse(k.started_at) + k.est_duration_min * 60000);
    } else if (k.status === "paused") {
      t += k.est_duration_min * 30000; // assume half remaining
    } else {
      t += k.est_duration_min * 60000;
    }
  }
  return t;
}

export type Impact = {
  staffId: string;
  staffName: string;
  estStartIso: string;
  estEndIso: string;
  conflicts: { appointmentId: string; startIso: string; serviceName: string; status: string }[];
};

/**
 * Walk-in impact check (V4 §13): projects when the walk-in would be served
 * for each eligible barber and lists confirmed/pending appointments the
 * walk-in would run into. Appointments are never moved — staff must
 * acknowledge the impact explicitly to proceed.
 */
export function assessWalkIn(locationId: string, serviceId: string, durationMin: number, staffId: string | null): Impact[] {
  const loc = get<{ buffer_min: number }>(`SELECT buffer_min FROM locations WHERE id = ?`, locationId);
  const buffer = (loc?.buffer_min ?? 0) * 60000;
  const tickets = activeTickets(locationId);
  const now = Date.now();
  const staff = all<{ id: string; display_name: string }>(
    `SELECT s.id, s.display_name FROM staff s JOIN staff_services ss ON ss.staff_id = s.id
     WHERE ss.service_id = ? AND s.location_id = ? AND s.active = 1 ${staffId ? "AND s.id = ?" : ""}
     ORDER BY s.display_name`,
    ...(staffId ? [serviceId, locationId, staffId] : [serviceId, locationId]),
  );

  return staff
    .map((s) => {
      let start = staffFreeAt(s.id, tickets, now);
      const horizon = new Date(start + 8 * 3600e3).toISOString();
      const appts = all<{ id: string; start_at: string; end_at: string; status: string; service_name: string }>(
        `SELECT a.id, a.start_at, a.end_at, a.status, sv.name AS service_name FROM appointments a JOIN services sv ON sv.id = a.service_id
         WHERE a.staff_id = ? AND a.status IN ('pending','confirmed','checked_in','in_service') AND a.end_at > ? AND a.start_at < ?
         ORDER BY a.start_at`,
        s.id,
        new Date(now).toISOString(),
        horizon,
      );
      // Appointments already in the chair push the walk-in back.
      for (const a of appts.filter((x) => x.status === "in_service" || x.status === "checked_in")) {
        start = Math.max(start, Date.parse(a.end_at) + buffer);
      }
      const end = start + durationMin * 60000;
      const win: Interval = { start, end: end + buffer };
      const conflicts = appts
        .filter((a) => a.status === "pending" || a.status === "confirmed")
        .filter((a) => win.start < Date.parse(a.end_at) && win.end > Date.parse(a.start_at))
        .map((a) => ({ appointmentId: a.id, startIso: a.start_at, serviceName: a.service_name, status: a.status }));
      return {
        staffId: s.id,
        staffName: s.display_name,
        estStartIso: new Date(start).toISOString(),
        estEndIso: new Date(end).toISOString(),
        conflicts,
      };
    })
    .sort((a, b) => a.conflicts.length - b.conflicts.length || Date.parse(a.estStartIso) - Date.parse(b.estStartIso));
}

/** Estimated wait as a range plus how many are ahead (V4 §15: ranges, not promises). */
export function waitEstimate(ticket: Ticket, tickets: Ticket[]) {
  const ahead = tickets.filter(
    (t) =>
      t.id !== ticket.id &&
      Date.parse(t.created_at) < Date.parse(ticket.created_at) &&
      (ticket.staff_id ? t.staff_id === ticket.staff_id : true) &&
      t.status !== "completed",
  );
  if (ticket.status !== "waiting") return { ahead: ahead.length, lowMin: 0, highMin: 0 };
  const freeAt = ticket.staff_id ? staffFreeAt(ticket.staff_id, ahead, Date.now()) : Date.now();
  const low = Math.max(0, Math.round((freeAt - Date.now()) / 60000));
  return { ahead: ahead.length, lowMin: low, highMin: Math.round(low * 1.3 + 10) };
}

export function nextTicketCode(locationId: string): string {
  const today = new Date().toISOString().slice(0, 10);
  const row = get<{ n: number }>(
    `SELECT COUNT(*) AS n FROM queue_tickets WHERE location_id = ? AND substr(created_at, 1, 10) = ?`,
    locationId,
    today,
  );
  return `W${String((row?.n ?? 0) + 1).padStart(3, "0")}`;
}

export function createTicket(input: {
  locationId: string;
  orgId: string;
  actorUserId: string;
  guestLabel: string;
  serviceId: string;
  staffId: string | null;
  durationMin: number;
  quoteMinor: number | null;
  consultationId: string | null;
  impactAck: string | null;
}) {
  return tx(() => {
    const code = nextTicketCode(input.locationId);
    const ticketId = id("tkt");
    run(
      `INSERT INTO queue_tickets (id, location_id, code, guest_label, service_id, staff_id, status, est_duration_min, quote_minor,
         consultation_id, impact_ack, created_by, created_at)
       VALUES (?, ?, ?, ?, ?, ?, 'waiting', ?, ?, ?, ?, ?, ?)`,
      ticketId,
      input.locationId,
      code,
      input.guestLabel.slice(0, 60),
      input.serviceId,
      input.staffId,
      input.durationMin,
      input.quoteMinor,
      input.consultationId,
      input.impactAck,
      input.actorUserId,
      nowIso(),
    );
    audit({
      actor: input.actorUserId,
      orgId: input.orgId,
      action: input.impactAck ? "queue.ticket_created_with_override" : "queue.ticket_created",
      resourceType: "queue_ticket",
      resourceId: ticketId,
      reason: input.impactAck,
      data: { staff_id: input.staffId, service_id: input.serviceId },
    });
    return { ticketId, code };
  });
}

const TICKET_TRANSITIONS: Record<string, TicketStatus[]> = {
  waiting: ["called", "cancelled", "no_show"],
  called: ["in_service", "waiting", "no_show", "cancelled"],
  in_service: ["paused", "completed"],
  paused: ["in_service", "completed"],
};

export function transitionTicket(ticketId: string, to: TicketStatus, actor: { userId: string; orgId: string }, reason?: string) {
  return tx(() => {
    const t = get<{ id: string; status: TicketStatus; location_id: string; consultation_id: string | null }>(
      `SELECT t.id, t.status, t.location_id, t.consultation_id FROM queue_tickets t JOIN locations l ON l.id = t.location_id
       WHERE t.id = ? AND l.org_id = ?`,
      ticketId,
      actor.orgId,
    );
    if (!t) throw new Error("Ticket not found.");
    if (!(TICKET_TRANSITIONS[t.status] ?? []).includes(to)) throw new Error(`Can’t move a ${t.status} ticket to ${to}.`);
    if ((to === "paused" || to === "cancelled") && !reason?.trim()) throw new Error("Add a short reason.");
    const col = to === "called" ? "called_at" : to === "in_service" ? "started_at" : to === "completed" ? "finished_at" : null;
    run(
      `UPDATE queue_tickets SET status = ?, status_reason = ? ${col ? `, ${col} = COALESCE(${col}, ?)` : ""} WHERE id = ?`,
      ...(col ? [to, reason ?? null, nowIso(), t.id] : [to, reason ?? null, t.id]),
    );
    // Guest walk-in photos default to ephemeral: delete once the visit ends (V4 §13).
    if ((to === "completed" || to === "cancelled" || to === "no_show") && t.consultation_id) {
      purgeEphemeralConsultation(t.consultation_id);
    }
    audit({ actor: actor.userId, orgId: actor.orgId, action: `queue.${to}`, resourceType: "queue_ticket", resourceId: t.id, reason });
  });
}

export function purgeEphemeralConsultation(consultationId: string) {
  const c = get<{ retention: string; photo_media_id: string | null }>(
    `SELECT retention, photo_media_id FROM consultations WHERE id = ?`,
    consultationId,
  );
  if (!c || c.retention !== "ephemeral" || !c.photo_media_id) return;
  deleteMedia(c.photo_media_id);
  run(`UPDATE consultations SET photo_media_id = NULL WHERE id = ?`, consultationId);
}
