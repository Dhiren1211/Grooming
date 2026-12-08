import type { Metadata } from "next";
import { Card, EmptyState, PageHeader } from "@/components/ui";
import { requireWorkspace } from "@/lib/permissions";
import { all } from "@/lib/db";
import { formatDateTime } from "@/lib/time";

export const metadata: Metadata = { title: "Studio · Activity log" };

export default async function AuditPage() {
  const ws = await requireWorkspace("audit.view");
  const rows = all<{ id: string; action: string; resource_type: string; reason: string | null; created_at: string; actor: string | null }>(
    `SELECT e.id, e.action, e.resource_type, e.reason, e.created_at, u.name AS actor FROM audit_events e LEFT JOIN users u ON u.id = e.actor_user_id
     WHERE e.org_id = ? ORDER BY e.created_at DESC LIMIT 200`,
    ws.orgId,
  );
  return (
    <>
      <PageHeader title="Activity log" description="Every booking decision, override, price change, access change and photo view in this workspace." />
      {rows.length === 0 ? (
        <EmptyState title="No activity yet" />
      ) : (
        <Card className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-line text-[13px] font-medium text-ink-muted">
              <tr><th scope="col" className="px-4 py-3 font-semibold">When</th><th scope="col" className="px-4 py-3 font-semibold">Who</th><th scope="col" className="px-4 py-3 font-semibold">What</th><th scope="col" className="px-4 py-3 font-semibold">Reason</th></tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((r) => (
                <tr key={r.id}>
                  <td className="tabular whitespace-nowrap px-4 py-2.5 text-ink-muted">{formatDateTime(r.created_at, ws.timezone)}</td>
                  <td className="px-4 py-2.5">{r.actor ?? "System"}</td>
                  <td className="px-4 py-2.5 font-mono text-[13px]">{r.action}</td>
                  <td className="px-4 py-2.5 text-ink-muted">{r.reason ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </>
  );
}
