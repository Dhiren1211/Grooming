import type { Metadata } from "next";
import { ShieldCheck, Sparkles } from "lucide-react";
import { Badge, Card, EmptyState, Notice, PageHeader } from "@/components/ui";
import { requireWorkspace } from "@/lib/permissions";
import { all, get } from "@/lib/db";
import { formatDate } from "@/lib/time";
import { CampaignForm } from "./campaign-form";

export const metadata: Metadata = { title: "Studio · Marketing" };

/** The frequency cap: a date string while the shop must wait, otherwise null. */
function nextSendDate(lastSentAt: string | null, tz: string) {
  if (!lastSentAt) return null;
  const next = Date.parse(lastSentAt) + 14 * 864e5;
  return next > Date.now() ? formatDate(new Date(next).toISOString(), tz) : null;
}

export default async function MarketingPage() {
  const ws = await requireWorkspace("marketing.manage");
  const audience = get<{ n: number }>(
    `SELECT COUNT(*) AS n FROM customer_profiles cp JOIN users u ON u.id = cp.customer_key WHERE cp.org_id = ? AND cp.marketing_consent = 1 AND u.deleted_at IS NULL`,
    ws.orgId,
  )!.n;
  const total = get<{ n: number }>(`SELECT COUNT(DISTINCT customer_user_id) AS n FROM appointments WHERE org_id = ? AND customer_user_id IS NOT NULL`, ws.orgId)!.n;
  const campaigns = all<{ id: string; name: string; body: string; status: string; sent_count: number; ai_drafted: number; sent_at: string | null; by: string }>(
    `SELECT c.id, c.name, c.body, c.status, c.sent_count, c.ai_drafted, c.sent_at, u.name AS by FROM campaigns c JOIN users u ON u.id = c.created_by WHERE c.org_id = ? ORDER BY c.created_at DESC`,
    ws.orgId,
  );
  const last = campaigns.find((c) => c.sent_at);
  const blockedUntil = nextSendDate(last?.sent_at ?? null, ws.timezone);

  return (
    <>
      <PageHeader eyebrow="Marketing" title="Stay in touch, with permission" description="Messages only reach customers who opted in to hear from your shop, at most once every two weeks. They can opt out in one tap." />
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <Card className="p-6">
          <h2 className="mb-4 font-display text-[26px]">New campaign</h2>
          <CampaignForm audience={audience} blockedUntil={blockedUntil} />
        </Card>
        <aside className="flex flex-col gap-4">
          <Card className="p-5">
            <p className="text-[13px] text-ink-muted">Opted-in audience</p>
            <p className="mt-1 font-display text-[44px] leading-none tabular">{audience}</p>
            <p className="mt-2 text-sm text-ink-muted">of {total} customers with an account</p>
            <div className="mt-3 h-2 overflow-hidden rounded-full bg-sand"><span className="block h-full rounded-full bg-brass" style={{ width: `${total ? (audience / total) * 100 : 0}%` }} /></div>
          </Card>
          <Notice tone="neutral" title="The rules we enforce">
            <ul className="mt-1 list-disc space-y-1 pl-4 text-[13px]">
              <li>Consent per shop, recorded with a timestamp.</li>
              <li>One campaign every 14 days.</li>
              <li>No invented discounts or fake urgency in AI drafts.</li>
            </ul>
          </Notice>
        </aside>
      </div>

      <h2 className="mb-3 mt-10 text-[26px]">Sent</h2>
      {campaigns.length === 0 ? (
        <EmptyState title="No campaigns yet">Your first one appears here with how many people it reached.</EmptyState>
      ) : (
        <ul className="flex flex-col gap-3">
          {campaigns.map((c) => (
            <li key={c.id}>
              <Card className="flex flex-col gap-2 p-5">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-medium">{c.name}</h3>
                  <Badge tone="green"><ShieldCheck aria-hidden="true" className="size-3" />{c.sent_count} reached</Badge>
                  {c.ai_drafted === 1 && <Badge tone="outline"><Sparkles aria-hidden="true" className="size-3" />AI draft</Badge>}
                  <span className="ml-auto text-[13px] text-ink-muted">{c.sent_at ? formatDate(c.sent_at, ws.timezone) : "Draft"} · {c.by}</span>
                </div>
                <p className="text-[15px] leading-relaxed text-charcoal">{c.body}</p>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
