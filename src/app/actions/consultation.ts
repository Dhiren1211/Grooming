"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { currentUser } from "@/lib/auth";
import { get, id, nowIso, run } from "@/lib/db";
import { audit } from "@/lib/audit";
import { generateConsultation } from "@/lib/consultation";
import { parseConsultationForm } from "@/lib/consultation-form";
import { MediaError, deleteMedia, savePhoto } from "@/lib/media";
import type { ActionState } from "@/components/action-form";

// Per-user generation cooldown (V4 §12 rate limit / cost cap).
const lastRun = new Map<string, number>();
const COOLDOWN_MS = 10_000;

export async function createConsultation(_: ActionState, fd: FormData): Promise<ActionState> {
  const user = await currentUser();
  if (!user) return { error: "Sign in to save your consultation." };
  const parsed = parseConsultationForm(fd);
  if (!parsed.success) return { error: "Choose what the haircut is for, then try again." };

  const last = lastRun.get(user.id) ?? 0;
  if (Date.now() - last < COOLDOWN_MS) return { error: "One moment — wait a few seconds before generating again." };
  lastRun.set(user.id, Date.now());

  const photo = fd.get("photo");
  const hasPhoto = photo instanceof File && photo.size > 0;
  const consent = fd.get("consentPhoto") === "on";
  if (hasPhoto && !consent) return { error: "Tick the photo consent box, or remove the photo to continue without one." };

  let mediaId: string | null = null;
  try {
    if (hasPhoto) mediaId = await savePhoto(photo, user.id, "standard");
  } catch (e) {
    if (e instanceof MediaError) return { error: e.message };
    throw e;
  }

  const { result, source } = await generateConsultation(parsed.data);
  const cid = id("con");
  const d = parsed.data;
  run(
    `INSERT INTO consultations (id, customer_user_id, created_by_user_id, context, purpose, desired_impression, current_length, desired_length,
       maintenance, styling_minutes, beard, rules_text, notes, photo_media_id, consent_photo, result_json, ai_source, created_at)
     VALUES (?, ?, ?, 'online', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    cid,
    user.id,
    user.id,
    d.purpose,
    d.desiredImpression,
    d.currentLength,
    d.desiredLength,
    d.maintenance,
    d.stylingMinutes,
    d.beard,
    d.rulesText,
    d.notes,
    mediaId,
    consent ? 1 : 0,
    JSON.stringify(result),
    source,
    nowIso(),
  );
  if (mediaId) {
    run(
      `INSERT INTO consent_records (id, user_id, subject_ref, purpose, granted, policy_version, created_at) VALUES (?, ?, ?, 'consultation_photo', 1, '2026-11', ?)`,
      id("cns"),
      user.id,
      cid,
      nowIso(),
    );
  }
  audit({ actor: user.id, orgId: null, action: "consultation.created", resourceType: "consultation", resourceId: cid, data: { ai_source: source, photo: Boolean(mediaId) } });
  const shop = String(fd.get("shop") ?? "");
  redirect(`/consult/${cid}${shop ? `?shop=${encodeURIComponent(shop)}` : ""}`);
}

async function ownConsultation(consultationId: string) {
  const user = await currentUser();
  if (!user) throw new Error("Sign in again to continue.");
  const c = get<{ id: string; customer_user_id: string; photo_media_id: string | null; shared_org_id: string | null }>(
    `SELECT id, customer_user_id, photo_media_id, shared_org_id FROM consultations WHERE id = ? AND deleted_at IS NULL`,
    consultationId,
  );
  if (!c || c.customer_user_id !== user.id) throw new Error("Consultation not found.");
  return { user, c };
}

/** Stop future sharing with the shop (V4 §12 "Withdraw"). */
export async function withdrawShare(fd: FormData) {
  const { user, c } = await ownConsultation(String(fd.get("id")));
  run(`UPDATE consultations SET shared_org_id = NULL, shared_at = NULL WHERE id = ?`, c.id);
  run(
    `INSERT INTO consent_records (id, user_id, subject_ref, purpose, granted, policy_version, created_at) VALUES (?, ?, ?, 'consultation_share', 0, '2026-11', ?)`,
    id("cns"),
    user.id,
    c.id,
    nowIso(),
  );
  audit({ actor: user.id, orgId: c.shared_org_id, action: "consultation.share_withdrawn", resourceType: "consultation", resourceId: c.id });
  revalidatePath(`/consult/${c.id}`);
}

export async function removePhoto(fd: FormData) {
  const { user, c } = await ownConsultation(String(fd.get("id")));
  if (c.photo_media_id) deleteMedia(c.photo_media_id);
  run(`UPDATE consultations SET photo_media_id = NULL, consent_photo = 0 WHERE id = ?`, c.id);
  audit({ actor: user.id, orgId: null, action: "consultation.photo_deleted", resourceType: "consultation", resourceId: c.id });
  revalidatePath(`/consult/${c.id}`);
}

export async function deleteConsultation(fd: FormData) {
  const { user, c } = await ownConsultation(String(fd.get("id")));
  if (c.photo_media_id) deleteMedia(c.photo_media_id);
  run(
    `UPDATE consultations SET deleted_at = ?, photo_media_id = NULL, result_json = NULL, notes = '', rules_text = '', desired_impression = '', shared_org_id = NULL WHERE id = ?`,
    nowIso(),
    c.id,
  );
  audit({ actor: user.id, orgId: null, action: "consultation.deleted", resourceType: "consultation", resourceId: c.id });
  redirect("/me?deleted=consultation");
}
