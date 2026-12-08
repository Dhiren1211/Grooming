import { currentUser } from "@/lib/auth";
import { all, get } from "@/lib/db";
import { audit } from "@/lib/audit";

/** Data export (V4 §27 privacy rights). */
export async function GET() {
  const user = await currentUser();
  if (!user) return new Response("Sign in required", { status: 401 });
  const data = {
    exported_at: new Date().toISOString(),
    profile: get(`SELECT id, email, name, locale, preferred_language, created_at FROM users WHERE id = ?`, user.id),
    bookings: all(
      `SELECT a.id, o.name AS shop, a.start_at, a.end_at, a.status, a.status_reason, a.price_snapshot, a.quote_minor, a.payment_state,
              a.customer_note, a.created_at FROM appointments a JOIN organizations o ON o.id = a.org_id WHERE a.customer_user_id = ?`,
      user.id,
    ),
    consultations: all(
      `SELECT id, purpose, desired_impression, current_length, desired_length, maintenance, styling_minutes, beard, rules_text, notes,
              result_json, ai_source, photo_media_id, shared_org_id, shared_at, created_at FROM consultations
       WHERE customer_user_id = ? AND deleted_at IS NULL`,
      user.id,
    ),
    reviews: all(`SELECT id, appointment_id, rating, body, status, created_at FROM reviews WHERE user_id = ?`, user.id),
    consents: all(`SELECT purpose, granted, policy_version, subject_ref, created_at FROM consent_records WHERE user_id = ?`, user.id),
    notifications: all(`SELECT kind, body, created_at, read_at FROM notifications WHERE user_id = ?`, user.id),
  };
  audit({ actor: user.id, orgId: null, action: "user.data_exported", resourceType: "user", resourceId: user.id });
  return new Response(JSON.stringify(data, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="my-data-${new Date().toISOString().slice(0, 10)}.json"`,
      "Cache-Control": "no-store",
    },
  });
}
