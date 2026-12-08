"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { createSession, currentUser, destroySession, hashPassword, membershipsOf, setActiveOrg, verifyPassword } from "@/lib/auth";
import { get, id, nowIso, run } from "@/lib/db";
import { audit } from "@/lib/audit";
import type { ActionState } from "@/components/action-form";

function safeNext(next: FormDataEntryValue | null): string {
  const n = typeof next === "string" ? next : "";
  // Only allow same-site relative paths (open-redirect guard).
  return n.startsWith("/") && !n.startsWith("//") ? n : "/me";
}

// Simple in-memory throttle for sign-in attempts (per email).
const attempts = new Map<string, { n: number; until: number }>();

export async function signIn(_: ActionState, fd: FormData): Promise<ActionState> {
  const email = String(fd.get("email") ?? "").trim().toLowerCase();
  const password = String(fd.get("password") ?? "");
  const a = attempts.get(email);
  if (a && a.until > Date.now()) return { error: "Too many attempts. Wait a minute and try again." };

  const user = get<{ id: string; password_hash: string }>(
    `SELECT id, password_hash FROM users WHERE email = ? AND deleted_at IS NULL`,
    email,
  );
  if (!user || !(await verifyPassword(password, user.password_hash))) {
    const n = (a?.n ?? 0) + 1;
    attempts.set(email, { n, until: n >= 5 ? Date.now() + 60_000 : 0 });
    return { error: "That email and password don’t match. Check both and try again." };
  }
  attempts.delete(email);
  await createSession(user.id);
  const next = safeNext(fd.get("next"));
  redirect(next === "/me" && membershipsOf(user.id).length ? "/studio" : next);
}

const RegisterSchema = z.object({
  name: z.string().trim().min(1, "Enter your name.").max(80),
  email: z.string().trim().toLowerCase().email("Enter a valid email, like name@example.com."),
  password: z.string().min(8, "Use at least 8 characters for your password.").max(200),
});

export async function register(_: ActionState, fd: FormData): Promise<ActionState> {
  const parsed = RegisterSchema.safeParse({ name: fd.get("name"), email: fd.get("email"), password: fd.get("password") });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  if (fd.get("terms") !== "on") return { error: "Accept the terms and privacy notice to create an account." };
  const exists = get(`SELECT 1 FROM users WHERE email = ?`, parsed.data.email);
  if (exists) return { error: "An account with this email already exists. Sign in instead." };
  const uid = id("usr");
  run(
    `INSERT INTO users (id, email, password_hash, name, created_at) VALUES (?, ?, ?, ?, ?)`,
    uid,
    parsed.data.email,
    await hashPassword(parsed.data.password),
    parsed.data.name,
    nowIso(),
  );
  run(
    `INSERT INTO consent_records (id, user_id, purpose, granted, policy_version, created_at) VALUES (?, ?, 'terms_privacy', 1, '2026-11', ?)`,
    id("con"),
    uid,
    nowIso(),
  );
  if (fd.get("marketing") === "on") {
    run(
      `INSERT INTO consent_records (id, user_id, purpose, granted, policy_version, created_at) VALUES (?, ?, 'marketing', 1, '2026-11', ?)`,
      id("con"),
      uid,
      nowIso(),
    );
  }
  audit({ actor: uid, orgId: null, action: "user.registered", resourceType: "user", resourceId: uid });
  await createSession(uid);
  redirect(safeNext(fd.get("next")));
}

export async function signOut() {
  await destroySession();
  redirect("/");
}

export async function switchWorkspace(fd: FormData) {
  const user = await currentUser();
  if (!user) redirect("/login");
  const orgId = String(fd.get("orgId") ?? "");
  if (!membershipsOf(user.id).some((m) => m.org_id === orgId)) throw new Error("Not a member of that workspace.");
  await setActiveOrg(orgId);
  redirect("/studio");
}
