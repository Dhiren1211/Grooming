import Link from "next/link";
import type { Metadata } from "next";
import { Badge, Card, Notice, PageHeader } from "@/components/ui";
import { requireWorkspace } from "@/lib/permissions";
import { all } from "@/lib/db";
import { formatDateTime } from "@/lib/time";

export const metadata: Metadata = { title: "Studio · Connections" };

const TIERS = [
  { t: "A", name: "Official API / partner", body: "Read and write bookings on another platform.", status: "Not available", note: "Needs provider approval. We don’t connect to any platform without it." },
  { t: "B", name: "Calendar sync", body: "Show events from an authorised calendar as busy time.", status: "Planned", note: "Will use OAuth with read-only, minimal scopes." },
  { t: "C", name: "Approved import / export", body: "Reconcile using files a platform officially lets you export.", status: "Planned", note: "" },
  { t: "D", name: "Manual reconciliation", body: "Record bookings from elsewhere as blocks on the calendar.", status: "Active", note: "" },
  { t: "E", name: "Unsupported", body: "Platforms with no compliant access.", status: "Won’t do", note: "We never scrape, store your passwords for other apps, or work around their rules." },
];

export default async function IntegrationsPage() {
  const ws = await requireWorkspace("integrations.manage");
  const rows = all<{ provider: string; tier: string; status: string; last_reconciled_at: string | null; note: string }>(
    `SELECT provider, tier, status, last_reconciled_at, note FROM integrations WHERE org_id = ?`,
    ws.orgId,
  );
  const manual = rows.find((r) => r.tier === "D");
  return (
    <>
      <PageHeader
        title="Connections"
        description="Keep using the booking apps you already use. Here is exactly what connects today and what doesn’t."
      />
      {manual && (
        <Card className="mb-8 flex flex-wrap items-center gap-4 p-6">
          <div className="min-w-0 flex-1">
            <p className="font-semibold">Manual reconciliation is on</p>
            <p className="text-sm text-ink-muted">
              Last block recorded {manual.last_reconciled_at ? formatDateTime(manual.last_reconciled_at, ws.timezone) : "never"}. Nothing syncs automatically, so
              add blocks whenever you take a booking elsewhere.
            </p>
          </div>
          <Link href="/studio/calendar" className="font-medium text-ink underline decoration-brass/50 decoration-1 underline-offset-4 transition-colors hover:decoration-ink">Add a block</Link>
        </Card>
      )}
      <Card className="divide-y divide-line">
        {TIERS.map((x) => (
          <div key={x.t} className="grid gap-2 px-5 py-4 sm:grid-cols-[3rem_1fr_8rem] sm:items-center">
            <span className="tabular font-display text-2xl text-ink-muted">{x.t}</span>
            <div>
              <p className="font-medium">{x.name}</p>
              <p className="text-sm text-ink-muted">{x.body}{x.note ? ` ${x.note}` : ""}</p>
            </div>
            <Badge tone={x.status === "Active" ? "green" : x.status === "Planned" ? "neutral" : "outline"} className="justify-self-start sm:justify-self-end">{x.status}</Badge>
          </div>
        ))}
      </Card>
      <div className="mt-6"><Notice>Want a specific platform connected? Tell us which one — we’ll pursue official access and won’t list it as available until it is.</Notice></div>
    </>
  );
}
