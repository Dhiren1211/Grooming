import Link from "next/link";
import type { Metadata } from "next";
import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { Card, EmptyState, Field, Input, Notice, PageHeader, Select, buttonClass } from "@/components/ui";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { ConsultationFields } from "@/components/consultation-fields";
import { requireWorkspace } from "@/lib/permissions";
import { all, get } from "@/lib/db";
import { activeTickets, assessWalkIn, waitEstimate } from "@/lib/queue";
import { formatTime } from "@/lib/time";
import { publishedPriceLabel, type PriceModel } from "@/lib/money";
import { createWalkIn } from "@/app/actions/studio";
import { TicketRow } from "../components";

export const metadata: Metadata = { title: "Studio · Walk-ins & queue" };

type SP = Record<string, string | undefined>;

export default async function QueuePage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const ws = await requireWorkspace("queue.manage");
  const services = all<{ id: string; name: string; duration_min: number; price_model: PriceModel; price_min: number | null; price_max: number | null; currency: string }>(
    `SELECT id, name, duration_min, price_model, price_min, price_max, currency FROM services WHERE org_id = ? AND active = 1 ORDER BY category, name`,
    ws.orgId,
  );
  const staff = all<{ id: string; display_name: string }>(`SELECT id, display_name FROM staff WHERE org_id = ? AND active = 1 ORDER BY display_name`, ws.orgId);
  const tickets = activeTickets(ws.locationId);

  const svc = services.find((s) => s.id === sp.service);
  const guest = (sp.guest ?? "").trim().slice(0, 60);
  const staffSel = staff.some((s) => s.id === sp.staff) ? sp.staff! : "";
  const duration = Math.min(300, Math.max(5, Number(sp.duration) || svc?.duration_min || 30));
  const impacts = svc && guest ? assessWalkIn(ws.locationId, svc.id, duration, staffSel || null) : null;
  const best = impacts?.[0];
  const created = sp.created ? get<{ code: string }>(`SELECT code FROM queue_tickets WHERE id = ? AND location_id = ?`, sp.created, ws.locationId) : null;

  return (
    <>
      <PageHeader
        title="Walk-ins & queue"
        description="Booked appointments are protected. A walk-in never moves, shortens or reassigns someone’s booking — if it would overlap, you’ll see exactly who and have to acknowledge it."
        actions={<a href={`/display/${ws.orgSlug}`} target="_blank" rel="noopener noreferrer" className={buttonClass({ variant: "secondary" })}>Queue display ↗</a>}
      />

      {created && (
        <div className="mb-6">
          <Notice tone="green" title={`Ticket ${created.code} added`}>Tell the customer their ticket number. Their name is never shown on the public display.</Notice>
        </div>
      )}

      <div className="grid gap-8 xl:grid-cols-[1fr_1fr]">
        <section aria-labelledby="add">
          <h2 id="add" className="mb-3 text-[28px] leading-tight">Add a walk-in</h2>
          <Card className="p-6">
            {/* Step 1: GET form — assessment is deep-linkable and side-effect free */}
            <form className="grid gap-4 sm:grid-cols-2">
              <Field label="First name or label" htmlFor="guest" hint="Shown to staff only.">
                <Input id="guest" name="guest" defaultValue={guest} required maxLength={60} autoComplete="off" placeholder="e.g. Amir…" />
              </Field>
              <Field label="Service" htmlFor="service">
                <Select id="service" name="service" defaultValue={svc?.id ?? ""} required>
                  <option value="" disabled>Choose…</option>
                  {services.map((s) => <option key={s.id} value={s.id}>{s.name} · {publishedPriceLabel(s)}</option>)}
                </Select>
              </Field>
              <Field label="Barber" htmlFor="staff">
                <Select id="staff" name="staff" defaultValue={staffSel}>
                  <option value="">Whoever is free first</option>
                  {staff.map((s) => <option key={s.id} value={s.id}>{s.display_name}</option>)}
                </Select>
              </Field>
              <Field label="Expected duration (min)" htmlFor="duration" hint="Defaults to the menu duration.">
                <Input id="duration" name="duration" type="number" inputMode="numeric" min={5} max={300} defaultValue={svc ? duration : ""} />
              </Field>
              <div className="sm:col-span-2">
                <button className={buttonClass({ variant: impacts ? "secondary" : "primary" })}>{impacts ? "Re-check impact" : "Check impact"}</button>
              </div>
            </form>

            {impacts && svc && (
              <div className="mt-6 border-t border-line pt-6">
                <h3 className="mb-3 font-semibold">Impact on the schedule</h3>
                {impacts.length === 0 ? (
                  <Notice tone="danger">No barber here offers this service.</Notice>
                ) : (
                  <ul className="flex flex-col gap-2">
                    {impacts.map((im, i) => (
                      <li key={im.staffId} className={`rounded-xl border p-3 text-sm ${i === 0 ? "border-action/50 bg-action-soft/50" : "border-line"}`}>
                        <div className="flex items-center gap-2">
                          {im.conflicts.length ? <AlertTriangle aria-hidden="true" className="size-4 text-warn" /> : <CheckCircle2 aria-hidden="true" className="size-4 text-ok" />}
                          <span className="font-medium">{im.staffName}</span>
                          <span className="tabular text-ink-muted">· est. {formatTime(im.estStartIso, ws.timezone)}–{formatTime(im.estEndIso, ws.timezone)}</span>
                          {i === 0 && <span className="ml-auto text-xs font-medium text-action-deep">Will be assigned</span>}
                        </div>
                        {im.conflicts.length > 0 ? (
                          <ul className="mt-1.5 pl-6 text-[13px] text-warn">
                            {im.conflicts.map((c) => (
                              <li key={c.appointmentId}>Overlaps {c.status} booking at {formatTime(c.startIso, ws.timezone)} ({c.serviceName})</li>
                            ))}
                          </ul>
                        ) : (
                          <p className="mt-1 pl-6 text-[13px] text-ink-muted">No booked appointments affected.</p>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
                <p className="mt-2 text-xs text-ink-muted">Estimates use the queue, in-chair services, buffers and bookings. Times can shift — tell customers it’s an estimate.</p>

                {best && (
                  <ActionForm action={createWalkIn} className="mt-6 flex flex-col gap-5">
                    <input type="hidden" name="guest" value={guest} />
                    <input type="hidden" name="serviceId" value={svc.id} />
                    <input type="hidden" name="staffId" value={best.staffId} />
                    <input type="hidden" name="duration" value={duration} />
                    <Field
                      label={`Confirmed quote (${ws.currency})`}
                      htmlFor="quote"
                      optional
                      hint={svc.price_model === "fixed" ? `Menu price: ${publishedPriceLabel(svc)}. Leave blank to use it.` : "Agree this with the customer before starting."}
                    >
                      <Input id="quote" name="quote" inputMode="decimal" autoComplete="off" placeholder="e.g. 55…" />
                    </Field>

                    <details className="rounded-2xl border border-line p-4">
                      <summary className="cursor-pointer font-medium">Add a style consultation (optional)</summary>
                      <label className="mt-4 flex cursor-pointer gap-3 text-sm">
                        <input type="checkbox" name="withConsult" className="mt-0.5 size-4 accent-action" />
                        <span>Include a consultation with this ticket</span>
                      </label>
                      <div className="mt-4"><ConsultationFields mode="walkin" /></div>
                    </details>

                    {best.conflicts.length > 0 && (
                      <div className="rounded-2xl border border-warn/40 bg-warn-soft p-4 text-sm">
                        <p className="font-semibold text-warn">This walk-in overlaps {best.conflicts.length} booking(s) for {best.staffName}.</p>
                        <p className="mt-1 text-warn">The bookings stay exactly as they are. You’re confirming the barber can still serve both, or will finish the walk-in in time.</p>
                        <label className="mt-3 flex cursor-pointer gap-3">
                          <input type="checkbox" name="ack" className="mt-0.5 size-4 accent-action" />
                          <span>I’ve checked the impact and accept responsibility for it.</span>
                        </label>
                        <div className="mt-3">
                          <Field label="Reason (logged)" htmlFor="ackReason">
                            <Input id="ackReason" name="ackReason" maxLength={200} autoComplete="off" placeholder="e.g. quick trim, 15 min…" />
                          </Field>
                        </div>
                      </div>
                    )}
                    <div>
                      <SubmitButton pendingLabel="Adding to queue…">Add {guest} to queue</SubmitButton>
                    </div>
                  </ActionForm>
                )}
              </div>
            )}
          </Card>
        </section>

        <section aria-labelledby="queue">
          <div className="mb-3 flex items-baseline justify-between">
            <h2 id="queue" className="text-[28px] leading-tight">Queue now</h2>
            <span className="text-sm text-ink-muted">Updated {formatTime(new Date().toISOString(), ws.timezone)} · <Link href="/studio/queue" className="text-action hover:underline">Refresh</Link></span>
          </div>
          {tickets.length === 0 ? (
            <EmptyState title="Queue is empty">Walk-ins you add appear here in arrival order.</EmptyState>
          ) : (
            <ul className="flex flex-col gap-2">{tickets.map((t) => <TicketRow key={t.id} t={t} wait={waitEstimate(t, tickets)} ws={ws} />)}</ul>
          )}
        </section>
      </div>
    </>
  );
}
