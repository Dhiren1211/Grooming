import Link from "next/link";
import type { Metadata } from "next";
import { Download } from "lucide-react";
import { Badge, Card, EmptyState, Field, Input, Notice, PageHeader, Select, cx } from "@/components/ui";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { requireWorkspace, can } from "@/lib/permissions";
import { all } from "@/lib/db";
import { formatDateTime, todayInZone, zonedToUtc, addDays } from "@/lib/time";
import { formatMoney } from "@/lib/money";
import { MARKET, PAYMENT_METHOD_LABEL } from "@/lib/market";
import { movePayment, recordPayment } from "@/app/actions/platform";

export const metadata: Metadata = { title: "Studio · Payments" };

const STATE_TONE: Record<string, "green" | "warn" | "danger" | "neutral" | "outline" | "copper"> = {
  paid: "green", reconciled: "outline", pending: "warn", failed: "danger", refund_pending: "copper", refunded: "neutral", disputed: "danger",
};
const NEXT: Record<string, { to: string; label: string; needsReason?: boolean }[]> = {
  pending: [{ to: "paid", label: "Mark paid" }, { to: "failed", label: "Failed" }],
  paid: [{ to: "reconciled", label: "Reconcile" }, { to: "refund_pending", label: "Refund", needsReason: true }, { to: "disputed", label: "Dispute", needsReason: true }],
  reconciled: [{ to: "refund_pending", label: "Refund", needsReason: true }],
  refund_pending: [{ to: "refunded", label: "Refund sent" }],
  disputed: [{ to: "paid", label: "Resolved: keep" }, { to: "refunded", label: "Resolved: refunded" }],
  failed: [{ to: "pending", label: "Retry" }],
  refunded: [],
};

