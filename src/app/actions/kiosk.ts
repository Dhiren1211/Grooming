"use server";

import { revalidatePath } from "next/cache";
import { workspaceOrThrow } from "@/lib/permissions";
import { get } from "@/lib/db";
import { activeTickets, createTicket, waitEstimate } from "@/lib/queue";

export type KioskState = { error?: string; ticket?: { code: string; ahead: number; low: number; high: number; name: string } } | null;

/** Self check-in on the shop's own tablet: the device is signed in as staff, the customer only types a first name. */
export async function kioskJoin(_: KioskState, fd: FormData): Promise<KioskState> {
  try {
    const ws = await workspaceOrThrow("queue.manage");
    if (String(fd.get("shop")) !== ws.orgSlug) return { error: "This kiosk belongs to another shop." };
    const name = String(fd.get("name") ?? "").trim().slice(0, 30);
    if (name.length < 1) return { error: "Type your first name so we can call you." };
    const svc = get<{ id: string; duration_min: number }>(`SELECT id, duration_min FROM services WHERE id = ? AND org_id = ? AND active = 1`, String(fd.get("service") ?? ""), ws.orgId);
    if (!svc) return { error: "Pick a service." };
    const { ticketId } = createTicket({
      locationId: ws.locationId, orgId: ws.orgId, actorUserId: ws.user.id, guestLabel: `${name} (kiosk)`, serviceId: svc.id,
      staffId: null, durationMin: svc.duration_min, quoteMinor: null, consultationId: null, impactAck: null,
    });
    const tickets = activeTickets(ws.locationId);
    const t = tickets.find((x) => x.id === ticketId)!;
    const w = waitEstimate(t, tickets);
    revalidatePath("/studio/queue");
    return { ticket: { code: t.code, ahead: w.ahead, low: w.lowMin, high: w.highMin, name } };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Couldn’t join the queue. Ask at the desk." };
  }
}
