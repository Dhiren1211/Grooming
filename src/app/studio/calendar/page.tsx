import Link from "next/link";
import type { Metadata } from "next";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { Card, Field, Input, PageHeader, Select, buttonClass, cx } from "@/components/ui";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { requireWorkspace, can } from "@/lib/permissions";
import { all } from "@/lib/db";
import { addDays, formatTime, formatYmd, isValidYmd, minutesToLabel, todayInZone, weekdayOf, zonedToUtc, minutesInZone } from "@/lib/time";
import { STATUS_LABEL, staffWindow, type AppointmentStatus } from "@/lib/booking";
import { addBlock, removeBlock } from "@/app/actions/studio";

export const metadata: Metadata = { title: "Studio · Calendar" };

const PX = 1.4; // pixels per minute
const CELL = 30; // click-to-book granularity
const STAFF_TONES = ["#d8cfbc", "#9fa58a", "#c8a97e", "#8fa3a6", "#c98f7a", "#b9b39b"];

type Appt = { id: string; staff_id: string; start_at: string; end_at: string; status: AppointmentStatus; service: string; who: string | null; guest_label: string | null };
type Block = { id: string; staff_id: string; start_at: string; end_at: string; source_label: string; note: string };
type SP = { date?: string; view?: string; staff?: string };

function apptClass(s: AppointmentStatus) {
  if (s === "pending") return "border border-dashed border-warn/70 bg-warn-soft text-ink";
  if (s === "completed") return "bg-sand text-ink-muted";
  if (s === "no_show") return "bg-danger-soft text-danger line-through";
  if (s === "checked_in" || s === "in_service") return "bg-brass-soft text-ink ring-1 ring-brass/50";
  return "bg-action text-deep";
}

