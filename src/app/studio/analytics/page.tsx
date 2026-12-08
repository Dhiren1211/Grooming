import Link from "next/link";
import type { Metadata } from "next";
import { Card, PageHeader, cx } from "@/components/ui";
import { requireWorkspace } from "@/lib/permissions";
import { all, get } from "@/lib/db";
import { addDays, formatYmd, todayInZone, zonedToUtc } from "@/lib/time";
import { formatMoney } from "@/lib/money";

export const metadata: Metadata = { title: "Studio · Analytics" };

/** Horizontal bars: one hue, value labels at the end, so the numbers read without a legend. */
function Bars({ rows, format }: { rows: { label: string; value: number }[]; format: (n: number) => string }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <ul className="flex flex-col gap-2.5">
      {rows.map((r) => (
        <li key={r.label} className="grid grid-cols-[8rem_minmax(0,1fr)_auto] items-center gap-3 text-sm">
          <span className="truncate text-charcoal">{r.label}</span>
          <span className="h-2.5 overflow-hidden rounded-full bg-sand"><span className="block h-full rounded-full bg-brass" style={{ width: `${(r.value / max) * 100}%` }} /></span>
          <span className="tabular min-w-14 text-right font-medium">{format(r.value)}</span>
        </li>
      ))}
    </ul>
  );
}

