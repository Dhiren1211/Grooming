import "server-only";
import { redirect } from "next/navigation";
import { get } from "./db";
import { currentUser, membershipsOf, type Role, type SessionUser } from "./auth";

/**
 * Role/permission matrix (V4 §4). Enforced server-side on every read and
 * mutation; hiding UI is not security.
 */
export type Permission =
  | "dashboard.view"
  | "calendar.view"
  | "bookings.manage"
  | "queue.manage"
  | "services.manage"
  | "staff.view"
  | "staff.manage"
  | "blocks.manage"
  | "integrations.manage"
  | "audit.view"
  | "consultations.view"
  | "customers.view"
  | "inbox.manage"
  | "reviews.manage"
  | "payments.manage"
  | "payments.refund"
  | "analytics.view"
  | "marketing.manage"
  | "portfolio.manage"
  | "settings.manage"
  | "billing.manage"
  | "inventory.manage"
  | "support.manage"
  | "waitlist.manage";

const ALL: Permission[] = [
  "dashboard.view", "calendar.view", "bookings.manage", "queue.manage", "services.manage", "staff.view", "staff.manage",
  "blocks.manage", "integrations.manage", "audit.view", "consultations.view", "customers.view", "inbox.manage",
  "reviews.manage", "payments.manage", "payments.refund", "analytics.view", "marketing.manage", "portfolio.manage",
  "settings.manage", "billing.manage", "inventory.manage", "support.manage", "waitlist.manage",
];

/** Blueprint Appendix B: owner has everything; managers run the floor but not billing or roles. */
const MATRIX: Record<Role, Permission[]> = {
  owner: ALL,
  manager: ALL.filter((p) => p !== "staff.manage" && p !== "billing.manage"),
  reception: [
    "dashboard.view", "calendar.view", "bookings.manage", "queue.manage", "blocks.manage", "staff.view", "customers.view",
    "inbox.manage", "payments.manage", "waitlist.manage", "support.manage",
  ],
  barber: ["dashboard.view", "calendar.view", "queue.manage", "consultations.view", "customers.view", "inbox.manage", "portfolio.manage"],
};

export function can(role: Role, p: Permission): boolean {
  return MATRIX[role].includes(p);
}

export type Workspace = {
  user: SessionUser;
  orgId: string;
  orgName: string;
  orgSlug: string;
  role: Role;
  /** Staff row of the signed-in user in this org, if they perform services. */
  staffId: string | null;
  locationId: string;
  timezone: string;
  currency: string;
};

/** Resolves the active workspace and checks a permission, or redirects. */
export async function requireWorkspace(p: Permission = "dashboard.view"): Promise<Workspace> {
  const user = await currentUser();
  if (!user) redirect("/login?next=/studio");
  const ms = membershipsOf(user.id);
  if (ms.length === 0) redirect("/me");
  const m = ms.find((x) => x.org_id === user.activeOrgId) ?? ms[0];
  if (!can(m.role, p)) redirect("/studio?denied=1");
  const loc = get<{ id: string; timezone: string; currency: string }>(
    `SELECT id, timezone, currency FROM locations WHERE org_id = ? AND active = 1 ORDER BY rowid LIMIT 1`,
    m.org_id,
  );
  if (!loc) redirect("/me");
  const staff = get<{ id: string }>(
    `SELECT id FROM staff WHERE org_id = ? AND user_id = ? AND active = 1`,
    m.org_id,
    user.id,
  );
  return {
    user,
    orgId: m.org_id,
    orgName: m.org_name,
    orgSlug: m.org_slug,
    role: m.role,
    staffId: staff?.id ?? null,
    locationId: loc.id,
    timezone: loc.timezone,
    currency: loc.currency,
  };
}

/** Same as requireWorkspace but throws instead of redirecting — for server actions. */
export async function workspaceOrThrow(p: Permission): Promise<Workspace> {
  const user = await currentUser();
  if (!user) throw new Error("Sign in to continue.");
  const ms = membershipsOf(user.id);
  const m = ms.find((x) => x.org_id === user.activeOrgId) ?? ms[0];
  if (!m || !can(m.role, p)) throw new Error("You don’t have permission for this action.");
  const loc = get<{ id: string; timezone: string; currency: string }>(
    `SELECT id, timezone, currency FROM locations WHERE org_id = ? AND active = 1 ORDER BY rowid LIMIT 1`,
    m.org_id,
  )!;
  const staff = get<{ id: string }>(
    `SELECT id FROM staff WHERE org_id = ? AND user_id = ? AND active = 1`,
    m.org_id,
    user.id,
  );
  return {
    user,
    orgId: m.org_id,
    orgName: m.org_name,
    orgSlug: m.org_slug,
    role: m.role,
    staffId: staff?.id ?? null,
    locationId: loc.id,
    timezone: loc.timezone,
    currency: loc.currency,
  };
}
