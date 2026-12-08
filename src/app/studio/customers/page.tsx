import Link from "next/link";
import type { Metadata } from "next";
import { Mail, Search } from "lucide-react";
import { Badge, Card, EmptyState, Field, Input, Monogram, PageHeader, Textarea, cx } from "@/components/ui";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { requireWorkspace } from "@/lib/permissions";
import { all, get } from "@/lib/db";
import { formatDate } from "@/lib/time";
import { formatMoney } from "@/lib/money";
import { saveCustomerProfile } from "@/app/actions/platform";

export const metadata: Metadata = { title: "Studio · Customers" };

type Row = { key: string; name: string; visits: number; no_shows: number; last_visit: string | null; next_visit: string | null; spent: number; consent: number | null; preferences: string | null; notes: string | null; is_account: number };

export default async function CustomersPage({ searchParams }: { searchParams: Promise<{ q?: string; c?: string }> }) {
  const sp = await searchParams;
  const ws = await requireWorkspace("customers.view");
  const now = new Date().toISOString();
  // A customer is anyone who booked, walked in under a name, or has a profile here. Scoped to this shop only.
  const rows = all<Row>(
    `WITH keys AS (
       SELECT customer_user_id AS key FROM appointments WHERE org_id = ? AND customer_user_id IS NOT NULL
       UNION SELECT customer_key FROM customer_profiles WHERE org_id = ?
     )
     SELECT k.key,
            COALESCE(cp.display_name, u.name, k.key) AS name,
            (SELECT COUNT(*) FROM appointments a WHERE a.org_id = ? AND a.customer_user_id = k.key AND a.status = 'completed') AS visits,
            (SELECT COUNT(*) FROM appointments a WHERE a.org_id = ? AND a.customer_user_id = k.key AND a.status = 'no_show') AS no_shows,
            (SELECT MAX(start_at) FROM appointments a WHERE a.org_id = ? AND a.customer_user_id = k.key AND a.status = 'completed') AS last_visit,
            (SELECT MIN(start_at) FROM appointments a WHERE a.org_id = ? AND a.customer_user_id = k.key AND a.start_at > ? AND a.status IN ('pending','confirmed')) AS next_visit,
            (SELECT COALESCE(SUM(p.amount_minor), 0) FROM payments p JOIN appointments a ON a.id = p.appointment_id WHERE p.org_id = ? AND a.customer_user_id = k.key AND p.state IN ('paid','reconciled')) AS spent,
            cp.marketing_consent AS consent, cp.preferences, cp.notes,
            CASE WHEN u.id IS NULL THEN 0 ELSE 1 END AS is_account
     FROM keys k LEFT JOIN users u ON u.id = k.key AND u.deleted_at IS NULL
     LEFT JOIN customer_profiles cp ON cp.org_id = ? AND cp.customer_key = k.key
     ORDER BY last_visit DESC NULLS LAST, name`,
    ws.orgId, ws.orgId, ws.orgId, ws.orgId, ws.orgId, ws.orgId, now, ws.orgId, ws.orgId,
  );
  const q = sp.q?.trim().toLowerCase() ?? "";
  const list = q ? rows.filter((r) => `${r.name} ${r.preferences ?? ""}`.toLowerCase().includes(q)) : rows;
  const sel = list.find((r) => r.key === sp.c) ?? list[0];
  const history = sel
    ? all<{ id: string; start_at: string; status: string; service: string; staff: string }>(
        `SELECT a.id, a.start_at, a.status, sv.name AS service, st.display_name AS staff FROM appointments a JOIN services sv ON sv.id = a.service_id JOIN staff st ON st.id = a.staff_id
         WHERE a.org_id = ? AND a.customer_user_id = ? ORDER BY a.start_at DESC LIMIT 12`,
        ws.orgId,
        sel.key,
      )
    : [];
  const conv = sel ? get<{ id: string }>(`SELECT id FROM conversations WHERE org_id = ? AND customer_user_id = ?`, ws.orgId, sel.key) : undefined;
  const STATUS_TONE: Record<string, "green" | "warn" | "danger" | "neutral"> = { completed: "green", confirmed: "neutral", pending: "warn", no_show: "danger", cancelled: "neutral" };

  return (
    <>
      <PageHeader eyebrow="Customers" title="Your regulars" description="Visit history, preferences and notes your team keeps for this shop only. Customers can ask to see or delete what you hold." />
      <div className="grid gap-6 xl:grid-cols-[22rem_minmax(0,1fr)]">
        <div className="flex flex-col gap-3">
          <form className="relative">
            <label htmlFor="cq" className="sr-only">Search customers</label>
            <Search aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-ink-muted" />
            <Input id="cq" name="q" defaultValue={sp.q} placeholder="Search name or preference…" className="pl-10" autoComplete="off" />
          </form>
          {list.length === 0 ? (
            <EmptyState title="No customers yet">Customers appear after their first booking.</EmptyState>
          ) : (
            <ul className="flex flex-col overflow-hidden rounded-[var(--radius-card)] border border-line bg-paper">
              {list.map((r) => (
                <li key={r.key}>
                  <Link href={`/studio/customers?c=${encodeURIComponent(r.key)}${q ? `&q=${encodeURIComponent(q)}` : ""}`} className={cx("flex items-center gap-3 border-b border-line px-4 py-3 transition-colors last:border-0", sel?.key === r.key ? "bg-sand" : "hover:bg-sand/50")}>
                    <Monogram name={r.name} size="sm" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">{r.name}</p>
                      <p className="text-[12px] text-ink-muted">{r.visits} {r.visits === 1 ? "visit" : "visits"}{r.last_visit ? ` · last ${formatDate(r.last_visit, ws.timezone)}` : ""}</p>
                    </div>
                    {r.no_shows > 0 && <Badge tone="danger">{r.no_shows} no-show</Badge>}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>

        {sel && (
          <div className="flex min-w-0 flex-col gap-5">
            <Card className="p-6">
              <div className="flex flex-wrap items-center gap-4">
                <Monogram name={sel.name} size="lg" />
                <div className="min-w-0 flex-1">
                  <h2 className="font-display text-[32px] leading-tight">{sel.name}</h2>
                  <div className="mt-1 flex flex-wrap gap-2">
                    {sel.consent ? <Badge tone="green">Opted in to your messages</Badge> : <Badge tone="outline">No marketing consent</Badge>}
                    {!sel.is_account && <Badge tone="outline">Walk-in, no account</Badge>}
                  </div>
                </div>
                {conv && <Link href={`/studio/inbox?c=${conv.id}`} className="inline-flex items-center gap-2 text-sm font-medium underline decoration-brass/50 underline-offset-4 hover:decoration-ink"><Mail aria-hidden="true" className="size-4" />Open conversation</Link>}
              </div>
              <dl className="mt-6 grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-line bg-line sm:grid-cols-4">
                {[
                  ["Visits", String(sel.visits)],
                  ["Spent here", formatMoney(sel.spent, ws.currency)],
                  ["Last visit", sel.last_visit ? formatDate(sel.last_visit, ws.timezone) : "—"],
                  ["Next booking", sel.next_visit ? formatDate(sel.next_visit, ws.timezone) : "—"],
                ].map(([k, v]) => (
                  <div key={k} className="bg-paper p-4">
                    <dt className="text-[12px] text-ink-muted">{k}</dt>
                    <dd className="mt-1 text-lg font-medium tabular">{v}</dd>
                  </div>
                ))}
              </dl>
            </Card>

            <div className="grid gap-5 lg:grid-cols-2">
              <Card className="p-6">
                <h3 className="font-display text-[24px]">Preferences & notes</h3>
                <ActionForm action={saveCustomerProfile} className="mt-4 flex flex-col gap-3">
                  <input type="hidden" name="key" value={sel.key} />
                  <input type="hidden" name="name" value={sel.name} />
                  <Field label="Usual cut" htmlFor="pref" hint="Guards, lengths, parting — what the next barber needs.">
                    <Textarea id="pref" name="preferences" defaultValue={sel.preferences ?? ""} maxLength={500} />
                  </Field>
                  <Field label="Team notes" htmlFor="notes" optional hint="Factual and kind: the customer can request a copy.">
                    <Textarea id="notes" name="notes" defaultValue={sel.notes ?? ""} maxLength={1000} />
                  </Field>
                  <div><SubmitButton size="sm">Save</SubmitButton></div>
                </ActionForm>
              </Card>
              <Card className="p-6">
                <h3 className="font-display text-[24px]">History</h3>
                {history.length === 0 ? (
                  <p className="mt-3 text-sm text-ink-muted">No bookings with an account yet.</p>
                ) : (
                  <ul className="mt-4 flex flex-col divide-y divide-line">
                    {history.map((h) => (
                      <li key={h.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                        <div>
                          <p className="font-medium">{h.service}</p>
                          <p className="text-[12px] text-ink-muted">{formatDate(h.start_at, ws.timezone)} · {h.staff}</p>
                        </div>
                        <Badge tone={STATUS_TONE[h.status] ?? "neutral"}>{h.status.replace("_", " ")}</Badge>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
            </div>
          </div>
        )}
      </div>
    </>
  );
}
