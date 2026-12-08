import type { Metadata } from "next";
import { Badge, Card, Field, Input, PageHeader, Select, Textarea } from "@/components/ui";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { requireWorkspace } from "@/lib/permissions";
import { all } from "@/lib/db";
import { CANONICAL_SERVICES } from "@/lib/pricing";
import { publishedPriceLabel, toMajorString, type PriceModel } from "@/lib/money";
import { formatDate } from "@/lib/time";
import { saveService, toggleService } from "@/app/actions/studio";

export const metadata: Metadata = { title: "Studio · Services" };

type Svc = {
  id: string;
  name: string;
  category: string;
  canonical: string;
  description: string;
  duration_min: number;
  price_model: PriceModel;
  price_min: number | null;
  price_max: number | null;
  currency: string;
  active: number;
  version: number;
  updated_at: string;
};

const MODELS: Record<PriceModel, string> = {
  fixed: "Fixed price",
  from: "Starting at",
  range: "Price range",
  quote: "Quote after consultation",
  free: "Free",
};

function ServiceForm({ s, currency }: { s?: Svc; currency: string }) {
  const k = s?.id ?? "new";
  return (
    <ActionForm action={saveService} resetOnOk={!s} className="grid gap-3 sm:grid-cols-2">
      {s && <input type="hidden" name="id" value={s.id} />}
      <Field label="Name" htmlFor={`n-${k}`}><Input id={`n-${k}`} name="name" defaultValue={s?.name} required maxLength={80} autoComplete="off" /></Field>
      <Field label="Category" htmlFor={`c-${k}`}><Input id={`c-${k}`} name="category" defaultValue={s?.category ?? "Haircut"} required maxLength={40} autoComplete="off" /></Field>
      <Field label="Comparable service" htmlFor={`k-${k}`} hint="Used for nearby price comparisons. Pick the closest match.">
        <Select id={`k-${k}`} name="canonical" defaultValue={s?.canonical ?? "classic_cut"}>
          {Object.entries(CANONICAL_SERVICES).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </Select>
      </Field>
      <Field label="Duration (min)" htmlFor={`d-${k}`}><Input id={`d-${k}`} name="duration" type="number" inputMode="numeric" min={5} max={480} defaultValue={s?.duration_min ?? 30} required /></Field>
      <Field label="Pricing" htmlFor={`m-${k}`}>
        <Select id={`m-${k}`} name="model" defaultValue={s?.price_model ?? "fixed"}>
          {Object.entries(MODELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </Select>
      </Field>
      <div className="grid grid-cols-2 gap-2">
        <Field label={`Price (${currency})`} htmlFor={`p-${k}`}><Input id={`p-${k}`} name="min" inputMode="decimal" defaultValue={toMajorString(s?.price_min ?? null, currency)} autoComplete="off" /></Field>
        <Field label="Up to" htmlFor={`x-${k}`} optional><Input id={`x-${k}`} name="max" inputMode="decimal" defaultValue={toMajorString(s?.price_max ?? null, currency)} autoComplete="off" /></Field>
      </div>
      <div className="sm:col-span-2">
        <Field label="What’s included" htmlFor={`ds-${k}`} optional>
          <Textarea id={`ds-${k}`} name="description" defaultValue={s?.description} maxLength={300} rows={2} />
        </Field>
      </div>
      <div className="sm:col-span-2"><SubmitButton size="sm" pendingLabel="Saving…">{s ? "Save changes" : "Add service"}</SubmitButton></div>
    </ActionForm>
  );
}

export default async function ServicesPage() {
  const ws = await requireWorkspace("services.manage");
  const services = all<Svc>(`SELECT * FROM services WHERE org_id = ? ORDER BY active DESC, category, name`, ws.orgId);
  return (
    <>
      <PageHeader
        title="Services & prices"
        description="Your menu is the only source of prices customers see. Changing a price never alters bookings already made — they keep the price they booked at."
      />
      <ul className="divide-y divide-line overflow-hidden rounded-[var(--radius-card)] border border-line bg-paper shadow-[var(--shadow-soft)]">
        {services.map((s) => (
          <li key={s.id}>
            <div className={`px-6 py-5 transition-colors hover:bg-sand/60 ${s.active ? "" : "opacity-70"}`}>
              <div className="flex flex-wrap items-center gap-3">
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-2 text-[17px] font-medium text-ink">{s.name} {!s.active && <Badge tone="outline">Hidden</Badge>}</p>
                  <p className="mt-0.5 text-sm text-ink-muted">
                    {s.category} · {s.duration_min} min · {publishedPriceLabel(s)} · v{s.version}, updated {formatDate(s.updated_at, ws.timezone)}
                  </p>
                </div>
                <form action={toggleService}>
                  <input type="hidden" name="id" value={s.id} />
                  <button className="min-h-11 cursor-pointer rounded-full px-4 text-sm text-ink-muted transition-colors hover:bg-sand/70 hover:text-ink">{s.active ? "Hide from menu" : "Show on menu"}</button>
                </form>
              </div>
              <details className="group mt-2">
                <summary className="inline-flex min-h-9 cursor-pointer list-none items-center gap-1.5 text-sm font-medium text-ink underline decoration-brass/50 decoration-1 underline-offset-4 hover:decoration-ink">Edit<span aria-hidden="true" className="no-underline transition-transform group-open:rotate-90">›</span></summary>
                <div className="mt-4 rounded-2xl border border-line bg-ivory/60 p-5"><ServiceForm s={s} currency={ws.currency} /></div>
              </details>
            </div>
          </li>
        ))}
      </ul>
      <Card className="mt-8 p-6">
        <h2 className="mb-4 font-sans text-[17px] font-semibold tracking-normal">Add a service</h2>
        <ServiceForm currency={ws.currency} />
      </Card>
    </>
  );
}
