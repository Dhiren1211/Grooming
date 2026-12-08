import { currentUser, membershipsOf } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { get } from "@/lib/db";
import { readMedia } from "@/lib/media";
import { audit } from "@/lib/audit";

/**
 * Authorised media access. Allowed for: the owner; staff with
 * consultations.view in the org a consultation was explicitly shared with;
 * staff of the location that captured a walk-in photo.
 */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const user = await currentUser();
  if (!user) return new Response("Not found", { status: 404 });

  const m = get<{ owner_user_id: string | null }>(`SELECT owner_user_id FROM media WHERE id = ? AND deleted_at IS NULL`, id);
  if (!m) return new Response("Not found", { status: 404 });

  let allowed = m.owner_user_id === user.id;
  let viaOrg: string | null = null;
  if (!allowed) {
    const c = get<{ shared_org_id: string | null; walkin_org: string | null }>(
      `SELECT c.shared_org_id,
              (SELECT l.org_id FROM queue_tickets t JOIN locations l ON l.id = t.location_id WHERE t.consultation_id = c.id LIMIT 1) AS walkin_org
       FROM consultations c WHERE c.photo_media_id = ? AND c.deleted_at IS NULL`,
      id,
    );
    const orgs = membershipsOf(user.id).filter((x) => can(x.role, "consultations.view"));
    const match = orgs.find((o) => o.org_id === c?.shared_org_id || o.org_id === c?.walkin_org);
    if (match) {
      allowed = true;
      viaOrg = match.org_id;
    }
  }
  if (!allowed) return new Response("Not found", { status: 404 });

  const file = readMedia(id);
  if (!file) return new Response("Not found", { status: 404 });
  if (viaOrg) audit({ actor: user.id, orgId: viaOrg, action: "media.viewed", resourceType: "media", resourceId: id });

  return new Response(new Uint8Array(file.bytes), {
    headers: {
      "Content-Type": file.mime,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Disposition": "inline",
    },
  });
}
