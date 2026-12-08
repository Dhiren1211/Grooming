import "server-only";
import { id, nowIso, run } from "./db";

/** Append-only audit trail for sensitive actions (V4 §27). Never log secrets or photo content. */
export function audit(e: {
  actor: string | null;
  orgId: string | null;
  action: string;
  resourceType: string;
  resourceId: string;
  reason?: string | null;
  data?: Record<string, unknown>;
}) {
  run(
    `INSERT INTO audit_events (id, actor_user_id, org_id, action, resource_type, resource_id, reason, data, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    id("aud"),
    e.actor,
    e.orgId,
    e.action,
    e.resourceType,
    e.resourceId,
    e.reason ?? null,
    e.data ? JSON.stringify(e.data) : null,
    nowIso(),
  );
}

/** Idempotent in-app notification; dedupe key prevents duplicates (V4 §23). */
export function notify(userId: string | null, kind: string, body: string, dedupeKey: string, href?: string) {
  if (!userId) return;
  run(
    `INSERT OR IGNORE INTO notifications (id, user_id, kind, body, href, dedupe_key, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)`,
    id("ntf"),
    userId,
    kind,
    body,
    href ?? null,
    dedupeKey,
    nowIso(),
  );
}
