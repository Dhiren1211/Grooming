"use server";

import { redirect } from "next/navigation";
import { currentUser, destroySession } from "@/lib/auth";
import { all, get, nowIso, run, tx } from "@/lib/db";
import { audit } from "@/lib/audit";
import { deleteMedia } from "@/lib/media";
import type { ActionState } from "@/components/action-form";

export async function deleteAccount(_: ActionState, fd: FormData): Promise<ActionState> {
  const user = await currentUser();
  if (!user) return { error: "Sign in again to continue." };
  if (fd.get("confirm") !== "on") return { error: "Tick the box to confirm." };
  if (get(`SELECT 1 FROM memberships WHERE user_id = ? AND role = 'owner' AND status = 'active'`, user.id)) {
    return { error: "You own a workspace. Transfer or close it first." };
  }
  const media = all<{ id: string }>(`SELECT id FROM media WHERE owner_user_id = ? AND deleted_at IS NULL`, user.id);
  for (const m of media) deleteMedia(m.id);

  tx(() => {
    const now = nowIso();
    run(
      `UPDATE appointments SET status = 'cancelled', status_reason = 'Customer deleted account', updated_at = ?
       WHERE customer_user_id = ? AND status IN ('pending','confirmed')`,
      now,
      user.id,
    );
    run(
      `UPDATE consultations SET deleted_at = ?, result_json = NULL, notes = '', rules_text = '', desired_impression = '', photo_media_id = NULL, shared_org_id = NULL
       WHERE customer_user_id = ?`,
      now,
      user.id,
    );
    run(`UPDATE memberships SET status = 'revoked' WHERE user_id = ?`, user.id);
    run(`UPDATE staff SET user_id = NULL WHERE user_id = ?`, user.id);
    run(`DELETE FROM notifications WHERE user_id = ?`, user.id);
    run(`DELETE FROM sessions WHERE user_id = ?`, user.id);
    // Pseudonymise the account row; booking history stays for the shop's records.
    run(
      `UPDATE users SET email = ?, name = 'Deleted user', password_hash = '!', deleted_at = ? WHERE id = ?`,
      `deleted+${user.id}@invalid`,
      now,
      user.id,
    );
    audit({ actor: user.id, orgId: null, action: "user.deleted", resourceType: "user", resourceId: user.id });
  });
  await destroySession();
  redirect("/?account=deleted");
}