export default async function AnalyticsPage({ searchParams }: { searchParams: Promise<{ range?: string }> }) {
  const { range } = await searchParams;
  const ws = await requireWorkspace("analytics.view");
  const days = range === "7" ? 7 : range === "90" ? 90 : 30;
  const today = todayInZone(ws.timezone);
  const startDay = addDays(today, -(days - 1));
  const from = zonedToUtc(startDay, 0, ws.timezone).toISOString();
  const to = zonedToUtc(addDays(today, 1), 0, ws.timezone).toISOString();
  const prevFrom = zonedToUtc(addDays(startDay, -days), 0, ws.timezone).toISOString();

  const count = (status: string, a = from, b = to) => get<{ n: number }>(`SELECT COUNT(*) AS n FROM appointments WHERE org_id = ? AND status = ? AND start_at >= ? AND start_at < ?`, ws.orgId, status, a, b)!.n;
  const completed = count("completed");
  const noShows = count("no_show");
  const cancelled = count("cancelled");
  const prevCompleted = count("completed", prevFrom, from);
  const revenue = get<{ s: number }>(`SELECT COALESCE(SUM(amount_minor), 0) AS s FROM payments WHERE org_id = ? AND state IN ('paid','reconciled') AND created_at >= ? AND created_at < ?`, ws.orgId, from, to)!.s;
  const prevRevenue = get<{ s: number }>(`SELECT COALESCE(SUM(amount_minor), 0) AS s FROM payments WHERE org_id = ? AND state IN ('paid','reconciled') AND created_at >= ? AND created_at < ?`, ws.orgId, prevFrom, from)!.s;
  const walkins = get<{ n: number }>(`SELECT COUNT(*) AS n FROM queue_tickets WHERE location_id = ? AND status = 'completed' AND finished_at >= ? AND finished_at < ?`, ws.locationId, from, to)!.n;
  const rating = get<{ r: number | null; n: number }>(`SELECT ROUND(AVG(rating), 2) AS r, COUNT(*) AS n FROM reviews WHERE org_id = ? AND status = 'published'`, ws.orgId)!;
  const repeat = get<{ total: number; repeaters: number }>(
    `SELECT COUNT(*) AS total, SUM(CASE WHEN n > 1 THEN 1 ELSE 0 END) AS repeaters FROM (SELECT customer_user_id, COUNT(*) AS n FROM appointments WHERE org_id = ? AND status = 'completed' AND customer_user_id IS NOT NULL GROUP BY customer_user_id)`,
    ws.orgId,
  )!;
  const booked = completed + noShows;
  const byService = all<{ label: string; value: number }>(
    `SELECT sv.name AS label, COUNT(*) AS value FROM appointments a JOIN services sv ON sv.id = a.service_id WHERE a.org_id = ? AND a.status = 'completed' AND a.start_at >= ? AND a.start_at < ? GROUP BY sv.name ORDER BY value DESC LIMIT 6`,
    ws.orgId, from, to,
  );
  const byStaff = all<{ label: string; value: number }>(
    `SELECT st.display_name AS label, COALESCE(SUM(p.amount_minor), 0) AS value FROM staff st LEFT JOIN appointments a ON a.staff_id = st.id AND a.status = 'completed' AND a.start_at >= ? AND a.start_at < ?
     LEFT JOIN payments p ON p.appointment_id = a.id AND p.state IN ('paid','reconciled') WHERE st.org_id = ? AND st.active = 1 GROUP BY st.id ORDER BY value DESC`,
    from, to, ws.orgId,
  );
  // Busiest hours from completed and upcoming appointments, in shop time.
  const starts = all<{ start_at: string }>(`SELECT start_at FROM appointments WHERE org_id = ? AND status IN ('completed','confirmed','checked_in','in_service') AND start_at >= ? AND start_at < ?`, ws.orgId, from, to);
  const hourFmt = new Intl.DateTimeFormat("en", { hour: "numeric", hourCycle: "h23", timeZone: ws.timezone });
  const hours = new Map<number, number>();
  for (const s of starts) {
    const h = Number(hourFmt.format(new Date(s.start_at)));
    hours.set(h, (hours.get(h) ?? 0) + 1);
  }
  const hourRows = Array.from({ length: 12 }, (_, i) => i + 9).map((h) => ({ h, n: hours.get(h) ?? 0 }));
  const hourMax = Math.max(1, ...hourRows.map((r) => r.n));
  // Daily revenue for the sparkline columns.
  const daily = all<{ d: string; s: number }>(`SELECT substr(created_at, 1, 10) AS d, SUM(amount_minor) AS s FROM payments WHERE org_id = ? AND state IN ('paid','reconciled') AND created_at >= ? AND created_at < ? GROUP BY d`, ws.orgId, from, to);
  const dayMap = new Map(daily.map((r) => [r.d, r.s]));
  const cols = Array.from({ length: days }, (_, i) => addDays(startDay, i)).map((d) => ({ d, s: dayMap.get(d) ?? 0 }));
  const colMax = Math.max(1, ...cols.map((c) => c.s));
  const delta = (now: number, prev: number) => (prev === 0 ? (now > 0 ? "new" : "—") : `${now >= prev ? "+" : ""}${Math.round(((now - prev) / prev) * 100)}%`);

  const kpis = [
    { k: "Revenue", v: formatMoney(revenue, ws.currency), d: delta(revenue, prevRevenue) },
    { k: "Completed visits", v: String(completed), d: delta(completed, prevCompleted) },
    { k: "Walk-ins served", v: String(walkins), d: null },
    { k: "No-show rate", v: booked ? `${Math.round((noShows / booked) * 100)}%` : "—", d: null },
    { k: "Repeat customers", v: repeat.total ? `${Math.round(((repeat.repeaters ?? 0) / repeat.total) * 100)}%` : "—", d: null },
    { k: "Average rating", v: rating.r ? `${rating.r} ★` : "—", d: rating.n ? `${rating.n} reviews` : null },
  ];

  return (
    <>
      <PageHeader eyebrow="Analytics" title="How the shop is doing" description={`${formatYmd(startDay)} – ${formatYmd(today)}. Figures come from bookings, the queue and payments you record; nothing is estimated.`} />
      <div className="mb-6 flex gap-2 text-sm">
        {[["7", "7 days"], ["30", "30 days"], ["90", "90 days"]].map(([v, l]) => (
          <Link key={v} href={`/studio/analytics?range=${v}`} className={cx("rounded-full px-3 py-1.5", String(days) === v ? "bg-ink text-ivory" : "text-ink-muted hover:text-ink")}>{l}</Link>
        ))}
      </div>
      <dl className="mb-8 grid grid-cols-2 gap-px overflow-hidden rounded-[var(--radius-card)] border border-line bg-line md:grid-cols-3 xl:grid-cols-6">
        {kpis.map((x) => (
          <div key={x.k} className="bg-paper p-5">
            <dt className="text-[13px] text-ink-muted">{x.k}</dt>
            <dd className="mt-2 text-[26px] font-medium leading-none tabular">{x.v}</dd>
            {x.d && <dd className="mt-2 text-[12px] text-ink-muted">{x.d}{x.d.endsWith("%") ? " vs previous period" : ""}</dd>}
          </div>
        ))}
      </dl>

      <Card className="mb-6 p-6">
        <div className="flex items-baseline justify-between">
          <h2 className="font-display text-[24px]">Revenue by day</h2>
          <span className="text-sm text-ink-muted">Peak {formatMoney(colMax === 1 ? 0 : colMax, ws.currency)}</span>
        </div>
        <div className="mt-5 flex h-40 items-end gap-[3px]" role="img" aria-label={`Daily revenue over ${days} days, total ${formatMoney(revenue, ws.currency)}`}>
          {cols.map((c) => (
            <span key={c.d} title={`${formatYmd(c.d)}: ${formatMoney(c.s, ws.currency)}`} className={cx("min-w-0 flex-1 rounded-t-sm", c.s ? "bg-brass" : "bg-sand")} style={{ height: `${Math.max(3, (c.s / colMax) * 100)}%` }} />
          ))}
        </div>
        <div className="mt-2 flex justify-between text-[11px] text-ink-muted"><span>{formatYmd(startDay)}</span><span>{formatYmd(today)}</span></div>
      </Card>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="p-6">
          <h2 className="mb-4 font-display text-[22px]">Top services</h2>
          {byService.length ? <Bars rows={byService} format={(n) => String(n)} /> : <p className="text-sm text-ink-muted">No completed visits in this period.</p>}
        </Card>
        <Card className="p-6">
          <h2 className="mb-4 font-display text-[22px]">Revenue by barber</h2>
          {byStaff.length ? <Bars rows={byStaff} format={(n) => formatMoney(n, ws.currency)} /> : <p className="text-sm text-ink-muted">No team yet.</p>}
        </Card>
        <Card className="p-6">
          <h2 className="mb-4 font-display text-[22px]">Busiest hours</h2>
          <div className="flex h-36 items-end gap-1.5" role="img" aria-label="Appointments by starting hour">
            {hourRows.map((r) => (
              <div key={r.h} className="flex min-w-0 flex-1 flex-col items-center gap-1">
                <span className={cx("w-full rounded-t-sm", r.n ? "bg-brass" : "bg-sand")} style={{ height: `${Math.max(4, (r.n / hourMax) * 110)}px` }} title={`${r.h}:00 — ${r.n}`} />
                <span className="text-[10px] tabular text-ink-muted">{r.h}</span>
              </div>
            ))}
          </div>
          <p className="mt-3 text-[12px] text-ink-muted">Cancelled in period: {cancelled}. Use quiet hours for walk-ins or a waitlist offer.</p>
        </Card>
      </div>
    </>
  );
}
