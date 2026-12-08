import type { Metadata } from "next";
import { Card, Field, Input, Monogram, PageHeader, Select, buttonClass } from "@/components/ui";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { requireWorkspace, can } from "@/lib/permissions";
import { all, nowIso } from "@/lib/db";
import { formatYmd, minutesToLabel, todayInZone } from "@/lib/time";
import { WEEKDAYS } from "@/lib/queries";
import { addTimeOff, removeBlock, resetStaffHours, saveStaffHours } from "@/app/actions/studio";

export const metadata: Metadata = { title: "Studio · Team schedule" };

const ORDER = [1, 2, 3, 4, 5, 6, 0]; // Monday first

export default async function SchedulePage() {
  const ws = await requireWorkspace("calendar.view");
  const manager = ws.role === "owner" || ws.role === "manager";
  const staff = all<{ id: string; display_name: string; title: string }>(
    `SELECT id, display_name, title FROM staff WHERE org_id = ? AND active = 1 ORDER BY display_name`,
    ws.orgId,
  ).filter((s) => manager || ws.role === "reception" || s.id === ws.staffId);
  const shop = all<{ weekday: number; open_min: number; close_min: number }>(`SELECT weekday, open_min, close_min FROM location_hours WHERE location_id = ?`, ws.locationId);
  const rows = all<{ staff_id: string; weekday: number; start_min: number; end_min: number }>(
    `SELECT h.staff_id, h.weekday, h.start_min, h.end_min FROM staff_hours h JOIN staff s ON s.id = h.staff_id WHERE s.org_id = ?`,
    ws.orgId,
  );
  const timeOff = all<{ id: string; staff_id: string; start_at: string; end_at: string; note: string }>(
    `SELECT b.id, b.staff_id, b.start_at, b.end_at, b.note FROM external_blocks b JOIN staff s ON s.id = b.staff_id
     WHERE s.org_id = ? AND b.source_label = 'Time off' AND b.end_at > ? ORDER BY b.start_at LIMIT 60`,
    ws.orgId,
    nowIso(),
  );
  const today = todayInZone(ws.timezone);
  const canRemove = can(ws.role, "blocks.manage");

  return (
    <>
      <PageHeader
        eyebrow="Team"
        title="Team schedule"
        description="Set the hours each barber works and their days off. Online booking only offers times when the chosen barber is working."
      />

      <div className="grid gap-6 2xl:grid-cols-2">
        {staff.map((s) => {
          const mine = rows.filter((r) => r.staff_id === s.id);
          const custom = mine.length > 0;
          const editable = manager || s.id === ws.staffId;
          return (
            <Card key={s.id} className="p-6">
              <div className="flex items-center gap-3">
                <Monogram name={s.display_name} />
                <div className="min-w-0 flex-1">
                  <h2 className="font-display text-[24px] leading-tight">{s.display_name}</h2>
                  <p className="text-[13px] text-ink-muted">{s.title} · {custom ? "Own hours" : "Works the shop’s hours"}</p>
                </div>
              </div>
              <ActionForm action={saveStaffHours} className="mt-5">
                <input type="hidden" name="staffId" value={s.id} />
                <fieldset disabled={!editable}>
                  <legend className="sr-only">Weekly hours for {s.display_name}</legend>
                  <ul className="flex flex-col divide-y divide-line">
                    {ORDER.map((d) => {
                      const h = shop.find((x) => x.weekday === d);
                      const r = mine.find((x) => x.weekday === d);
                      const on = custom ? Boolean(r) : Boolean(h);
                      return (
                        <li key={d} className="grid grid-cols-[7.5rem_1fr_1fr] items-center gap-3 py-2">
                          <label className="flex cursor-pointer items-center gap-2.5 text-sm">
                            <input type="checkbox" name={`on-${d}`} defaultChecked={on} disabled={!h} className="size-4 accent-action" />
                            <span className={h ? "" : "text-ink-muted line-through"}>{WEEKDAYS[d].slice(0, 3)}</span>
                          </label>
                          {h ? (
                            <>
                              <label className="sr-only" htmlFor={`${s.id}-s-${d}`}>{WEEKDAYS[d]} start</label>
                              <Input id={`${s.id}-s-${d}`} name={`start-${d}`} type="time" step={900} defaultValue={minutesToLabel(r?.start_min ?? h.open_min)} className="min-h-9 py-1 text-sm" />
                              <label className="sr-only" htmlFor={`${s.id}-e-${d}`}>{WEEKDAYS[d]} end</label>
                              <Input id={`${s.id}-e-${d}`} name={`end-${d}`} type="time" step={900} defaultValue={minutesToLabel(r?.end_min ?? h.close_min)} className="min-h-9 py-1 text-sm" />
                            </>
                          ) : (
                            <span className="col-span-2 text-[13px] text-ink-muted">Shop closed</span>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </fieldset>
                {editable && (
                  <div className="mt-4 flex flex-wrap items-center gap-2">
                    <SubmitButton size="sm" pendingLabel="Saving…">Save hours</SubmitButton>
                  </div>
                )}
              </ActionForm>
              {editable && custom && (
                <form action={resetStaffHours} className="mt-2">
                  <input type="hidden" name="staffId" value={s.id} />
                  <button className="text-[13px] text-ink-muted underline underline-offset-4 hover:text-ink">Go back to the shop’s hours</button>
                </form>
              )}
            </Card>
          );
        })}
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        <Card className="p-6">
          <h2 className="font-display text-[26px]">Add time off</h2>
          <p className="mt-1 text-sm text-ink-muted">Holidays, training or sick days. Those days disappear from online booking.</p>
          <ActionForm action={addTimeOff} resetOnOk className="mt-4 grid gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <Field label="Barber" htmlFor="to-staff">
                <Select id="to-staff" name="staffId" defaultValue={ws.staffId ?? undefined}>
                  {staff.map((s) => <option key={s.id} value={s.id}>{s.display_name}</option>)}
                </Select>
              </Field>
            </div>
            <Field label="From" htmlFor="to-from"><Input id="to-from" name="from" type="date" min={today} required /></Field>
            <Field label="To" htmlFor="to-to" optional hint="Leave empty for one day."><Input id="to-to" name="to" type="date" min={today} /></Field>
            <div className="sm:col-span-2"><Field label="Reason" htmlFor="to-reason" optional><Input id="to-reason" name="reason" maxLength={60} placeholder="Holiday" autoComplete="off" /></Field></div>
            <div className="sm:col-span-2"><SubmitButton pendingLabel="Adding…">Add time off</SubmitButton></div>
          </ActionForm>
        </Card>
        <Card className="p-6">
          <h2 className="font-display text-[26px]">Coming up</h2>
          {timeOff.length === 0 ? (
            <p className="mt-2 text-sm text-ink-muted">No time off booked.</p>
          ) : (
            <ul className="mt-3 divide-y divide-line text-sm">
              {timeOff.map((b) => (
                <li key={b.id} className="flex items-center justify-between gap-3 py-2.5">
                  <span>
                    <span className="font-medium">{staff.find((s) => s.id === b.staff_id)?.display_name ?? "Team member"}</span>
                    <span className="text-ink-muted"> · {formatYmd(todayInZone(ws.timezone, new Date(b.start_at)))}{b.note && b.note !== "Time off" ? ` · ${b.note}` : ""}</span>
                  </span>
                  {canRemove && (
                    <form action={removeBlock}>
                      <input type="hidden" name="id" value={b.id} />
                      <button className={buttonClass({ variant: "ghost", size: "sm" })}>Remove</button>
                    </form>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}
