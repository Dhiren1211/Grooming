import type { Metadata } from "next";
import { Badge, Card, EmptyState, PageHeader } from "@/components/ui";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { requireWorkspace } from "@/lib/permissions";
import { all, run } from "@/lib/db";
import { formatDateTime, formatYmd } from "@/lib/time";
import { offerWaitlist } from "@/app/actions/platform";

export const metadata: Metadata = { title: "Studio · Waitlist" };

const TONE = { waiting: "warn", offered: "copper", booked: "green", expired: "neutral", cancelled: "neutral" } as const;

export default async function WaitlistPage() {
  const ws = await requireWorkspace("waitlist.manage");
  // Offers past their deadline lapse; the customer can still book normally if a time is free.
  run(`UPDATE waitlist SET status = 'expired' WHERE org_id = ? AND status = 'offered' AND offered_until < ?`, ws.orgId, new Date().toISOString());
  const rows = all<{ id: string; day: string; note: string; status: keyof typeof TONE; offered_until: string | null; created_at: string; name: string; service: string }>(
    `SELECT w.id, w.day, w.note, w.status, w.offered_until, w.created_at, u.name, sv.name AS service FROM waitlist w JOIN users u ON u.id = w.customer_user_id JOIN services sv ON sv.id = w.service_id
     WHERE w.org_id = ? AND w.status IN ('waiting','offered') ORDER BY w.day, w.created_at`,
    ws.orgId,
  );
  return (
    <>
      <PageHeader eyebrow="Waitlist" title="Customers waiting for a gap" description="When a booking is cancelled or a chair frees up, send an offer. It lasts two hours, and booking still checks availability, so nobody is double-booked." />
      {rows.length === 0 ? (
        <EmptyState title="Nobody is waiting">Customers can join from your profile when the day they want is full.</EmptyState>
      ) : (
        <ul className="flex flex-col gap-2">
          {rows.map((w) => (
            <li key={w.id}>
              <Card className="flex flex-wrap items-center gap-4 p-4">
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{w.name} <span className="font-normal text-ink-muted">· {w.service}</span></p>
                  <p className="text-[12px] text-ink-muted">Wants {formatYmd(w.day)}{w.note ? ` · “${w.note}”` : ""} · joined {formatDateTime(w.created_at, ws.timezone)}</p>
                </div>
                <Badge tone={TONE[w.status]}>{w.status === "offered" && w.offered_until ? `Offered until ${formatDateTime(w.offered_until, ws.timezone)}` : w.status}</Badge>
                <ActionForm action={offerWaitlist} className="flex gap-2">
                  <input type="hidden" name="id" value={w.id} />
                  {w.status === "waiting" && <SubmitButton size="sm" name="op" value="offer">Send offer</SubmitButton>}
                  <SubmitButton size="sm" variant="ghost" name="op" value="cancel">Remove</SubmitButton>
                </ActionForm>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
