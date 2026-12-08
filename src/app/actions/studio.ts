"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { workspaceOrThrow } from "@/lib/permissions";
import { BookingError, createDeskBooking, rescheduleAppointment, transitionAppointment, type AppointmentStatus } from "@/lib/booking";
import { assessWalkIn, createTicket, transitionTicket, type TicketStatus } from "@/lib/queue";
import { get, id, nowIso, run, tx } from "@/lib/db";
import { audit } from "@/lib/audit";
import { parseMajor } from "@/lib/money";
import { generateConsultation } from "@/lib/consultation";
import { parseConsultationForm } from "@/lib/consultation-form";
import { MediaError, savePhoto } from "@/lib/media";
import { zonedToUtc, isValidYmd, addDays } from "@/lib/time";
import type { ActionState } from "@/components/action-form";

function fail(e: unknown): ActionState {
  if (e instanceof BookingError || e instanceof Error) return { error: e.message };
  return { error: "Something went wrong. Try again." };
}

/* ---------------- Appointments ---------------- */

const APPT_ACTIONS: Record<string, AppointmentStatus> = {
  accept: "confirmed",
  decline: "declined",
  checkin: "checked_in",
  start: "in_service",
  complete: "completed",
  noshow: "no_show",
  cancel: "cancelled",
};

export async function updateAppointment(_: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const ws = await workspaceOrThrow("dashboard.view");
    const apptId = String(fd.get("id") ?? "");
    const to = APPT_ACTIONS[String(fd.get("op") ?? "")];
    if (!to) return { error: "Unknown action." };
    const a = get<{ org_id: string }>(`SELECT org_id FROM appointments WHERE id = ?`, apptId);
    if (!a || a.org_id !== ws.orgId) return { error: "Booking not found." }; // tenant isolation
    transitionAppointment(apptId, to, { userId: ws.user.id, role: ws.role, staffId: ws.staffId }, String(fd.get("reason") ?? "") || undefined);
    revalidatePath("/studio", "layout");
    return { ok: "Updated." };
  } catch (e) {
    return fail(e);
  }
}

export async function setQuote(_: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const ws = await workspaceOrThrow("dashboard.view");
    const apptId = String(fd.get("id") ?? "");
    const a = get<{ org_id: string; staff_id: string; status: string; customer_user_id: string | null }>(
      `SELECT org_id, staff_id, status, customer_user_id FROM appointments WHERE id = ?`,
      apptId,
    );
    if (!a || a.org_id !== ws.orgId) return { error: "Booking not found." };
    // Quotes come from the performing barber (or a manager), never silently changed afterwards.
    if (ws.staffId !== a.staff_id && ws.role !== "owner" && ws.role !== "manager") return { error: "Only the performing barber can set the quote." };
    if (!["pending", "confirmed", "checked_in"].includes(a.status)) return { error: "Quotes can only be set before the service starts." };
    const minor = parseMajor(String(fd.get("amount") ?? ""), ws.currency);
    if (minor == null) return { error: "Enter an amount like 55 or 55.50." };
    run(`UPDATE appointments SET quote_minor = ?, updated_at = ? WHERE id = ?`, minor, nowIso(), apptId);
    audit({ actor: ws.user.id, orgId: ws.orgId, action: "appointment.quote_set", resourceType: "appointment", resourceId: apptId, data: { quote_minor: minor } });
    if (a.customer_user_id) {
      run(
        `INSERT OR IGNORE INTO notifications (id, user_id, kind, body, href, dedupe_key, created_at) VALUES (?, ?, 'quote', ?, ?, ?, ?)`,
        id("ntf"),
        a.customer_user_id,
        "Your barber confirmed a quote for your booking. Check it before your visit.",
        `/me/bookings/${apptId}`,
        `quote:${apptId}:${minor}`,
        nowIso(),
      );
    }
    revalidatePath("/studio", "layout");
    return { ok: "Quote saved and shared with the customer." };
  } catch (e) {
    return fail(e);
  }
}

