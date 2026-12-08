import { beforeAll, describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

// Isolated database per run.
const dbFile = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "grooming-test-")), "test.db");
process.env.DATABASE_PATH = dbFile;

const { get, all, run, id, nowIso } = await import("@/lib/db");
const booking = await import("@/lib/booking");
const queue = await import("@/lib/queue");
const { marketEstimate } = await import("@/lib/pricing");
const { zonedToUtc, todayInZone, addDays, weekdayOf } = await import("@/lib/time");
const { generateConsultation } = await import("@/lib/consultation");

const TZ = "Asia/Seoul";
let shop: { org_id: string; location_id: string };
let hakim: { id: string; user_id: string };
let daniel: { id: string };
let customer: string;
let owner: string;
let fade: { id: string; duration_min: number };

/** A future weekday (not Monday) at 11:00 shop time. */
function futureSlot(daysAhead = 3, minutes = 660) {
  let d = addDays(todayInZone(TZ), daysAhead);
  while (weekdayOf(d) === 1) d = addDays(d, 1);
  return zonedToUtc(d, minutes, TZ).toISOString();
}

beforeAll(() => {
  shop = get<{ org_id: string; location_id: string }>(
    `SELECT o.id AS org_id, l.id AS location_id FROM organizations o JOIN locations l ON l.org_id = o.id WHERE o.slug = 'copper-and-sage'`,
  )!;
  hakim = get<{ id: string; user_id: string }>(`SELECT id, user_id FROM staff WHERE display_name = 'Do-hyun Kim'`)!;
  daniel = get<{ id: string }>(`SELECT id FROM staff WHERE display_name = 'Ji-ho Lee'`)!;
  customer = get<{ id: string }>(`SELECT id FROM users WHERE email = 'customer@demo.test'`)!.id;
  owner = get<{ id: string }>(`SELECT id FROM users WHERE email = 'owner@demo.test'`)!.id;
  fade = get<{ id: string; duration_min: number }>(`SELECT id, duration_min FROM services WHERE org_id = ? AND canonical = 'skin_fade'`, shop.org_id)!;
});

function book(staffId: string | null, startIso: string, key = crypto.randomUUID()) {
  return booking.createBooking({
    customerUserId: customer,
    locationId: shop.location_id,
    serviceId: fade.id,
    staffId,
    startIso,
    idempotencyKey: key,
    note: "",
    consultationId: null,
  });
}

describe("booking integrity", () => {
  it("prevents double-booking the same barber and slot", () => {
    const slot = futureSlot(3);
    book(hakim.id, slot);
    expect(() => book(hakim.id, slot)).toThrow(booking.BookingError);
  });

  it("blocks overlapping times including the buffer", () => {
    const slot = futureSlot(4, 720);
    book(hakim.id, slot);
    // Starts 40 min later: inside 45 min service + 5 min buffer.
    const overlapping = new Date(Date.parse(slot) + 40 * 60000).toISOString();
    expect(() => book(hakim.id, overlapping)).toThrow(/just took that slot/);
  });

  it("assigns another barber when 'any' is chosen and one is busy", () => {
    const slot = futureSlot(5, 780);
    book(hakim.id, slot);
    const r = book(null, slot);
    const a = get<{ staff_id: string }>(`SELECT staff_id FROM appointments WHERE id = ?`, r.appointmentId)!;
    expect(a.staff_id).not.toBe(hakim.id);
  });

  it("is idempotent for retried submissions", () => {
    const key = crypto.randomUUID();
    const first = book(daniel.id, futureSlot(6), key);
    const second = book(daniel.id, futureSlot(6), key);
    expect(second.duplicate).toBe(true);
    expect(second.appointmentId).toBe(first.appointmentId);
  });

  it("rejects times outside opening hours and in the past", () => {
    expect(() => book(hakim.id, futureSlot(3, 23 * 60))).toThrow(/opening hours/);
    expect(() => book(hakim.id, new Date(Date.now() - 3600e3).toISOString())).toThrow(/passed/);
  });

  it("removes booked slots from availability", () => {
    const slot = futureSlot(7, 840);
    const d = todayInZone(TZ, new Date(slot));
    const before = booking.daySlots(shop.location_id, fade.id, d, hakim.id).map((s) => s.startIso);
    expect(before).toContain(slot);
    book(hakim.id, slot);
    const after = booking.daySlots(shop.location_id, fade.id, d, hakim.id).map((s) => s.startIso);
    expect(after).not.toContain(slot);
  });
});

