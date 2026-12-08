"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { currentUser, setActiveOrg } from "@/lib/auth";
import { get, id, nowIso, run, tx } from "@/lib/db";
import { audit, notify } from "@/lib/audit";
import { detectLang, translate } from "@/lib/inbox";
import { isValidYmd, todayInZone } from "@/lib/time";
import { MARKET } from "@/lib/market";
import type { ActionState } from "@/components/action-form";

const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();

async function userOrThrow() {
  const u = await currentUser();
  if (!u) throw new Error("Sign in to continue.");
  return u;
}

/** A customer writes to a shop. Their message is kept as written; staff see a translation beside it. */
export async function sendCustomerMessage(_: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const u = await userOrThrow();
    const org = get<{ id: string; name: string; accepts_messages: number }>(`SELECT id, name, accepts_messages FROM organizations WHERE slug = ? AND active = 1`, str(fd, "shop"));
    if (!org) return { error: "Shop not found." };
    if (!org.accepts_messages) return { error: "This shop isn’t taking messages right now. Book online or call in." };
    const body = str(fd, "body");
    if (body.length < 2) return { error: "Write a message first." };
    if (body.length > 2000) return { error: "Keep messages under 2,000 characters." };
    const lang = detectLang(body);
    // Shops read in Korean or English in the pilot; translate anything else to English, original kept.
    const translation = lang === "en" || lang === "ko" ? null : await translate(body, lang, "en");
    const now = nowIso();
    let convId = "";
    tx(() => {
      const existing = get<{ id: string }>(`SELECT id FROM conversations WHERE org_id = ? AND customer_user_id = ? AND channel = 'web'`, org.id, u.id);
      convId = existing?.id ?? id("cnv");
      if (!existing) run(`INSERT INTO conversations (id, org_id, customer_user_id, last_message_at, created_at) VALUES (?, ?, ?, ?, ?)`, convId, org.id, u.id, now, now);
      run(
        `INSERT INTO messages (id, conversation_id, sender_user_id, side, body, lang, translation, translation_lang, created_at) VALUES (?, ?, ?, 'customer', ?, ?, ?, ?, ?)`,
        id("msg"), convId, u.id, body, lang, translation, translation ? "en" : null, now,
      );
      run(`UPDATE conversations SET last_message_at = ?, shop_unread = shop_unread + 1, customer_unread = 0, status = 'open' WHERE id = ?`, now, convId);
    });
    revalidatePath(`/me/messages/${convId}`);
    revalidatePath(`/me/messages`);
    return { ok: "Sent. The shop sees it in their inbox." };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Couldn’t send." };
  }
}

export async function joinWaitlist(_: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const u = await userOrThrow();
    const org = get<{ id: string; name: string }>(`SELECT id, name FROM organizations WHERE slug = ? AND active = 1`, str(fd, "shop"));
    if (!org) return { error: "Shop not found." };
    const svc = get<{ id: string }>(`SELECT id FROM services WHERE id = ? AND org_id = ? AND active = 1`, str(fd, "service"), org.id);
    if (!svc) return { error: "Pick a service." };
    const day = str(fd, "day");
    if (!isValidYmd(day) || day < todayInZone(MARKET.timezone)) return { error: "Pick today or a later day." };
    if (get(`SELECT 1 FROM waitlist WHERE org_id = ? AND customer_user_id = ? AND day = ? AND status IN ('waiting','offered')`, org.id, u.id, day)) return { error: "You’re already on the waitlist for that day." };
    const wid = id("wl");
    run(`INSERT INTO waitlist (id, org_id, customer_user_id, service_id, day, note, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)`, wid, org.id, u.id, svc.id, day, str(fd, "note").slice(0, 200), nowIso());
    return { ok: `You’re on ${org.name}’s waitlist. If a time opens up, you’ll get an offer here that lasts 2 hours.` };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Couldn’t join." };
  }
}