/* ---------------- Calendar blocks (Tier D manual reconciliation) ---------------- */

export async function addBlock(_: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const ws = await workspaceOrThrow("blocks.manage");
    const staffId = String(fd.get("staffId") ?? "");
    const date = String(fd.get("date") ?? "");
    const [sh, sm] = String(fd.get("start") ?? "").split(":").map(Number);
    const [eh, em] = String(fd.get("end") ?? "").split(":").map(Number);
    if (!get(`SELECT 1 FROM staff WHERE id = ? AND org_id = ?`, staffId, ws.orgId)) return { error: "Choose a barber." };
    if (!isValidYmd(date) || [sh, sm, eh, em].some((n) => Number.isNaN(n))) return { error: "Enter a valid date and times." };
    const start = zonedToUtc(date, sh * 60 + sm, ws.timezone);
    const end = zonedToUtc(date, eh * 60 + em, ws.timezone);
    if (end <= start) return { error: "End time must be after the start time." };
    const source = String(fd.get("source") ?? "Other platform").slice(0, 60);
    const blockId = id("blk");
    run(
      `INSERT INTO external_blocks (id, location_id, staff_id, start_at, end_at, source_label, note, recorded_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      blockId,
      ws.locationId,
      staffId,
      start.toISOString(),
      end.toISOString(),
      source,
      String(fd.get("note") ?? "").slice(0, 200),
      ws.user.id,
      nowIso(),
    );
    run(`UPDATE integrations SET last_reconciled_at = ? WHERE org_id = ? AND tier = 'D'`, nowIso(), ws.orgId);
    audit({ actor: ws.user.id, orgId: ws.orgId, action: "block.created", resourceType: "external_block", resourceId: blockId, data: { source } });
    revalidatePath("/studio", "layout");
    return { ok: "Block added. Those times are no longer bookable." };
  } catch (e) {
    return fail(e);
  }
}

export async function removeBlock(fd: FormData) {
  const ws = await workspaceOrThrow("blocks.manage");
  const blockId = String(fd.get("id") ?? "");
  const b = get<{ location_id: string }>(`SELECT location_id FROM external_blocks WHERE id = ?`, blockId);
  if (!b || b.location_id !== ws.locationId) throw new Error("Block not found.");
  run(`DELETE FROM external_blocks WHERE id = ?`, blockId);
  audit({ actor: ws.user.id, orgId: ws.orgId, action: "block.deleted", resourceType: "external_block", resourceId: blockId });
  revalidatePath("/studio", "layout");
}

/* ---------------- Walk-ins & queue ---------------- */

export async function createWalkIn(_: ActionState, fd: FormData): Promise<ActionState> {
  let ticketId = "";
  try {
    const ws = await workspaceOrThrow("queue.manage");
    const serviceId = String(fd.get("serviceId") ?? "");
    const svc = get<{ id: string; duration_min: number; org_id: string }>(`SELECT id, duration_min, org_id FROM services WHERE id = ? AND active = 1`, serviceId);
    if (!svc || svc.org_id !== ws.orgId) return { error: "Choose a service." };
    const staffId = String(fd.get("staffId") ?? "") || null;
    if (staffId && !get(`SELECT 1 FROM staff WHERE id = ? AND org_id = ?`, staffId, ws.orgId)) return { error: "Choose a barber." };
    const duration = Number(fd.get("duration")) || svc.duration_min;
    if (duration < 5 || duration > 300) return { error: "Duration must be between 5 and 300 minutes." };
    const guest = String(fd.get("guest") ?? "").trim();
    if (!guest) return { error: "Add a first name or short label so you can call the customer." };

    // Re-run the impact check server-side; never trust the client's view (V4 §13).
    const impacts = assessWalkIn(ws.locationId, serviceId, duration, staffId);
    if (impacts.length === 0) return { error: "No barber here offers that service." };
    // Sorted fewest-conflicts first, then earliest start.
    const target = impacts[0];
    const ack = String(fd.get("ack") ?? "") === "on";
    const ackReason = String(fd.get("ackReason") ?? "").trim();
    if (target.conflicts.length > 0) {
      if (ws.role === "barber" && ws.staffId !== target.staffId) return { error: "This walk-in overlaps another barber’s bookings. Ask a manager." };
      if (!ack || !ackReason) {
        return { error: `This walk-in would run into ${target.conflicts.length} booked appointment(s) for ${target.staffName}. Tick the acknowledgement and give a reason, or choose another barber.` };
      }
    }

    const quoteRaw = String(fd.get("quote") ?? "").trim();
    const quote = quoteRaw ? parseMajor(quoteRaw, ws.currency) : null;
    if (quoteRaw && quote == null) return { error: "Enter the quote like 45 or 45.50." };

    // Optional consultation with an ephemeral photo.
    let consultationId: string | null = null;
    if (fd.get("withConsult") === "on") {
      const parsed = parseConsultationForm(fd);
      if (!parsed.success) return { error: "Choose what the haircut is for in the consultation section." };
      const photo = fd.get("photo");
      const hasPhoto = photo instanceof File && photo.size > 0;
      const consent = fd.get("consentPhoto") === "on";
      if (hasPhoto && !consent) return { error: "Confirm the customer agreed to the photo, or remove it." };
      let mediaId: string | null = null;
      try {
        if (hasPhoto) mediaId = await savePhoto(photo, null, "ephemeral");
      } catch (e) {
        if (e instanceof MediaError) return { error: e.message };
        throw e;
      }
      const { result, source } = await generateConsultation(parsed.data);
      consultationId = id("con");
      const d = parsed.data;
      run(
        `INSERT INTO consultations (id, created_by_user_id, context, purpose, desired_impression, current_length, desired_length, maintenance,
           styling_minutes, beard, rules_text, notes, photo_media_id, consent_photo, result_json, ai_source, retention, created_at)
         VALUES (?, ?, 'walkin', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ephemeral', ?)`,
        consultationId,
        ws.user.id,
        d.purpose,
        d.desiredImpression,
        d.currentLength,
        d.desiredLength,
        d.maintenance,
        d.stylingMinutes,
        d.beard,
        d.rulesText,
        d.notes,
        mediaId,
        consent ? 1 : 0,
        JSON.stringify(result),
        source,
        nowIso(),
      );
      if (mediaId) {
        run(
          `INSERT INTO consent_records (id, user_id, subject_ref, purpose, granted, policy_version, created_at) VALUES (?, NULL, ?, 'walkin_photo_verbal', 1, '2026-11', ?)`,
          id("cns"),
          consultationId,
          nowIso(),
        );
      }
    }

    const res = createTicket({
      locationId: ws.locationId,
      orgId: ws.orgId,
      actorUserId: ws.user.id,
      guestLabel: guest,
      serviceId,
      staffId: target.staffId,
      durationMin: duration,
      quoteMinor: quote,
      consultationId,
      impactAck: target.conflicts.length ? ackReason.slice(0, 200) : null,
    });
    ticketId = res.ticketId;
  } catch (e) {
    return fail(e);
  }
  revalidatePath("/studio", "layout");
  redirect(`/studio/queue?created=${ticketId}`);
}

