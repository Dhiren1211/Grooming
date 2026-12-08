import Link from "next/link";
import type { Metadata } from "next";
import { Plus, Search } from "lucide-react";
import { EmptyState, Input, PageHeader, Select, buttonClass, cx } from "@/components/ui";
import { requireWorkspace, can } from "@/lib/permissions";
import { expireStale, sendDueReminders } from "@/lib/booking";
import { all, get, nowIso } from "@/lib/db";
import { addDays, formatYmd, todayInZone, zonedToUtc } from "@/lib/time";
import { AppointmentRow, loadAppointments, type StudioAppt } from "../components";

export const metadata: Metadata = { title: "Studio · Bookings" };

const TABS = {
  requests: { label: "Requests", where: "a.status = 'pending'" },
  today: { label: "Today", where: "a.start_at >= ? AND a.start_at < ? AND a.status NOT IN ('declined','expired')" },
  upcoming: { label: "Upcoming", where: "a.status IN ('confirmed','checked_in','in_service') AND a.end_at >= ?" },
  past: { label: "Past & closed", where: "(a.end_at < ? OR a.status IN ('completed','cancelled','declined','no_show','expired'))" },
} as const;
type Tab = keyof typeof TABS;

type SP = { tab?: string; mine?: string; q?: string; staff?: string };

export default async function StudioBookings({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const ws = await requireWorkspace("dashboard.view");
  expireStale();
  sendDueReminders();
  const tab = (Object.keys(TABS) as Tab[]).find((k) => k === sp.tab) ?? "requests";
  const today = todayInZone(ws.timezone);
  const dayFrom = zonedToUtc(today, 0, ws.timezone).toISOString();
  const dayTo = zonedToUtc(addDays(today, 1), 0, ws.timezone).toISOString();
  const now = nowIso();
  const paramsFor = (t: Tab): string[] => (t === "requests" ? [] : t === "today" ? [dayFrom, dayTo] : [now]);

  const team = all<{ id: string; display_name: string }>(`SELECT id, display_name FROM staff WHERE org_id = ? AND active = 1 ORDER BY display_name`, ws.orgId);
  const staffFilter = ws.role === "barber" ? ws.staffId : sp.mine === "1" && ws.staffId ? ws.staffId : team.find((t) => t.id === sp.staff)?.id ?? null;
  const q = (sp.q ?? "").trim().toLowerCase();

  const scope = (t: Tab) => {
    let where: string = TABS[t].where;
    const params: string[] = paramsFor(t);
    if (staffFilter) { where += " AND a.staff_id = ?"; params.push(staffFilter); }
    if (q) { where += " AND (lower(COALESCE(u.name, a.guest_label, '')) LIKE ? OR lower(sv.name) LIKE ? OR COALESCE(a.guest_phone, '') LIKE ?)"; params.push(`%${q}%`, `%${q}%`, `%${q}%`); }
    return { where, params };
  };
  const counts = Object.fromEntries(
    (Object.keys(TABS) as Tab[]).map((t) => {
      const { where, params } = scope(t);
      return [t, get<{ n: number }>(`SELECT COUNT(*) AS n FROM appointments a JOIN services sv ON sv.id = a.service_id LEFT JOIN users u ON u.id = a.customer_user_id WHERE a.org_id = ? AND ${where}`, ws.orgId, ...params)!.n];
    }),
  ) as Record<Tab, number>;
  const { where, params } = scope(tab);
  const rows = loadAppointments(ws, where, ...params);
  const list = tab === "past" ? rows.reverse().slice(0, 100) : rows;

  // Group by day so a long list reads like a diary.
  const groups = new Map<string, StudioAppt[]>();
  for (const a of list) {
    const d = todayInZone(ws.timezone, new Date(a.start_at));
    groups.set(d, [...(groups.get(d) ?? []), a]);
  }
  const link = (patch: Partial<SP>) => {
    const p = new URLSearchParams({ tab, ...(sp.q ? { q: sp.q } : {}), ...(sp.staff ? { staff: sp.staff } : {}), ...(sp.mine ? { mine: sp.mine } : {}), ...patch } as Record<string, string>);
    for (const [k, v] of [...p.entries()]) if (!v) p.delete(k);
    return `/studio/bookings?${p}`;
  };

  return (
    <>
      <PageHeader
        title="Bookings"
        description="Every booking in one place. Open one to move it, add team notes, take payment or see its history."
        actions={can(ws.role, "bookings.manage") ? <Link href="/studio/bookings/new" className={buttonClass({ size: "sm" })}><Plus aria-hidden="true" className="size-4" />New booking</Link> : undefined}
      />

      <div className="mb-4 flex flex-wrap items-center gap-2" role="tablist" aria-label="Booking views">
        {(Object.keys(TABS) as Tab[]).map((k) => (
          <Link key={k} role="tab" aria-selected={k === tab} href={link({ tab: k })}
            className={cx("inline-flex min-h-10 items-center gap-2 rounded-full px-4 py-2 text-sm", k === tab ? "bg-ink text-ivory" : "bg-paper text-charcoal ring-1 ring-line hover:ring-charcoal")}>
            {TABS[k].label}
            <span className={cx("tabular rounded-full px-1.5 text-[12px]", k === tab ? "bg-ivory/15" : k === "requests" && counts[k] > 0 ? "bg-warn-soft text-warn" : "bg-sand")}>{counts[k]}</span>
          </Link>
        ))}
      </div>

      <form className="mb-6 flex flex-wrap items-center gap-2">
        <input type="hidden" name="tab" value={tab} />
        <div className="relative min-w-56 flex-1">
          <Search aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-ink-muted" />
          <label htmlFor="bq" className="sr-only">Search bookings</label>
          <Input id="bq" name="q" defaultValue={sp.q} placeholder="Search customer, service or phone…" className="min-h-10 pl-10" autoComplete="off" />
        </div>
        {ws.role !== "barber" && (
          <>
            <label htmlFor="bstaff" className="sr-only">Barber</label>
            <Select id="bstaff" name="staff" defaultValue={sp.staff ?? ""} className="min-h-10 w-auto">
              <option value="">All barbers</option>
              {team.map((t) => <option key={t.id} value={t.id}>{t.display_name}</option>)}
            </Select>
          </>
        )}
        <button className={buttonClass({ variant: "secondary", size: "sm" })}>Filter</button>
        {(sp.q || sp.staff) && <Link href={link({ q: "", staff: "" })} className="text-sm text-ink-muted underline underline-offset-4 hover:text-ink">Clear</Link>}
      </form>

      {list.length === 0 ? (
        <EmptyState title={q || staffFilter ? "No bookings match" : tab === "requests" ? "No requests waiting" : "Nothing here"}>
          {q || staffFilter ? "Try another search or barber." : tab === "requests" ? "New online booking requests appear here for the barber to accept or decline." : "Bookings will appear as they come in."}
        </EmptyState>
      ) : (
        <div className="flex flex-col gap-6">
          {[...groups.entries()].map(([day, items]) => (
            <section key={day} aria-label={formatYmd(day)}>
              <h2 className="mb-2 flex items-baseline gap-2 text-[15px] font-semibold">
                {day === today ? "Today" : day === addDays(today, 1) ? "Tomorrow" : formatYmd(day)}
                <span className="text-[13px] font-normal text-ink-muted">{items.length} booking{items.length === 1 ? "" : "s"}</span>
              </h2>
              <ul className="flex flex-col gap-2">{items.map((a) => <AppointmentRow key={a.id} a={a} ws={ws} />)}</ul>
            </section>
          ))}
        </div>
      )}
    </>
  );
}