describe("barber autonomy", () => {
  it("lets only the performing barber accept unless delegated", () => {
    const { appointmentId } = book(hakim.id, futureSlot(8));
    expect(() =>
      booking.transitionAppointment(appointmentId, "confirmed", { userId: owner, role: "owner", staffId: null }),
    ).toThrow(/performing barber/);
    booking.transitionAppointment(appointmentId, "confirmed", { userId: hakim.user_id, role: "barber", staffId: hakim.id });
    expect(get<{ status: string }>(`SELECT status FROM appointments WHERE id = ?`, appointmentId)!.status).toBe("confirmed");
  });

  it("lets a manager decide for a barber without an account", () => {
    const { appointmentId } = book(daniel.id, futureSlot(9));
    booking.transitionAppointment(appointmentId, "confirmed", { userId: owner, role: "owner", staffId: null });
    expect(get<{ status: string }>(`SELECT status FROM appointments WHERE id = ?`, appointmentId)!.status).toBe("confirmed");
  });

  it("requires a reason for staff declines and blocks invalid transitions", () => {
    const { appointmentId } = book(hakim.id, futureSlot(10));
    const actor = { userId: hakim.user_id, role: "barber" as const, staffId: hakim.id };
    expect(() => booking.transitionAppointment(appointmentId, "declined", actor)).toThrow(/reason/);
    expect(() => booking.transitionAppointment(appointmentId, "completed", actor)).toThrow(/Can’t change/);
  });

  it("only lets customers cancel their own booking", () => {
    const { appointmentId } = book(hakim.id, futureSlot(11));
    expect(() =>
      booking.transitionAppointment(appointmentId, "confirmed", { userId: customer, role: "customer", staffId: null }),
    ).toThrow();
    booking.transitionAppointment(appointmentId, "cancelled", { userId: customer, role: "customer", staffId: null });
    expect(get<{ status: string }>(`SELECT status FROM appointments WHERE id = ?`, appointmentId)!.status).toBe("cancelled");
  });
});

describe("schedules and rescheduling", () => {
  it("offers only the hours a barber works, and nothing on their day off", () => {
    let d = addDays(todayInZone(TZ), 8);
    while (weekdayOf(d) === 1) d = addDays(d, 1);
    const wd = weekdayOf(d);
    run(`DELETE FROM staff_hours WHERE staff_id = ?`, daniel.id);
    run(`INSERT INTO staff_hours (staff_id, weekday, start_min, end_min) VALUES (?, ?, 780, 900)`, daniel.id, wd); // 13:00–15:00
    const slots = booking.daySlots(shop.location_id, fade.id, d, daniel.id);
    expect(slots.length).toBeGreaterThan(0);
    expect(slots.every((x) => x.label >= "13:00" && x.label < "15:00")).toBe(true);
    expect(booking.daySlots(shop.location_id, fade.id, addDays(d, 1), daniel.id)).toHaveLength(0);
    expect(() => book(daniel.id, zonedToUtc(d, 600, TZ).toISOString())).toThrow(booking.BookingError);
    run(`DELETE FROM staff_hours WHERE staff_id = ?`, daniel.id);
  });

  it("moves a booking into its own old slot's neighbourhood and frees the old time", () => {
    const first = futureSlot(9, 720);
    const { appointmentId } = book(hakim.id, first);
    const moved = futureSlot(9, 780);
    booking.rescheduleAppointment(appointmentId, { startIso: moved, staffId: hakim.id }, { userId: customer, role: "customer", staffId: null });
    const row = get<{ start_at: string; reschedule_count: number }>(`SELECT start_at, reschedule_count FROM appointments WHERE id = ?`, appointmentId)!;
    expect(row.start_at).toBe(moved);
    expect(row.reschedule_count).toBe(1);
    expect(() => book(hakim.id, first)).not.toThrow();
  });

  it("sends a customer-moved confirmed booking back to the barber, and blocks other customers", () => {
    const { appointmentId } = book(hakim.id, futureSlot(13, 960));
    booking.transitionAppointment(appointmentId, "confirmed", { userId: hakim.user_id, role: "barber", staffId: hakim.id });
    const other = get<{ id: string }>(`SELECT id FROM users WHERE email = 'minseo@demo.test'`)!.id;
    expect(() =>
      booking.rescheduleAppointment(appointmentId, { startIso: futureSlot(13, 1050), staffId: null }, { userId: other, role: "customer", staffId: null }),
    ).toThrow(booking.BookingError);
    booking.rescheduleAppointment(appointmentId, { startIso: futureSlot(13, 1050), staffId: null }, { userId: customer, role: "customer", staffId: null });
    expect(get<{ status: string }>(`SELECT status FROM appointments WHERE id = ?`, appointmentId)!.status).toBe("pending");
  });

  it("confirms desk bookings straight away but still refuses a clash", () => {
    const slot = futureSlot(11, 900);
    const res = booking.createDeskBooking({
      actorUserId: owner, orgId: shop.org_id, locationId: shop.location_id, serviceId: fade.id, staffId: hakim.id,
      startIso: slot, customerUserId: null, guestName: "Walk-up guest", guestPhone: "", note: "",
    });
    expect(get<{ status: string; source: string }>(`SELECT status, source FROM appointments WHERE id = ?`, res.appointmentId)).toMatchObject({ status: "confirmed", source: "manual" });
    expect(() => book(hakim.id, slot)).toThrow(booking.BookingError);
  });
});