const TICKET_OPS: Record<string, TicketStatus> = {
  call: "called",
  start: "in_service",
  pause: "paused",
  resume: "in_service",
  complete: "completed",
  cancel: "cancelled",
  noshow: "no_show",
  requeue: "waiting",
};

export async function updateTicket(_: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const ws = await workspaceOrThrow("queue.manage");
    const to = TICKET_OPS[String(fd.get("op") ?? "")];
    if (!to) return { error: "Unknown action." };
    transitionTicket(String(fd.get("id") ?? ""), to, { userId: ws.user.id, orgId: ws.orgId }, String(fd.get("reason") ?? "") || undefined);
    revalidatePath("/studio", "layout");
    return { ok: "Updated." };
  } catch (e) {
    return fail(e);
  }
}

/* ---------------- Services ---------------- */

const ServiceSchema = z
  .object({
    name: z.string().trim().min(2, "Give the service a name.").max(80),
    category: z.string().trim().min(2, "Add a category, e.g. Haircut.").max(40),
    canonical: z.string().min(1),
    description: z.string().trim().max(300),
    duration: z.coerce.number().int().min(5, "Duration must be at least 5 minutes.").max(480),
    model: z.enum(["fixed", "from", "range", "quote", "free"]),
    min: z.string(),
    max: z.string(),
  })
  .strict();

