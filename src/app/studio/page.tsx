import Link from "next/link";
import type { Metadata } from "next";
import { EmptyState, Notice, PageHeader, ButtonLink } from "@/components/ui";
import { requireWorkspace } from "@/lib/permissions";
import { expireStale } from "@/lib/booking";
import { activeTickets, waitEstimate } from "@/lib/queue";
import { addDays, minutesInZone, todayInZone, zonedToUtc } from "@/lib/time";
import { get, nowIso } from "@/lib/db";
import { AppointmentRow, TicketRow, loadAppointments } from "./components";
import { DaySummary } from "./day-summary";

export const metadata: Metadata = { title: "Studio · Today" };

export default async function StudioToday({ searchParams }: { searchParams: Promise<{ denied?: string; welcome?: string }> }) {
  const { denied, welcome } = await searchParams;
  const ws = await requireWorkspace("dashboard.view");
  expireStale();
  const today = todayInZone(ws.timezone);
  const from = zonedToUtc(today, 0, ws.timezone).toISOString();
  const to = zonedToUtc(addDays(today, 1), 0, ws.timezone).toISOString();
  const mineOnly = ws.role === "barber";
  const todays = loadAppointments(
    ws,
    `a.start_at >= ? AND a.start_at < ? AND a.status NOT IN ('declined','cancelled','expired')${mineOnly ? " AND a.staff_id = ?" : ""}`,
    from,
    to,
    ...(mineOnly && ws.staffId ? [ws.staffId] : []),
  );
  const pending = loadAppointments(ws, `a.status = 'pending'${mineOnly ? " AND a.staff_id = ?" : ""}`, ...(mineOnly && ws.staffId ? [ws.staffId] : []));
  const tickets = activeTickets(ws.locationId);
  const served = get<{ n: number }>(
    `SELECT COUNT(*) AS n FROM queue_tickets WHERE location_id = ? AND status = 'completed' AND finished_at >= ?`,
    ws.locationId,
    from,
  )!.n;
  const nowStamp = nowIso();
  const upcoming = todays.filter((a) => a.end_at > nowStamp);
  const nowMin = minutesInZone(new Date(), ws.timezone);

  const stats = [
    { label: mineOnly ? "Your appointments today" : "Appointments today", value: todays.length },
    { label: "Requests awaiting answer", value: pending.length },
    { label: "In the queue now", value: tickets.length },
    { label: "Walk-ins served today", value: served },
  ];

  return (
    <>
      <PageHeader
        eyebrow={new Intl.DateTimeFormat("en", { weekday: "long", day: "numeric", month: "long", timeZone: ws.timezone }).format(new Date())}
        title={`Good ${nowMin < 720 ? "morning" : nowMin < 1080 ? "afternoon" : "evening"}, ${ws.user.name.split(" ")[0]}`}
        actions={<ButtonLink href="/studio/queue">Add walk-in</ButtonLink>}
      />
      {welcome && <div className="mb-6"><Notice tone="green" title="Your shop is live in the studio">Check your services and hours in Settings. The verified badge appears once the Tonsor team checks your business registration.</Notice></div>}
      {denied && <div className="mb-6"><Notice tone="warn">Your role doesn’t include that page. Ask the shop owner if you need access.</Notice></div>}

      <dl className="mb-12 grid grid-cols-2 gap-px overflow-hidden rounded-[var(--radius-card)] border border-line bg-line shadow-[var(--shadow-soft)] lg:grid-cols-4">
        {stats.map((s, i) => (
          <div key={s.label} className={i === 1 && s.value > 0 ? "bg-ink p-6 text-ivory" : "bg-paper p-6"}>
            <dt className={i === 1 && s.value > 0 ? "text-[13px] text-brass-light" : "text-[13px] text-ink-muted"}>{s.label}</dt>
            <dd className="tabular mt-3 text-[44px] font-medium leading-none tracking-[-0.03em]">{s.value}</dd>
          </div>
        ))}
      </dl>

      <DaySummary />

      <div className="grid gap-8 xl:grid-cols-[1.3fr_1fr]">
        <section aria-labelledby="sched">
          <div className="mb-3 flex items-baseline justify-between">
            <h2 id="sched" className="text-[28px] leading-tight">Still to come today</h2>
            <Link href="/studio/calendar" className="text-sm font-medium text-ink underline decoration-brass/50 decoration-1 underline-offset-4 transition-colors hover:decoration-ink">Calendar</Link>
          </div>
          {upcoming.length === 0 ? (
            <EmptyState title="Nothing else booked today">New requests and walk-ins will show up here.</EmptyState>
          ) : (
            <ul className="flex flex-col gap-2">{upcoming.map((a) => <AppointmentRow key={a.id} a={a} ws={ws} />)}</ul>
          )}

          {pending.filter((p) => !todays.some((t) => t.id === p.id)).length > 0 && (
            <>
              <h2 className="mb-3 mt-8 text-[28px] leading-tight">Requests for other days</h2>
              <ul className="flex flex-col gap-2">
                {pending.filter((p) => !todays.some((t) => t.id === p.id)).map((a) => <AppointmentRow key={a.id} a={a} ws={ws} showDate />)}
              </ul>
            </>
          )}
        </section>

        <section aria-labelledby="q">
          <div className="mb-3 flex items-baseline justify-between">
            <h2 id="q" className="text-[28px] leading-tight">Queue</h2>
            <Link href="/studio/queue" className="text-sm font-medium text-ink underline decoration-brass/50 decoration-1 underline-offset-4 transition-colors hover:decoration-ink">Manage queue</Link>
          </div>
          {tickets.length === 0 ? (
            <EmptyState title="No one waiting">Add a walk-in when someone arrives without a booking.</EmptyState>
          ) : (
            <ul className="flex flex-col gap-2">{tickets.map((t) => <TicketRow key={t.id} t={t} wait={waitEstimate(t, tickets)} ws={ws} />)}</ul>
          )}
        </section>
      </div>
    </>
  );
}