export default async function PaymentsPage({ searchParams }: { searchParams: Promise<{ range?: string }> }) {
  const { range = "7" } = await searchParams;
  const ws = await requireWorkspace("payments.manage");
  const days = range === "30" ? 30 : range === "1" ? 1 : 7;
  const today = todayInZone(ws.timezone);
  const from = zonedToUtc(addDays(today, -(days - 1)), 0, ws.timezone).toISOString();
  const pays = all<{ id: string; label: string; amount_minor: number; currency: string; method: string; state: string; note: string; created_at: string; who: string | null; by: string }>(
    `SELECT p.id, p.label, p.amount_minor, p.currency, p.method, p.state, p.note, p.created_at, COALESCE(u.name, a.guest_label) AS who, rb.name AS by
     FROM payments p LEFT JOIN appointments a ON a.id = p.appointment_id LEFT JOIN users u ON u.id = a.customer_user_id JOIN users rb ON rb.id = p.recorded_by
     WHERE p.org_id = ? AND p.created_at >= ? ORDER BY p.created_at DESC`,
    ws.orgId,
    from,
  );
  const unpaid = all<{ id: string; start_at: string; service: string; who: string | null; price_snapshot: string; quote_minor: number | null }>(
    `SELECT a.id, a.start_at, sv.name AS service, COALESCE(u.name, a.guest_label) AS who, a.price_snapshot, a.quote_minor
     FROM appointments a JOIN services sv ON sv.id = a.service_id LEFT JOIN users u ON u.id = a.customer_user_id
     WHERE a.org_id = ? AND a.status = 'completed' AND NOT EXISTS (SELECT 1 FROM payments p WHERE p.appointment_id = a.id) ORDER BY a.start_at DESC LIMIT 10`,
    ws.orgId,
  );
  const taken = pays.filter((p) => p.state === "paid" || p.state === "reconciled").reduce((s, p) => s + p.amount_minor, 0);
  const refunded = pays.filter((p) => p.state === "refunded" || p.state === "refund_pending").reduce((s, p) => s + p.amount_minor, 0);
  const toReconcile = pays.filter((p) => p.state === "paid").length;
  const byMethod = MARKET.paymentMethods.map((m) => ({ m, total: pays.filter((p) => p.method === m && (p.state === "paid" || p.state === "reconciled")).reduce((s, p) => s + p.amount_minor, 0) })).filter((x) => x.total > 0);
  const canRefund = can(ws.role, "payments.refund");

  return (
    <>
      <PageHeader
        eyebrow="Payments"
        title="Money in"
        description="Record what customers pay at the counter. Payment state is separate from the booking, and every refund or dispute keeps a reason in the activity log."
        actions={<a href="/api/studio/export?type=payments" className="inline-flex min-h-11 items-center gap-2 rounded-full border border-line-strong px-5 text-[15px] font-medium hover:border-ink"><Download aria-hidden="true" className="size-4" />Export CSV</a>}
      />
      <div className="mb-4 flex gap-2 text-sm">
        {[["1", "Today"], ["7", "7 days"], ["30", "30 days"]].map(([v, l]) => (
          <Link key={v} href={`/studio/payments?range=${v}`} className={cx("rounded-full px-3 py-1.5", String(days) === v ? "bg-ink text-ivory" : "text-ink-muted hover:text-ink")}>{l}</Link>
        ))}
      </div>
      <dl className="mb-8 grid grid-cols-2 gap-px overflow-hidden rounded-[var(--radius-card)] border border-line bg-line lg:grid-cols-4">
        {[
          ["Taken", formatMoney(taken, ws.currency)],
          ["Refunds", formatMoney(refunded, ws.currency)],
          ["Payments", String(pays.length)],
          ["Waiting to reconcile", String(toReconcile)],
        ].map(([k, v]) => (
          <div key={k} className="bg-paper p-5">
            <dt className="text-[13px] text-ink-muted">{k}</dt>
            <dd className="mt-2 text-[30px] font-medium leading-none tabular">{v}</dd>
          </div>
        ))}
      </dl>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <section aria-labelledby="ledger" className="min-w-0">
          <h2 id="ledger" className="mb-3 text-[26px]">Ledger</h2>
          {pays.length === 0 ? (
            <EmptyState title="No payments in this period">Record one on the right.</EmptyState>
          ) : (
            <ul className="flex flex-col gap-2">
              {pays.map((p) => (
                <li key={p.id}>
                  <Card className="flex flex-wrap items-center gap-4 p-4">
                    <div className="min-w-0 flex-1">
                      <p className="font-medium">{p.label}{p.who ? <span className="font-normal text-ink-muted"> · {p.who}</span> : null}</p>
                      <p className="text-[12px] text-ink-muted">{formatDateTime(p.created_at, ws.timezone)} · {PAYMENT_METHOD_LABEL[p.method] ?? p.method} · recorded by {p.by}{p.note ? ` · “${p.note}”` : ""}</p>
                    </div>
                    <span className="tabular font-display text-[24px]">{formatMoney(p.amount_minor, p.currency)}</span>
                    <Badge tone={STATE_TONE[p.state]}>{p.state.replace("_", " ")}</Badge>
                    {NEXT[p.state].filter((n) => canRefund || !n.to.startsWith("refund")).length > 0 && (
                      <ActionForm action={movePayment} className="flex w-full flex-wrap items-center justify-end gap-2 sm:w-auto">
                        <input type="hidden" name="id" value={p.id} />
                        {NEXT[p.state].some((n) => n.needsReason) && (
                          <>
                            <label htmlFor={`rs-${p.id}`} className="sr-only">Reason</label>
                            <input id={`rs-${p.id}`} name="reason" placeholder="Reason (for refund/dispute)" className="min-h-9 w-44 rounded-full border border-line-strong bg-paper px-3 text-sm" />
                          </>
                        )}
                        {NEXT[p.state].filter((n) => canRefund || !n.to.startsWith("refund")).map((n) => (
                          <SubmitButton key={n.to} size="sm" variant={n.to.startsWith("refund") || n.to === "disputed" ? "danger" : "secondary"} name="to" value={n.to}>{n.label}</SubmitButton>
                        ))}
                      </ActionForm>
                    )}
                  </Card>
                </li>
              ))}
            </ul>
          )}
        </section>

        <aside className="flex flex-col gap-5">
          <Card className="p-5">
            <h2 className="font-display text-[24px]">Record a payment</h2>
            <ActionForm action={recordPayment} resetOnOk className="mt-4 flex flex-col gap-3">
              <input type="hidden" name="key" value={crypto.randomUUID()} />
              <Field label="For" htmlFor="appt" optional>
                <Select id="appt" name="appointment" defaultValue="">
                  <option value="">Counter sale / walk-in</option>
                  {unpaid.map((a) => <option key={a.id} value={a.id}>{a.service} · {a.who ?? "Guest"} · {formatDateTime(a.start_at, ws.timezone)}</option>)}
                </Select>
              </Field>
              <Field label="Label" htmlFor="lbl" optional><Input id="lbl" name="label" placeholder="e.g. Skin fade + clay" maxLength={80} autoComplete="off" /></Field>
              <Field label={`Amount (${ws.currency})`} htmlFor="amt"><Input id="amt" name="amount" inputMode="numeric" required placeholder="25000" autoComplete="off" /></Field>
              <Field label="Method" htmlFor="mth">
                <Select id="mth" name="method" defaultValue="card">
                  {MARKET.paymentMethods.map((m) => <option key={m} value={m}>{PAYMENT_METHOD_LABEL[m]}</option>)}
                </Select>
              </Field>
              <Field label="Status" htmlFor="st">
                <Select id="st" name="state" defaultValue="paid"><option value="paid">Paid</option><option value="pending">Pending (pay later)</option></Select>
              </Field>
              <SubmitButton>Record</SubmitButton>
            </ActionForm>
          </Card>
          {byMethod.length > 0 && (
            <Card className="p-5">
              <h2 className="font-display text-[22px]">By method</h2>
              <ul className="mt-3 flex flex-col gap-2 text-sm">
                {byMethod.map((b) => (
                  <li key={b.m} className="flex justify-between"><span>{PAYMENT_METHOD_LABEL[b.m]}</span><span className="tabular font-medium">{formatMoney(b.total, ws.currency)}</span></li>
                ))}
              </ul>
            </Card>
          )}
          <Notice>Tonsor never sees card numbers. Online payments arrive through a licensed provider (Toss Payments or KakaoPay) after the pilot; until then, record counter payments here.</Notice>
        </aside>
      </div>
    </>
  );
}
