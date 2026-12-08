import { currentUser, membershipsOf } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { all, get } from "@/lib/db";
import { audit } from "@/lib/audit";

const csv = (rows: Record<string, unknown>[]) => {
  if (rows.length === 0) return "";
  const cols = Object.keys(rows[0]);
  // Quote every cell and neutralise spreadsheet formulas (=, +, -, @) in exported text.
  const cell = (v: unknown) => {
    let s = v == null ? "" : String(v);
    if (/^[=+\-@]/.test(s)) s = `'${s}`;
    return `"${s.replace(/"/g, '""')}"`;
  };
  return [cols.join(","), ...rows.map((r) => cols.map((c) => cell(r[c])).join(","))].join("\r\n");
};

/** Shop data export (V4 §26: shops own their data). Scoped to the active workspace and audited. */
export async function GET(req: Request) {
  const user = await currentUser();
  if (!user) return new Response("Sign in", { status: 401 });
  const ms = membershipsOf(user.id);
  const m = ms.find((x) => x.org_id === user.activeOrgId) ?? ms[0];
  const type = new URL(req.url).searchParams.get("type") ?? "bookings";
  const perm = type === "payments" ? "payments.manage" : type === "customers" ? "customers.view" : "settings.manage";
  if (!m || !can(m.role, perm)) return new Response("Forbidden", { status: 403 });
  const org = m.org_id;
  let rows: Record<string, unknown>[] = [];
  if (type === "payments") {
    rows = all(`SELECT p.created_at, p.label, p.amount_minor AS amount, p.currency, p.method, p.state, p.note FROM payments p WHERE p.org_id = ? ORDER BY p.created_at`, org);
  } else if (type === "customers") {
    rows = all(
      `SELECT cp.display_name AS name, cp.preferences, cp.notes, cp.marketing_consent, cp.updated_at FROM customer_profiles cp WHERE cp.org_id = ? ORDER BY cp.display_name`,
      org,
    );
  } else if (type === "services") {
    rows = all(`SELECT name, category, duration_min, price_model, price_min, price_max, currency, active FROM services WHERE org_id = ? ORDER BY category, name`, org);
  } else {
    rows = all(
      `SELECT a.start_at, a.end_at, a.status, a.source, sv.name AS service, st.display_name AS barber, COALESCE(u.name, a.guest_label) AS customer
       FROM appointments a JOIN services sv ON sv.id = a.service_id JOIN staff st ON st.id = a.staff_id LEFT JOIN users u ON u.id = a.customer_user_id
       WHERE a.org_id = ? ORDER BY a.start_at`,
      org,
    );
  }
  audit({ actor: user.id, orgId: org, action: "data.exported", resourceType: "export", resourceId: type, data: { rows: rows.length } });
  const slug = get<{ slug: string }>(`SELECT slug FROM organizations WHERE id = ?`, org)?.slug ?? "shop";
  return new Response("\uFEFF" + csv(rows), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${slug}-${type}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