export default async function StudioCalendar({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const ws = await requireWorkspace("calendar.view");
  const today = todayInZone(ws.timezone);
  const date = sp.date && isValidYmd(sp.date) ? sp.date : today;
  const view = sp.view === "week" ? "week" : "day";
  const allStaff = all<{ id: string; display_name: string }>(
    `SELECT id, display_name FROM staff WHERE org_id = ? AND active = 1 ${ws.role === "barber" ? "AND id = ?" : ""} ORDER BY display_name`,
    ...(ws.role === "barber" && ws.staffId ? [ws.orgId, ws.staffId] : [ws.orgId]),
  );
  const tone = new Map(allStaff.map((s, i) => [s.id, STAFF_TONES[i % STAFF_TONES.length]]));
  const staffSel = allStaff.find((s) => s.id === sp.staff)?.id ?? (ws.role === "barber" ? ws.staffId : null);
  const staff = staffSel ? allStaff.filter((s) => s.id === staffSel) : allStaff;

  // The days on screen: one, or Monday to Sunday of the chosen week.
  const monday = addDays(date, -((weekdayOf(date) + 6) % 7));
  const days = view === "week" ? Array.from({ length: 7 }, (_, i) => addDays(monday, i)) : [date];
  const hoursRows = all<{ weekday: number; open_min: number; close_min: number }>(`SELECT weekday, open_min, close_min FROM location_hours WHERE location_id = ?`, ws.locationId);
  const hoursOf = (d: string) => hoursRows.find((h) => h.weekday === weekdayOf(d));
  const openDays = days.map(hoursOf).filter(Boolean) as { open_min: number; close_min: number }[];
  const open = openDays.length ? Math.min(...openDays.map((h) => h.open_min)) : 540;
  const close = openDays.length ? Math.max(...openDays.map((h) => h.close_min)) : 1260;
  const height = (close - open) * PX;

  const from = zonedToUtc(days[0], 0, ws.timezone).toISOString();
  const to = zonedToUtc(addDays(days[days.length - 1], 1), 0, ws.timezone).toISOString();
  const appts = all<Appt>(
    `SELECT a.id, a.staff_id, a.start_at, a.end_at, a.status, sv.name AS service, u.name AS who, a.guest_label
     FROM appointments a JOIN services sv ON sv.id = a.service_id LEFT JOIN users u ON u.id = a.customer_user_id
     WHERE a.org_id = ? AND a.start_at < ? AND a.end_at > ? AND a.status NOT IN ('declined','cancelled','expired') ORDER BY a.start_at`,
    ws.orgId, to, from,
  ).filter((a) => staff.some((s) => s.id === a.staff_id));
  const blocks = all<Block>(
    `SELECT id, staff_id, start_at, end_at, source_label, note FROM external_blocks WHERE location_id = ? AND start_at < ? AND end_at > ? ORDER BY start_at`,
    ws.locationId, to, from,
  ).filter((b) => staff.some((s) => s.id === b.staff_id));

  const dayOf = (iso: string) => todayInZone(ws.timezone, new Date(iso));
  const minOf = (iso: string) => minutesInZone(new Date(iso), ws.timezone);
  const top = (iso: string, d: string) => (Math.max(dayOf(iso) < d ? 0 : minOf(iso), open) - open) * PX;
  const span = (s: string, e: string, d: string) => {
    const sm = Math.max(dayOf(s) < d ? 0 : minOf(s), open);
    const em = Math.min(dayOf(e) > d ? 1440 : minOf(e), close);
    return Math.max((em - sm) * PX, 20);
  };
  const nowMin = minutesInZone(new Date(), ws.timezone);
  const canBook = can(ws.role, "bookings.manage");
  const canBlock = can(ws.role, "blocks.manage");

  // Day stats: bookings, requests, and how full the chairs are.
  const live = appts.filter((a) => a.status !== "no_show");
  const capacity = days.reduce((sum, d) => {
    const h = hoursOf(d);
    if (!h) return sum;
    return sum + staff.reduce((s2, st) => { const w = staffWindow(st.id, d, h); return s2 + (w ? w.end - w.start : 0); }, 0);
  }, 0);
  const booked = live.reduce((m, a) => m + (Date.parse(a.end_at) - Date.parse(a.start_at)) / 60000, 0);
  const util = capacity ? Math.round((booked / capacity) * 100) : 0;

  const href = (patch: Partial<SP>) => {
    const p = new URLSearchParams({ date, view, ...(staffSel && ws.role !== "barber" ? { staff: staffSel } : {}), ...patch } as Record<string, string>);
    for (const [k, v] of [...p.entries()]) if (!v || (k === "view" && v === "day")) p.delete(k);
    return `/studio/calendar?${p}`;
  };
  const step = view === "week" ? 7 : 1;
  const title = view === "week" ? `${formatYmd(days[0])} – ${formatYmd(days[6])}` : formatYmd(date);

  // Columns: barbers on the day view, days on the week view.
  const columns = view === "day"
    ? staff.map((s) => ({ key: s.id, label: s.display_name, day: date, staffIds: [s.id], tone: tone.get(s.id)! }))
    : days.map((d) => ({ key: d, label: formatYmd(d), day: d, staffIds: staff.map((s) => s.id), tone: "" }));

  return (
    <>
      <PageHeader
        title="Calendar"
        description={`${title} · shop time (${ws.timezone.replace("_", " ")})`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-full bg-paper p-1 ring-1 ring-line" role="group" aria-label="View">
              {(["day", "week"] as const).map((v) => (
                <Link key={v} href={href({ view: v })} aria-current={view === v ? "true" : undefined} className={cx("rounded-full px-3.5 py-1.5 text-sm capitalize", view === v ? "bg-ink text-ivory" : "text-ink-muted hover:text-ink")}>{v}</Link>
              ))}
            </div>
            <div className="flex items-center gap-1">
              <Link href={href({ date: addDays(date, -step) })} className={buttonClass({ variant: "secondary", size: "sm" })} aria-label={`Previous ${view}`}><ChevronLeft aria-hidden="true" className="size-4" /></Link>
              <Link href={href({ date: today })} className={buttonClass({ variant: "secondary", size: "sm" })}>Today</Link>
              <Link href={href({ date: addDays(date, step) })} className={buttonClass({ variant: "secondary", size: "sm" })} aria-label={`Next ${view}`}><ChevronRight aria-hidden="true" className="size-4" /></Link>
            </div>
            {canBook && <Link href={`/studio/bookings/new?date=${date >= today ? date : today}${staffSel ? `&staff=${staffSel}` : ""}`} className={buttonClass({ size: "sm" })}><Plus aria-hidden="true" className="size-4" />New booking</Link>}
          </div>
        }
      />

      <div className="mb-5 flex flex-wrap items-center gap-3">
        <dl className="flex flex-wrap gap-2">
          {[
            ["Bookings", String(live.length)],
            ["Waiting to accept", String(appts.filter((a) => a.status === "pending").length)],
            ["Chairs booked", `${util}%`],
            ["Blocked", String(blocks.length)],
          ].map(([k, v]) => (
            <div key={k} className="rounded-2xl border border-line bg-paper px-4 py-2">
              <dt className="text-[11px] text-ink-muted">{k}</dt>
              <dd className="font-display text-[22px] leading-tight tabular">{v}</dd>
            </div>
          ))}
        </dl>
        {ws.role !== "barber" && allStaff.length > 1 && (
          <div className="ml-auto flex flex-wrap gap-1.5" role="group" aria-label="Barber">
            {[{ id: "", display_name: "Everyone" }, ...allStaff].map((s) => (
              <Link key={s.id || "all"} href={href({ staff: s.id })} aria-current={(staffSel ?? "") === s.id ? "true" : undefined}
                className={cx("inline-flex min-h-9 items-center gap-2 rounded-full border px-3 text-sm", (staffSel ?? "") === s.id ? "border-ink bg-ink text-ivory" : "border-line-strong bg-paper hover:border-ink")}>
                {s.id && <span aria-hidden="true" className="size-2.5 rounded-full" style={{ background: tone.get(s.id) }} />}{s.display_name}
              </Link>
            ))}
          </div>
        )}
      </div>

      {openDays.length === 0 ? (
        <Card className="p-8 text-ink-muted">The shop is closed {view === "week" ? "all this week" : "on this day"}.</Card>
      ) : (
        <Card className="overflow-x-auto p-0">
          <div className="grid min-w-[44rem]" style={{ gridTemplateColumns: `4rem repeat(${columns.length}, minmax(${view === "week" ? "7.5rem" : "10rem"}, 1fr))` }}>
            <div className="sticky left-0 z-20 border-b border-line bg-paper" />
            {columns.map((c) => (
              <div key={c.key} className={cx("border-b border-l border-line px-3 py-2.5 text-sm font-semibold", c.day === today && view === "week" && "bg-brass-soft/50")}>
                {view === "week" ? (
                  <><Link href={href({ view: "day", date: c.day })} className="hover:underline">{c.day === today ? `Today · ${c.label.split(",")[1] ?? c.label}` : c.label}</Link>
                    {!hoursOf(c.day) && <span className="ml-1.5 text-[12px] font-normal text-ink-muted">Closed</span>}</>
                ) : (
                  <span className="inline-flex items-center gap-2"><span aria-hidden="true" className="size-2.5 rounded-full" style={{ background: c.tone }} />{c.label}</span>
                )}
              </div>
            ))}
            <div className="sticky left-0 z-20 bg-paper" style={{ height }}>
              {Array.from({ length: Math.floor((close - open) / 60) + 1 }, (_, i) => open + i * 60).map((m) => (
                <span key={m} className="tabular absolute right-2 -translate-y-1/2 text-[11px] text-ink-muted" style={{ top: (m - open) * PX }}>{minutesToLabel(m)}</span>
              ))}
            </div>
            {columns.map((c) => {
              const h = hoursOf(c.day);
              const win = h && c.staffIds.length === 1 ? staffWindow(c.staffIds[0], c.day, h) : h ? { start: h.open_min, end: h.close_min } : null;
              const colAppts = appts.filter((a) => c.staffIds.includes(a.staff_id) && dayOf(a.start_at) === c.day);
              const colBlocks = blocks.filter((b) => c.staffIds.includes(b.staff_id) && dayOf(b.start_at) <= c.day && dayOf(new Date(Date.parse(b.end_at) - 1).toISOString()) >= c.day);
              const cells = win && canBook && c.day >= today
                ? Array.from({ length: Math.floor((win.end - win.start) / CELL) }, (_, i) => win.start + i * CELL).filter((m) => c.day > today || m > nowMin)
                : [];
              return (
                <div key={c.key} className="relative border-l border-line" style={{ height, backgroundImage: `repeating-linear-gradient(to bottom, transparent 0, transparent ${60 * PX - 1}px, #2c2d25 ${60 * PX - 1}px, #2c2d25 ${60 * PX}px)` }}>
                  {/* Hours the column is not working: hatched */}
                  {(!win ? [[open, close]] : [[open, win.start], [win.end, close]]).filter(([s, e]) => e > s).map(([s, e]) => (
                    <div key={s} aria-hidden="true" className="absolute inset-x-0 bg-[repeating-linear-gradient(135deg,rgb(255_251_244/0.06)_0,rgb(255_251_244/0.06)_6px,transparent_6px,transparent_12px)]" style={{ top: (s - open) * PX, height: (e - s) * PX }} />
                  ))}
                  {cells.map((m) => (
                    <Link
                      key={m}
                      href={`/studio/bookings/new?date=${c.day}&time=${minutesToLabel(m)}${c.staffIds.length === 1 ? `&staff=${c.staffIds[0]}` : ""}`}
                      aria-label={`New booking ${formatYmd(c.day)} ${minutesToLabel(m)}${view === "day" ? ` with ${c.label}` : ""}`}
                      className="group absolute inset-x-0 z-0 flex items-center px-2 text-[11px] text-transparent hover:bg-bone/10 hover:text-ink-muted focus-visible:bg-bone/10 focus-visible:text-ink-muted"
                      style={{ top: (m - open) * PX, height: CELL * PX }}
                    >
                      <Plus aria-hidden="true" className="mr-1 size-3" />{minutesToLabel(m)}
                    </Link>
                  ))}
                  {c.day === today && nowMin >= open && nowMin <= close && (
                    <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 z-20 h-0.5 bg-danger/80" style={{ top: (nowMin - open) * PX }}>
                      <span className="absolute -left-1 -top-[3px] size-2 rounded-full bg-danger" />
                    </div>
                  )}
                  {colBlocks.map((b) => (
                    <div key={`${b.id}-${c.day}`} className="absolute inset-x-1.5 z-10 overflow-hidden rounded-lg border border-dashed border-line-strong bg-sand/90 px-2 py-1 text-xs" style={{ top: top(b.start_at, c.day), height: span(b.start_at, b.end_at, c.day) }}>
                      <p className="font-medium">{b.source_label === "Time off" ? `Time off${b.note && b.note !== "Time off" ? ` · ${b.note}` : ""}` : `Blocked · ${b.source_label}`}</p>
                      {view === "week" && staff.length > 1 && <p className="truncate text-ink-muted">{allStaff.find((s) => s.id === b.staff_id)?.display_name}</p>}
                    </div>
                  ))}
                  {colAppts.map((a) => (
                    <Link
                      key={a.id}
                      href={`/studio/bookings/${a.id}`}
                      className={cx("absolute inset-x-1.5 z-10 overflow-hidden rounded-lg px-2 py-1 text-xs shadow-soft transition hover:z-30 hover:-translate-y-px hover:shadow-lg", apptClass(a.status))}
                      style={{ top: top(a.start_at, c.day), height: span(a.start_at, a.end_at, c.day), borderLeft: view === "week" && staff.length > 1 ? `4px solid ${tone.get(a.staff_id)}` : undefined }}
                    >
                      <p className="truncate font-medium">{a.service}</p>
                      <p className="truncate opacity-85">{formatTime(a.start_at, ws.timezone)} · {(a.who ?? a.guest_label ?? "Guest").split(" ")[0]}{view === "day" ? ` · ${STATUS_LABEL[a.status]}` : ""}</p>
                    </Link>
                  ))}
                </div>
              );
            })}
          </div>
        </Card>
      )}

      <div className="mt-4 flex flex-wrap gap-4 text-[12px] text-ink-muted">
        <span className="inline-flex items-center gap-1.5"><span className="size-3 rounded bg-action" />Confirmed</span>
        <span className="inline-flex items-center gap-1.5"><span className="size-3 rounded border border-dashed border-warn/70 bg-warn-soft" />Waiting to accept</span>
        <span className="inline-flex items-center gap-1.5"><span className="size-3 rounded bg-brass-soft ring-1 ring-brass/50" />In the chair</span>
        <span className="inline-flex items-center gap-1.5"><span className="size-3 rounded border border-dashed border-line-strong bg-sand" />Blocked or time off</span>
        {canBook && <span>Click an empty slot to book it.</span>}
      </div>

      {canBlock && (
        <details className="group mt-8 rounded-[var(--radius-card)] border border-line bg-paper shadow-[var(--shadow-soft)]">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-3 p-6">
            <span>
              <span className="block font-sans text-[17px] font-semibold">Block time or record an outside booking</span>
              <span className="text-sm text-ink-muted">Phone, another app or personal time: block it so nobody can book over it.</span>
            </span>
            <span aria-hidden="true" className="text-2xl text-brass transition-transform group-open:rotate-45">+</span>
          </summary>
          <div className="grid gap-6 border-t border-line p-6 lg:grid-cols-2">
            <ActionForm action={addBlock} resetOnOk className="grid gap-3 sm:grid-cols-2">
              <Field label="Barber" htmlFor="b-staff">
                <Select id="b-staff" name="staffId" required defaultValue={staffSel ?? undefined}>
                  {allStaff.map((s) => <option key={s.id} value={s.id}>{s.display_name}</option>)}
                </Select>
              </Field>
              <Field label="Date" htmlFor="b-date"><Input id="b-date" name="date" type="date" defaultValue={date} required /></Field>
              <Field label="From" htmlFor="b-start"><Input id="b-start" name="start" type="time" required step={300} /></Field>
              <Field label="To" htmlFor="b-end"><Input id="b-end" name="end" type="time" required step={300} /></Field>
              <Field label="Source" htmlFor="b-src">
                <Select id="b-src" name="source">
                  <option>Other booking app</option>
                  <option>Phone</option>
                  <option>Messaging app</option>
                  <option>Personal time</option>
                </Select>
              </Field>
              <Field label="Note" htmlFor="b-note" optional><Input id="b-note" name="note" maxLength={200} autoComplete="off" /></Field>
              <div className="sm:col-span-2"><SubmitButton pendingLabel="Adding…">Block time</SubmitButton></div>
            </ActionForm>
            <div>
              <h3 className="text-sm font-semibold">Blocks {view === "week" ? "this week" : "on this day"}</h3>
              {blocks.length === 0 ? (
                <p className="mt-2 text-sm text-ink-muted">None.</p>
              ) : (
                <ul className="mt-2 divide-y divide-line text-sm">
                  {blocks.map((b) => (
                    <li key={b.id} className="flex items-center justify-between gap-3 py-2">
                      <span>
                        {allStaff.find((s) => s.id === b.staff_id)?.display_name} · {formatYmd(dayOf(b.start_at))} {formatTime(b.start_at, ws.timezone)}–{formatTime(b.end_at, ws.timezone)} · {b.source_label}
                      </span>
                      <form action={removeBlock}>
                        <input type="hidden" name="id" value={b.id} />
                        <button className="rounded-full px-3 py-1.5 text-danger hover:bg-danger-soft">Remove</button>
                      </form>
                    </li>
                  ))}
                </ul>
              )}
              <p className="mt-4 text-[13px] text-ink-muted">Whole days off and weekly working hours live in <Link href="/studio/schedule" className="underline underline-offset-4 hover:text-ink">Team schedule</Link>.</p>
            </div>
          </div>
        </details>
      )}
    </>
  );
}
