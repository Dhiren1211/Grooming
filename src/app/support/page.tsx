import type { Metadata } from "next";
import { Badge, Card, Field, Input, PageHeader, Select, Textarea } from "@/components/ui";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { requireUser } from "@/lib/auth";
import { all } from "@/lib/db";
import { formatDateTime } from "@/lib/time";
import { MARKET } from "@/lib/market";
import { openCustomerCase } from "@/app/actions/customer";

export const metadata: Metadata = { title: "Help & support" };

const KIND: Record<string, string> = { booking: "A booking", billing: "A payment", privacy: "My data and privacy", report_profile: "Report a shop listing", report_review: "Report a review", other: "Something else" };

export default async function SupportPage() {
  const user = await requireUser("/support");
  const cases = all<{ id: string; kind: string; subject: string; status: string; resolution: string | null; created_at: string }>(
    `SELECT id, kind, subject, status, resolution, created_at FROM support_cases WHERE user_id = ? ORDER BY created_at DESC`,
    user.id,
  );
  return (
    <div className="page max-w-4xl">
      <PageHeader eyebrow="Help" title="Talk to a person" description="Trust and support in Busan, Monday to Saturday. We answer in English or Korean, usually within one working day." />
      <div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_18rem]">
        <Card className="p-6">
          <ActionForm action={openCustomerCase} resetOnOk className="flex flex-col gap-3">
            <Field label="It’s about" htmlFor="k">
              <Select id="k" name="kind" defaultValue="booking">{Object.entries(KIND).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select>
            </Field>
            <Field label="Subject" htmlFor="s"><Input id="s" name="subject" required maxLength={120} /></Field>
            <Field label="Details" htmlFor="b" optional><Textarea id="b" name="body" maxLength={2000} /></Field>
            <Field label="Shop or booking reference" htmlFor="r" optional><Input id="r" name="ref" maxLength={80} placeholder="e.g. copper-and-sage" /></Field>
            <div><SubmitButton>Send</SubmitButton></div>
          </ActionForm>
        </Card>
        <div>
          <h2 className="mb-3 font-display text-[24px]">Your cases</h2>
          {cases.length === 0 ? <p className="text-sm text-ink-muted">None yet.</p> : (
            <ul className="flex flex-col gap-2">
              {cases.map((c) => (
                <li key={c.id} className="rounded-2xl border border-line bg-paper p-4 text-sm">
                  <p className="font-medium">{c.subject}</p>
                  <p className="mt-1 flex items-center gap-2 text-[12px] text-ink-muted"><Badge tone={c.status === "resolved" ? "green" : "warn"}>{c.status.replace("_", " ")}</Badge>{formatDateTime(c.created_at, MARKET.timezone)}</p>
                  {c.resolution && <p className="mt-2 text-charcoal">{c.resolution}</p>}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
