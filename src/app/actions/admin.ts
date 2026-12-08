"use server";

import { revalidatePath } from "next/cache";
import { currentUser } from "@/lib/auth";
import { get, nowIso, run, tx } from "@/lib/db";
import { audit, notify } from "@/lib/audit";
import type { ActionState } from "@/components/action-form";

/** Platform trust & support (V4 §30, §38). Every decision needs a reason and is audited. */
async function adminOrThrow() {
  const u = await currentUser();
  if (!u?.isPlatformAdmin) throw new Error("Platform admins only.");
  return u;
}
const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();

export async function setVerified(_: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const u = await adminOrThrow();
    const org = get<{ id: string; name: string }>(`SELECT id, name FROM organizations WHERE id = ?`, str(fd, "org"));
    if (!org) return { error: "Shop not found." };
    const on = str(fd, "on") === "1" ? 1 : 0;
    const reason = str(fd, "reason");
    if (reason.length < 4) return { error: "Note what you checked (e.g. business registration seen)." };
    tx(() => {
      run(`UPDATE organizations SET verified = ? WHERE id = ?`, on, org.id);
      run(`UPDATE support_cases SET status = 'resolved', resolution = ?, updated_at = ? WHERE org_id = ? AND kind = 'report_profile' AND subject = 'Verification requested' AND status <> 'resolved'`, reason, nowIso(), org.id);
      audit({ actor: u.id, orgId: org.id, action: on ? "trust.verified" : "trust.unverified", resourceType: "organization", resourceId: org.id, reason });
      const owner = get<{ user_id: string }>(`SELECT user_id FROM memberships WHERE org_id = ? AND role = 'owner' AND status = 'active' LIMIT 1`, org.id);
      notify(owner?.user_id ?? null, "trust", on ? `${org.name} now shows the verified badge.` : `${org.name}'s verified badge was removed: ${reason}`, `verify:${org.id}:${on}:${Date.now()}`, "/studio/settings");
    });
    revalidatePath("/admin");
    return { ok: on ? `${org.name} verified.` : `${org.name} unverified.` };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Failed." };
  }
}

export async function moderateReview(_: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const u = await adminOrThrow();
    const r = get<{ id: string; org_id: string; user_id: string }>(`SELECT id, org_id, user_id FROM reviews WHERE id = ?`, str(fd, "id"));
    if (!r) return { error: "Review not found." };
    const decision = str(fd, "decision") === "remove" ? "removed" : "published";
    const reason = str(fd, "reason");
    if (reason.length < 4) return { error: "Give the reason — both sides are told." };
    tx(() => {
      run(`UPDATE reviews SET status = ? WHERE id = ?`, decision, r.id);
      run(`UPDATE support_cases SET status = 'resolved', resolution = ?, updated_at = ? WHERE resource_ref = ? AND status <> 'resolved'`, `${decision}: ${reason}`, nowIso(), `review:${r.id}`);
      audit({ actor: u.id, orgId: r.org_id, action: `trust.review_${decision}`, resourceType: "review", resourceId: r.id, reason });
      notify(r.user_id, "trust", decision === "removed" ? `Your review was removed after a report: ${reason}` : "A report on your review was looked at; it stays published.", `mod:${r.id}:${decision}`);
    });
    revalidatePath("/admin");
    return { ok: decision === "removed" ? "Review removed." : "Review kept." };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Failed." };
  }
}

export async function resolveCase(_: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const u = await adminOrThrow();
    const c = get<{ id: string; user_id: string | null; org_id: string | null; subject: string }>(`SELECT id, user_id, org_id, subject FROM support_cases WHERE id = ?`, str(fd, "id"));
    if (!c) return { error: "Case not found." };
    const status = str(fd, "status") === "in_progress" ? "in_progress" : "resolved";
    const note = str(fd, "note");
    if (status === "resolved" && note.length < 4) return { error: "Write the resolution the customer or shop will see." };
    run(`UPDATE support_cases SET status = ?, resolution = COALESCE(NULLIF(?, ''), resolution), updated_at = ? WHERE id = ?`, status, note, nowIso(), c.id);
    audit({ actor: u.id, orgId: c.org_id, action: `support.${status}`, resourceType: "support_case", resourceId: c.id, reason: note || null });
    if (status === "resolved") notify(c.user_id, "support", `Support case “${c.subject}” resolved: ${note}`, `case:${c.id}:resolved`);
    revalidatePath("/admin");
    return { ok: status === "resolved" ? "Resolved." : "Marked in progress." };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Failed." };
  }
}
