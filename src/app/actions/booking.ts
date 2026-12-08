"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { currentUser } from "@/lib/auth";
import { get } from "@/lib/db";
import { BookingError, createBooking, rescheduleAppointment, transitionAppointment } from "@/lib/booking";
import { audit } from "@/lib/audit";
import { id, nowIso, run } from "@/lib/db";
import type { ActionState } from "@/components/action-form";

export async function requestBooking(_: ActionState, fd: FormData): Promise<ActionState> {
  const user = await currentUser();
  if (!user) return { error: "Sign in to send a booking request." };
  const consultationId = String(fd.get("consultationId") ?? "") || null;
  let apptId: string;
  try {
    const res = createBooking({
      customerUserId: user.id,
      locationId: String(fd.get("locationId") ?? ""),
      serviceId: String(fd.get("serviceId") ?? ""),
      staffId: String(fd.get("staffId") ?? "") || null,
      startIso: String(fd.get("startIso") ?? ""),
      idempotencyKey: String(fd.get("idem") ?? ""),
      note: String(fd.get("note") ?? ""),
      consultationId,
    });
    apptId = res.appointmentId;
  } catch (e) {
    if (e instanceof BookingError) return { error: e.message };
    throw e;
  }
  revalidatePath("/me");
  redirect(`/me/bookings/${apptId}?new=1`);
}

export async function cancelMyBooking(_: ActionState, fd: FormData): Promise<ActionState> {
  const user = await currentUser();
  if (!user) return { error: "Sign in again to continue." };
  const apptId = String(fd.get("id") ?? "");
  try {
    transitionAppointment(apptId, "cancelled", { userId: user.id, role: "customer", staffId: null }, String(fd.get("reason") ?? "") || undefined);
  } catch (e) {
    if (e instanceof BookingError) return { error: e.message };
    throw e;
  }
  revalidatePath("/me");
  revalidatePath(`/me/bookings/${apptId}`);
  return { ok: "Booking cancelled. The shop has been notified." };
}

export async function leaveReview(_: ActionState, fd: FormData): Promise<ActionState> {
  const user = await currentUser();
  if (!user) return { error: "Sign in again to continue." };
  const apptId = String(fd.get("id") ?? "");
  const rating = Number(fd.get("rating"));
  const body = String(fd.get("body") ?? "").trim().slice(0, 1000);
  if (!(rating >= 1 && rating <= 5)) return { error: "Choose a rating from 1 to 5." };
  const a = get<{ org_id: string; customer_user_id: string; status: string }>(
    `SELECT org_id, customer_user_id, status FROM appointments WHERE id = ?`,
    apptId,
  );
  // Only completed visits can be reviewed (fake-review control, V4 §30).
  if (!a || a.customer_user_id !== user.id || a.status !== "completed") return { error: "You can review only visits you completed." };
  if (get(`SELECT 1 FROM reviews WHERE appointment_id = ?`, apptId)) return { error: "You’ve already reviewed this visit." };
  const rid = id("rev");
  run(
    `INSERT INTO reviews (id, appointment_id, org_id, user_id, rating, body, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)`,
    rid,
    apptId,
    a.org_id,
    user.id,
    rating,
    body,
    nowIso(),
  );
  audit({ actor: user.id, orgId: a.org_id, action: "review.created", resourceType: "review", resourceId: rid });
  revalidatePath(`/me/bookings/${apptId}`);
  return { ok: "Thanks — your review is published." };
}

export async function rescheduleMyBooking(_: ActionState, fd: FormData): Promise<ActionState> {
  const user = await currentUser();
  if (!user) return { error: "Sign in again to continue." };
  const apptId = String(fd.get("id") ?? "");
  const startIso = String(fd.get("startIso") ?? "");
  if (!startIso) return { error: "Pick a new time." };
  try {
    rescheduleAppointment(apptId, { startIso, staffId: String(fd.get("staffId") ?? "") || null }, { userId: user.id, role: "customer", staffId: null });
  } catch (e) {
    if (e instanceof BookingError) return { error: e.message };
    throw e;
  }
  revalidatePath("/me");
  redirect(`/me/bookings/${apptId}?moved=1`);
}