export async function openCustomerCase(_: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const u = await userOrThrow();
    const kind = str(fd, "kind");
    if (!["booking", "billing", "privacy", "report_profile", "report_review", "other"].includes(kind)) return { error: "Pick a topic." };
    const subject = str(fd, "subject").slice(0, 120);
    if (subject.length < 4) return { error: "Add a short subject." };
    const shop = str(fd, "shop");
    const org = shop ? get<{ id: string }>(`SELECT id FROM organizations WHERE slug = ?`, shop) : null;
    run(
      `INSERT INTO support_cases (id, org_id, user_id, kind, subject, body, resource_ref, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, 'open', ?, ?)`,
      id("sup"), org?.id ?? null, u.id, kind, subject, str(fd, "body").slice(0, 2000), str(fd, "ref").slice(0, 80) || null, nowIso(), nowIso(),
    );
    return { ok: "Thanks — a person on the trust and support team will look at it. Replies appear in your notifications." };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Couldn’t send." };
  }
}

export async function acceptInvitation(fd: FormData) {
  const u = await currentUser();
  if (!u) redirect("/login?next=/me");
  const inv = get<{ id: string; org_id: string; role: string; email: string }>(`SELECT id, org_id, role, email FROM invitations WHERE id = ? AND status = 'pending'`, String(fd.get("id") ?? ""));
  if (!inv || inv.email !== u.email.toLowerCase()) redirect("/me");
  tx(() => {
    const m = get<{ id: string }>(`SELECT id FROM memberships WHERE user_id = ? AND org_id = ?`, u.id, inv.org_id);
    if (m) run(`UPDATE memberships SET role = ?, status = 'active' WHERE id = ?`, inv.role, m.id);
    else run(`INSERT INTO memberships (id, user_id, org_id, role, created_at) VALUES (?, ?, ?, ?, ?)`, id("mem"), u.id, inv.org_id, inv.role, nowIso());
    if (inv.role === "barber" && !get(`SELECT 1 FROM staff WHERE org_id = ? AND user_id = ?`, inv.org_id, u.id)) {
      const loc = get<{ id: string }>(`SELECT id FROM locations WHERE org_id = ? ORDER BY rowid LIMIT 1`, inv.org_id)!;
      run(`INSERT INTO staff (id, org_id, location_id, user_id, display_name, title, languages) VALUES (?, ?, ?, ?, ?, 'Barber', 'ko,en')`, id("stf"), inv.org_id, loc.id, u.id, u.name);
    }
    run(`UPDATE invitations SET status = 'accepted' WHERE id = ?`, inv.id);
    audit({ actor: u.id, orgId: inv.org_id, action: "staff.invitation_accepted", resourceType: "invitation", resourceId: inv.id });
    const owner = get<{ user_id: string }>(`SELECT user_id FROM memberships WHERE org_id = ? AND role = 'owner' LIMIT 1`, inv.org_id);
    notify(owner?.user_id ?? null, "team", `${u.name} joined the team as ${inv.role}.`, `invacc:${inv.id}`, "/studio/staff");
  });
  await setActiveOrg(inv.org_id);
  redirect("/studio");
}

export async function setMarketingConsent(fd: FormData) {
  const u = await currentUser();
  if (!u) redirect("/login?next=/me/privacy");
  const org = get<{ id: string; name: string }>(`SELECT id, name FROM organizations WHERE id = ?`, String(fd.get("org") ?? ""));
  if (!org) redirect("/me/privacy");
  const on = fd.get("on") === "1" ? 1 : 0;
  run(
    `INSERT INTO customer_profiles (org_id, customer_key, display_name, marketing_consent, consent_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT (org_id, customer_key) DO UPDATE SET marketing_consent = excluded.marketing_consent, consent_at = excluded.consent_at, updated_at = excluded.updated_at`,
    org.id, u.id, u.name, on, on ? nowIso() : null, nowIso(),
  );
  run(
    `INSERT INTO consent_records (id, user_id, subject_ref, purpose, granted, policy_version, created_at) VALUES (?, ?, ?, 'marketing', ?, '2026-12', ?)`,
    id("cns"), u.id, `org:${org.id}`, on, nowIso(),
  );
  revalidatePath("/me/privacy");
}