describe("price honesty", () => {
  it("returns an estimate only with enough comparable shops", () => {
    const origin = { lat: 35.1631, lng: 129.0756 };
    const kids = marketEstimate("kids_cut", origin, "KRW", 15);
    expect(kids.kind).toBe("insufficient");
    const classic = marketEstimate("classic_cut", origin, "KRW", 15);
    expect(classic.kind).toBe("estimate");
    if (classic.kind === "estimate") {
      expect(classic.sample).toBeGreaterThanOrEqual(3);
      expect(classic.lowMinor).toBeLessThanOrEqual(classic.medianMinor);
      expect(classic.highMinor).toBeGreaterThanOrEqual(classic.medianMinor);
    }
  });

  it("keeps the booked price when the menu price changes", () => {
    const { appointmentId } = book(daniel.id, futureSlot(12));
    run(`UPDATE services SET price_min = 99000, version = version + 1 WHERE id = ?`, fade.id);
    const snap = JSON.parse(get<{ price_snapshot: string }>(`SELECT price_snapshot FROM appointments WHERE id = ?`, appointmentId)!.price_snapshot);
    expect(snap.price_min).toBe(32000);
    run(`UPDATE services SET price_min = 32000 WHERE id = ?`, fade.id);
  });
});

describe("walk-in protection", () => {
  it("flags booked appointments a walk-in would run into, without moving them", () => {
    // Confirmed booking for Hakim starting in 20 minutes.
    const apptId = id("apt");
    const start = new Date(Date.now() + 20 * 60000).toISOString();
    const end = new Date(Date.now() + 65 * 60000).toISOString();
    run(
      `INSERT INTO appointments (id, org_id, location_id, staff_id, service_id, start_at, end_at, status, source, price_snapshot, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'confirmed', 'manual', '{}', ?, ?)`,
      apptId, shop.org_id, shop.location_id, hakim.id, fade.id, start, end, nowIso(), nowIso(),
    );
    const impacts = queue.assessWalkIn(shop.location_id, fade.id, 45, hakim.id);
    expect(impacts[0].conflicts.map((c) => c.appointmentId)).toContain(apptId);
    const after = get<{ start_at: string; status: string }>(`SELECT start_at, status FROM appointments WHERE id = ?`, apptId)!;
    expect(after).toEqual({ start_at: start, status: "confirmed" });
  });

  it("enforces queue state transitions and reasons", () => {
    const t = queue.createTicket({
      locationId: shop.location_id, orgId: shop.org_id, actorUserId: owner, guestLabel: "Test", serviceId: fade.id,
      staffId: daniel.id, durationMin: 30, quoteMinor: null, consultationId: null, impactAck: null,
    });
    const actor = { userId: owner, orgId: shop.org_id };
    expect(() => queue.transitionTicket(t.ticketId, "completed", actor)).toThrow();
    expect(() => queue.transitionTicket(t.ticketId, "cancelled", actor)).toThrow(/reason/);
    queue.transitionTicket(t.ticketId, "called", actor);
    queue.transitionTicket(t.ticketId, "in_service", actor);
    queue.transitionTicket(t.ticketId, "completed", actor);
    expect(get<{ status: string }>(`SELECT status FROM queue_tickets WHERE id = ?`, t.ticketId)!.status).toBe("completed");
  });

  it("rejects ticket changes from another tenant", () => {
    const t = queue.createTicket({
      locationId: shop.location_id, orgId: shop.org_id, actorUserId: owner, guestLabel: "X", serviceId: fade.id,
      staffId: null, durationMin: 20, quoteMinor: null, consultationId: null, impactAck: null,
    });
    const otherOrg = get<{ id: string }>(`SELECT id FROM organizations WHERE slug = 'haeundae-fade-club'`)!.id;
    expect(() => queue.transitionTicket(t.ticketId, "called", { userId: owner, orgId: otherOrg })).toThrow(/not found/);
  });
});

describe("time zones", () => {
  it("converts shop wall-clock time to UTC", () => {
    expect(zonedToUtc("2026-12-01", 9 * 60, TZ).toISOString()).toBe("2026-12-01T00:00:00.000Z");
  });
  it("handles DST transitions", () => {
    // New York: 2026-03-08 02:30 doesn't exist (spring forward) → resolves forward.
    expect(zonedToUtc("2026-03-08", 150, "America/New_York").toISOString()).toBe("2026-03-08T07:30:00.000Z");
    expect(zonedToUtc("2026-07-01", 600, "America/New_York").toISOString()).toBe("2026-07-01T14:00:00.000Z");
  });
});

describe("consultation engine", () => {
  it("works offline with no prices and respects stated rules", async () => {
    delete process.env.ANTHROPIC_API_KEY;
    const { result, source } = await generateConsultation({
      purpose: "school",
      desiredImpression: "",
      currentLength: "medium",
      desiredLength: "short",
      maintenance: "minimal",
      stylingMinutes: 2,
      beard: "",
      rulesText: "Hair above the collar",
      notes: "",
    });
    expect(source).toBe("rules");
    expect(result.options.length).toBeGreaterThan(0);
    expect(JSON.stringify(result)).not.toMatch(/₩|\$|KRW/);
    expect(result.barber_should_confirm.join(" ")).toContain("Hair above the collar");
  });
});

it("seeds fictional demo data once", () => {
  expect(all(`SELECT id FROM organizations`).length).toBe(7);
});
