import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createHash, randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import { all, get, nowIso, run } from "./db";

const COOKIE = "gg_session";
const SESSION_DAYS = 14;

export type Role = "owner" | "manager" | "reception" | "barber";

export type SessionUser = {
  id: string;
  email: string;
  name: string;
  isPlatformAdmin: boolean;
  activeOrgId: string | null;
};

export type Membership = { org_id: string; role: Role; org_name: string; org_slug: string };

const hashToken = (t: string) => createHash("sha256").update(t).digest("hex");

export async function hashPassword(pw: string) {
  return bcrypt.hash(pw, 10);
}

export async function verifyPassword(pw: string, hash: string) {
  return bcrypt.compare(pw, hash);
}

export async function createSession(userId: string) {
  const token = randomBytes(32).toString("base64url");
  const expires = new Date(Date.now() + SESSION_DAYS * 864e5);
  const firstOrg = get<{ org_id: string }>(
    `SELECT org_id FROM memberships WHERE user_id = ? AND status = 'active' ORDER BY created_at LIMIT 1`,
    userId,
  );
  run(
    `INSERT INTO sessions (token_hash, user_id, active_org_id, expires_at, created_at) VALUES (?, ?, ?, ?, ?)`,
    hashToken(token),
    userId,
    firstOrg?.org_id ?? null,
    expires.toISOString(),
    nowIso(),
  );
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires,
  });
}

export async function destroySession() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) run(`DELETE FROM sessions WHERE token_hash = ?`, hashToken(token));
  jar.delete(COOKIE);
}

async function sessionRow() {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  const row = get<{
    token_hash: string;
    user_id: string;
    active_org_id: string | null;
    expires_at: string;
    email: string;
    name: string;
    is_platform_admin: number;
  }>(
    `SELECT s.token_hash, s.user_id, s.active_org_id, s.expires_at, u.email, u.name, u.is_platform_admin
     FROM sessions s JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = ? AND u.deleted_at IS NULL`,
    hashToken(token),
  );
  if (!row || row.expires_at < nowIso()) return null;
  return row;
}

export async function currentUser(): Promise<SessionUser | null> {
  const row = await sessionRow();
  if (!row) return null;
  return {
    id: row.user_id,
    email: row.email,
    name: row.name,
    isPlatformAdmin: row.is_platform_admin === 1,
    activeOrgId: row.active_org_id,
  };
}

export async function requireUser(next?: string): Promise<SessionUser> {
  const u = await currentUser();
  if (!u) redirect(`/login${next ? `?next=${encodeURIComponent(next)}` : ""}`);
  return u;
}

export function membershipsOf(userId: string): Membership[] {
  return all<Membership>(
    `SELECT m.org_id, m.role, o.name AS org_name, o.slug AS org_slug
     FROM memberships m JOIN organizations o ON o.id = m.org_id
     WHERE m.user_id = ? AND m.status = 'active' ORDER BY o.name`,
    userId,
  );
}

export async function setActiveOrg(orgId: string) {
  const row = await sessionRow();
  if (!row) return;
  run(`UPDATE sessions SET active_org_id = ? WHERE token_hash = ?`, orgId, row.token_hash);
}
