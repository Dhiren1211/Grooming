import type { Metadata } from "next";
import { Badge, Card, EmptyState, Field, Input, PageHeader, Select, Textarea } from "@/components/ui";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { requireWorkspace } from "@/lib/permissions";
import { all } from "@/lib/db";
import { formatDateTime } from "@/lib/time";
import { openSupportCase } from "@/app/actions/platform";

export const metadata: Metadata = { title: "Studio · Support" };

const KIND: Record<string, string> = { booking: "Booking", billing: "Billing", integration: "Connections", privacy: "Privacy", report_review: "Review report", report_profile: "Profile / verification", other: "Other" };
const TONE = { open: "warn", in_progress: "copper", resolved: "green" } as const;

export default async function SupportPage() {
  const ws = await requireWorkspace("support.manage");
  const cases = all<{ id: string; kind: string; subject: string; body: string; status: keyof typeof TONE; resolution: string | null; created_at: string; updated_at: string }>(
    `SELECT id, kind, subject, body, status, resolution, created_at, updated_at FROM support_cases WHERE org_id = ? ORDER BY status = 'resolved', updated_at DESC`,
    ws.orgId,
  );
  return (
    <>
      <PageHeader eyebrow="Support" title="Help from the Tonsor team" description="Real people in Busan, Monday to Saturday. Every case gets a reference and a written answer." />
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
        {cases.length === 0 ? (
          <EmptyState title="No cases">Ask us anything about bookings, billing or connections.</EmptyState>
        ) : (
          <ul className="flex flex-col gap-3">
            {cases.map((c) => (
              <li key={c.id}>
                <Card className="p-5">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-medium">{c.subject}</h2>
                    <Badge tone="outline">{KIND[c.kind] ?? c.kind}</Badge>
                    <Badge tone={TONE[c.status]}>{c.status.replace("_", " ")}</Badge>
                    <span className="ml-auto font-mono text-[11px] text-ink-muted">#{c.id.slice(-6).toUpperCase()}</span>
                  </div>
                  {c.body && <p className="mt-2 text-sm leading-relaxed text-charcoal">{c.body}</p>}
                  {c.resolution && <p className="mt-3 rounded-xl bg-ok-soft px-3 py-2 text-sm text-ok">Answer: {c.resolution}</p>}
                  <p className="mt-2 text-[12px] text-ink-muted">Opened {formatDateTime(c.created_at, ws.timezone)} · updated {formatDateTime(c.updated_at, ws.timezone)}</p>
                </Card>
              </li>
            ))}
          </ul>
        )}
        <Card className="h-fit p-5">
          <h2 className="font-display text-[24px]">Open a case</h2>
          <ActionForm action={openSupportCase} resetOnOk className="mt-4 flex flex-col gap-3">
            <Field label="Topic" htmlFor="sk">
              <Select id="sk" name="kind" defaultValue="booking">
                {["booking", "billing", "integration", "privacy", "other"].map((k) => <option key={k} value={k}>{KIND[k]}</option>)}
              </Select>
            </Field>
            <Field label="Subject" htmlFor="ss"><Input id="ss" name="subject" required maxLength={120} /></Field>
            <Field label="Details" htmlFor="sb" optional><Textarea id="sb" name="body" maxLength={2000} /></Field>
            <SubmitButton>Send</SubmitButton>
          </ActionForm>
        </Card>
      </div>
    </>
  );
}
