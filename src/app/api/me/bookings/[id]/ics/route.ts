import { currentUser } from "@/lib/auth";
import { get } from "@/lib/db";

/** iCalendar file for one of the signed-in customer's bookings ("Add to calendar"). */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const user = await currentUser();
  if (!user) return new Response("Sign in first", { status: 401 });
  const a = get<{ id: string; customer_user_id: string; start_at: string; end_at: string; status: string; service: string; shop: string; address: string; staff: string }>(
    `SELECT a.id, a.customer_user_id, a.start_at, a.end_at, a.status, sv.name AS service, o.name AS shop, l.address, st.display_name AS staff
     FROM appointments a JOIN services sv ON sv.id = a.service_id JOIN organizations o ON o.id = a.org_id
     JOIN locations l ON l.id = a.location_id JOIN staff st ON st.id = a.staff_id WHERE a.id = ?`,
    id,
  );
  if (!a || a.customer_user_id !== user.id) return new Response("Not found", { status: 404 });
  const stamp = (iso: string) => iso.replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const esc = (t: string) => t.replace(/\\/g, "\\\\").replace(/[,;]/g, (m) => `\\${m}`).replace(/\n/g, "\\n");
  const body = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Tonsor//Booking//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${a.id}@tonsor`,
    `DTSTAMP:${stamp(new Date().toISOString())}`,
    `DTSTART:${stamp(a.start_at)}`,
    `DTEND:${stamp(a.end_at)}`,
    `SUMMARY:${esc(`${a.service} at ${a.shop}`)}`,
    `LOCATION:${esc(a.address)}`,
    `DESCRIPTION:${esc(`With ${a.staff}. Pay at the shop.`)}`,
    `STATUS:${a.status === "cancelled" || a.status === "declined" ? "CANCELLED" : a.status === "pending" ? "TENTATIVE" : "CONFIRMED"}`,
    "BEGIN:VALARM",
    "TRIGGER:-PT2H",
    "ACTION:DISPLAY",
    `DESCRIPTION:${esc(`${a.service} at ${a.shop}`)}`,
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");
  return new Response(body, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `attachment; filename="booking-${a.id.slice(4, 12)}.ics"`,
      "Cache-Control": "private, no-store",
    },
  });
}