export async function saveService(_: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const ws = await workspaceOrThrow("services.manage");
    const parsed = ServiceSchema.safeParse({
      name: fd.get("name"),
      category: fd.get("category"),
      canonical: fd.get("canonical"),
      description: fd.get("description") ?? "",
      duration: fd.get("duration"),
      model: fd.get("model"),
      min: String(fd.get("min") ?? ""),
      max: String(fd.get("max") ?? ""),
    });
    if (!parsed.success) return { error: parsed.error.issues[0].message };
    const d = parsed.data;
    const min = d.min ? parseMajor(d.min, ws.currency) : null;
    const max = d.max ? parseMajor(d.max, ws.currency) : null;
    if ((d.model === "fixed" || d.model === "from" || d.model === "range") && min == null) return { error: "Enter the price, like 45." };
    if (d.model === "range" && (max == null || max <= (min ?? 0))) return { error: "For a range, the maximum must be higher than the minimum." };

    const serviceId = String(fd.get("id") ?? "");
    const now = nowIso();
    if (serviceId) {
      const existing = get<{ org_id: string; version: number }>(`SELECT org_id, version FROM services WHERE id = ?`, serviceId);
      if (!existing || existing.org_id !== ws.orgId) return { error: "Service not found." };
      // Existing bookings keep their price snapshot; the version bump keeps changes auditable.
      run(
        `UPDATE services SET name = ?, category = ?, canonical = ?, description = ?, duration_min = ?, price_model = ?, price_min = ?, price_max = ?,
           version = version + 1, verified_at = ?, updated_at = ? WHERE id = ?`,
        d.name,
        d.category,
        d.canonical,
        d.description,
        d.duration,
        d.model,
        d.model === "quote" || d.model === "free" ? null : min,
        d.model === "range" ? max : null,
        now,
        now,
        serviceId,
      );
      audit({ actor: ws.user.id, orgId: ws.orgId, action: "service.updated", resourceType: "service", resourceId: serviceId, data: { ...d, min, max, version: existing.version + 1 } });
      revalidatePath("/studio/services");
      return { ok: "Saved. Existing bookings keep the price they were booked at." };
    }
    const newId = id("svc");
    tx(() => {
      run(
        `INSERT INTO services (id, org_id, name, category, canonical, description, duration_min, price_model, price_min, price_max, currency, verified_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        newId,
        ws.orgId,
        d.name,
        d.category,
        d.canonical,
        d.description,
        d.duration,
        d.model,
        d.model === "quote" || d.model === "free" ? null : min,
        d.model === "range" ? max : null,
        ws.currency,
        now,
        now,
      );
      // Default eligibility: every active barber. Adjust per barber later.
      run(`INSERT INTO staff_services (staff_id, service_id) SELECT id, ? FROM staff WHERE org_id = ? AND active = 1`, newId, ws.orgId);
    });
    audit({ actor: ws.user.id, orgId: ws.orgId, action: "service.created", resourceType: "service", resourceId: newId });
    revalidatePath("/studio/services");
    return { ok: "Service added and offered by every barber." };
  } catch (e) {
    return fail(e);
  }
}

export async function toggleService(fd: FormData) {
  const ws = await workspaceOrThrow("services.manage");
  const serviceId = String(fd.get("id") ?? "");
  const s = get<{ org_id: string; active: number }>(`SELECT org_id, active FROM services WHERE id = ?`, serviceId);
  if (!s || s.org_id !== ws.orgId) throw new Error("Service not found.");
  run(`UPDATE services SET active = ?, updated_at = ? WHERE id = ?`, s.active ? 0 : 1, nowIso(), serviceId);
  audit({ actor: ws.user.id, orgId: ws.orgId, action: s.active ? "service.hidden" : "service.shown", resourceType: "service", resourceId: serviceId });
  revalidatePath("/studio/services");
}

/* ---------------- Staff ---------------- */

/** Only the barber themself can delegate their accept/decline decisions (V3 §3.5). */
export async function toggleDelegation(fd: FormData) {
  const ws = await workspaceOrThrow("dashboard.view");
  if (!ws.staffId) throw new Error("Only barbers can change this.");
  const cur = get<{ delegate_decisions: number }>(`SELECT delegate_decisions FROM staff WHERE id = ?`, ws.staffId)!;
  const next = fd.get("delegate") === "on" ? 1 : 0;
  if (cur.delegate_decisions === next) return;
  run(`UPDATE staff SET delegate_decisions = ? WHERE id = ?`, next, ws.staffId);
  audit({ actor: ws.user.id, orgId: ws.orgId, action: next ? "staff.delegated_decisions" : "staff.revoked_delegation", resourceType: "staff", resourceId: ws.staffId });
  revalidatePath("/studio/staff");
}

export async function revokeMember(fd: FormData) {
  const ws = await workspaceOrThrow("staff.manage");
  const memberId = String(fd.get("id") ?? "");
  const m = get<{ org_id: string; user_id: string; role: string }>(`SELECT org_id, user_id, role FROM memberships WHERE id = ?`, memberId);
  if (!m || m.org_id !== ws.orgId) throw new Error("Member not found.");
  if (m.user_id === ws.user.id) throw new Error("You can’t remove yourself.");
  if (m.role === "owner") throw new Error("Owners can’t be removed here.");
  tx(() => {
    run(`UPDATE memberships SET status = 'revoked' WHERE id = ?`, memberId);
    // Revoke live sessions' workspace context too.
    run(`UPDATE sessions SET active_org_id = NULL WHERE user_id = ? AND active_org_id = ?`, m.user_id, ws.orgId);
    audit({ actor: ws.user.id, orgId: ws.orgId, action: "membership.revoked", resourceType: "membership", resourceId: memberId, reason: String(fd.get("reason") ?? "") || null });
  });
  revalidatePath("/studio/staff");
}

/* ---------------- Booking management ---------------- */

function parseHm(v: string) {
  const [h, m] = v.split(":").map(Number);
  return Number.isInteger(h) && Number.isInteger(m) && h >= 0 && h < 24 && m >= 0 && m < 60 ? h * 60 + m : null;
}

export async function createStaffBooking(_: ActionState, fd: FormData): Promise<ActionState> {
  let apptId = "";
  try {
    const ws = await workspaceOrThrow("bookings.manage");
    const date = String(fd.get("date") ?? "");
    const min = parseHm(String(fd.get("time") ?? ""));
    if (!isValidYmd(date) || min == null) return { error: "Pick a date and a start time." };
    const email = String(fd.get("email") ?? "").trim().toLowerCase();
    const guestName = String(fd.get("guestName") ?? "").trim();
    let customerUserId: string | null = null;
    if (email) {
      const u = get<{ id: string }>(`SELECT id FROM users WHERE lower(email) = ? AND deleted_at IS NULL`, email);
      if (!u) return { error: "No customer account uses that email. Leave it empty and enter their name instead." };
      customerUserId = u.id;
    }
    if (!customerUserId && !guestName) return { error: "Enter the customer’s name, or the email of their account." };
    const res = createDeskBooking({
      actorUserId: ws.user.id,
      orgId: ws.orgId,
      locationId: ws.locationId,
      serviceId: String(fd.get("serviceId") ?? ""),
      staffId: String(fd.get("staffId") ?? "") || null,
      startIso: zonedToUtc(date, min, ws.timezone).toISOString(),
      customerUserId,
      guestName,
      guestPhone: String(fd.get("phone") ?? "").trim(),
      note: String(fd.get("note") ?? ""),
    });
    apptId = res.appointmentId;
  } catch (e) {
    return fail(e);
  }
  revalidatePath("/studio", "layout");
  redirect(`/studio/bookings/${apptId}?created=1`);
}

export async function rescheduleStaffBooking(_: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const ws = await workspaceOrThrow("dashboard.view");
    const apptId = String(fd.get("id") ?? "");
    const a = get<{ org_id: string; staff_id: string }>(`SELECT org_id, staff_id FROM appointments WHERE id = ?`, apptId);
    if (!a || a.org_id !== ws.orgId) return { error: "Booking not found." };
    const date = String(fd.get("date") ?? "");
    const min = parseHm(String(fd.get("time") ?? ""));
    const slot = String(fd.get("startIso") ?? "");
    const startIso = slot || (isValidYmd(date) && min != null ? zonedToUtc(date, min, ws.timezone).toISOString() : "");
    if (!startIso) return { error: "Pick a new time." };
    rescheduleAppointment(apptId, { startIso, staffId: String(fd.get("staffId") ?? "") || null }, { userId: ws.user.id, role: ws.role, staffId: ws.staffId });
    revalidatePath("/studio", "layout");
    return { ok: "Booking moved. The customer has been told." };
  } catch (e) {
    return fail(e);
  }
}

export async function addBookingNote(_: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const ws = await workspaceOrThrow("dashboard.view");
    const apptId = String(fd.get("id") ?? "");
    const body = String(fd.get("body") ?? "").trim().slice(0, 1000);
    if (!body) return { error: "Write a note first." };
    if (!get(`SELECT 1 FROM appointments WHERE id = ? AND org_id = ?`, apptId, ws.orgId)) return { error: "Booking not found." };
    run(`INSERT INTO appointment_notes (id, appointment_id, author_user_id, body, created_at) VALUES (?, ?, ?, ?, ?)`, id("note"), apptId, ws.user.id, body, nowIso());
    revalidatePath(`/studio/bookings/${apptId}`);
    return { ok: "Note saved. Only your team can see it." };
  } catch (e) {
    return fail(e);
  }
}

/** Weekly hours for one barber. A day left unticked is a day off. */
export async function saveStaffHours(_: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const ws = await workspaceOrThrow("dashboard.view");
    const staffId = String(fd.get("staffId") ?? "");
    if (!get(`SELECT 1 FROM staff WHERE id = ? AND org_id = ?`, staffId, ws.orgId)) return { error: "Barber not found." };
    // Barbers set their own hours; owners and managers set anyone's.
    if (ws.staffId !== staffId && ws.role !== "owner" && ws.role !== "manager") return { error: "You can change only your own hours." };
    const rows: { weekday: number; start: number; end: number }[] = [];
    for (let d = 0; d < 7; d++) {
      if (fd.get(`on-${d}`) !== "on") continue;
      const start = parseHm(String(fd.get(`start-${d}`) ?? ""));
      const end = parseHm(String(fd.get(`end-${d}`) ?? ""));
      if (start == null || end == null || end <= start) return { error: "Each working day needs a start time before its end time." };
      rows.push({ weekday: d, start, end });
    }
    if (rows.length === 0) return { error: "Tick at least one working day. To take time off, add it below instead." };
    tx(() => {
      run(`DELETE FROM staff_hours WHERE staff_id = ?`, staffId);
      for (const r of rows) run(`INSERT INTO staff_hours (staff_id, weekday, start_min, end_min) VALUES (?, ?, ?, ?)`, staffId, r.weekday, r.start, r.end);
    });
    audit({ actor: ws.user.id, orgId: ws.orgId, action: "staff.hours_saved", resourceType: "staff", resourceId: staffId, data: { days: rows.length } });
    revalidatePath("/studio", "layout");
    return { ok: "Hours saved. Online booking follows them from now on." };
  } catch (e) {
    return fail(e);
  }
}

export async function resetStaffHours(fd: FormData) {
  const ws = await workspaceOrThrow("dashboard.view");
  const staffId = String(fd.get("staffId") ?? "");
  if (!get(`SELECT 1 FROM staff WHERE id = ? AND org_id = ?`, staffId, ws.orgId)) throw new Error("Barber not found.");
  if (ws.staffId !== staffId && ws.role !== "owner" && ws.role !== "manager") throw new Error("Not allowed.");
  run(`DELETE FROM staff_hours WHERE staff_id = ?`, staffId);
  audit({ actor: ws.user.id, orgId: ws.orgId, action: "staff.hours_reset", resourceType: "staff", resourceId: staffId });
  revalidatePath("/studio", "layout");
}

/** Time off across one or more whole days, stored as blocks so nothing can be booked over it. */
export async function addTimeOff(_: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const ws = await workspaceOrThrow("dashboard.view");
    const staffId = String(fd.get("staffId") ?? "");
    if (!get(`SELECT 1 FROM staff WHERE id = ? AND org_id = ?`, staffId, ws.orgId)) return { error: "Choose a barber." };
    if (ws.staffId !== staffId && !["owner", "manager", "reception"].includes(ws.role)) return { error: "You can add time off only for yourself." };
    const from = String(fd.get("from") ?? "");
    const to = String(fd.get("to") ?? "") || from;
    if (!isValidYmd(from) || !isValidYmd(to) || to < from) return { error: "Pick a start date and an end date on or after it." };
    const days = Math.round((Date.parse(to) - Date.parse(from)) / 864e5) + 1;
    if (days > 60) return { error: "Add at most 60 days at a time." };
    const clash = get<{ n: number }>(
      `SELECT COUNT(*) AS n FROM appointments WHERE staff_id = ? AND status IN ('pending','confirmed') AND start_at < ? AND end_at > ?`,
      staffId,
      zonedToUtc(addDays(to, 1), 0, ws.timezone).toISOString(),
      zonedToUtc(from, 0, ws.timezone).toISOString(),
    )!.n;
    const label = String(fd.get("reason") ?? "Time off").slice(0, 60) || "Time off";
    for (let i = 0; i < days; i++) {
      const d = addDays(from, i);
      run(
        `INSERT INTO external_blocks (id, location_id, staff_id, start_at, end_at, source_label, note, recorded_by, created_at) VALUES (?, ?, ?, ?, ?, 'Time off', ?, ?, ?)`,
        id("blk"), ws.locationId, staffId, zonedToUtc(d, 0, ws.timezone).toISOString(), zonedToUtc(addDays(d, 1), 0, ws.timezone).toISOString(), label, ws.user.id, nowIso(),
      );
    }
    audit({ actor: ws.user.id, orgId: ws.orgId, action: "staff.time_off", resourceType: "staff", resourceId: staffId, data: { from, to } });
    revalidatePath("/studio", "layout");
    return clash > 0
      ? { ok: `Time off added. ${clash} existing booking${clash === 1 ? "" : "s"} still fall in it — move or cancel ${clash === 1 ? "it" : "them"} from Bookings.` }
      : { ok: "Time off added. Those days are no longer bookable." };
  } catch (e) {
    return fail(e);
  }
}
