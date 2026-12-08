import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import type { Metadata } from "next";
import { Sun, Sunrise, Sunset } from "lucide-react";
import { Card, Notice, cx } from "@/components/ui";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { requireUser } from "@/lib/auth";
import { get } from "@/lib/db";
import { availabilityByDay, daySlots } from "@/lib/booking";
import { formatDateTime, formatYmd, isValidYmd, todayInZone } from "@/lib/time";
import { rescheduleMyBooking } from "@/app/actions/booking";

export const metadata: Metadata = { title: "Change booking time" };

type SP = { date?: string; barber?: string };

export default async function ReschedulePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<SP> }) {
  const { id } = await params;
  const sp = await searchParams;
  const user = await requireUser(`/me/bookings/${id}/reschedule`);
  const a = get<{
    id: string; customer_user_id: string; status: string; start_at: string; service_id: string; location_id: string; staff_id: string;
    staff: string; shop: string; service: string; timezone: string;
  }>(
    `SELECT a.id, a.customer_user_id, a.status, a.start_at, a.service_id, a.location_id, a.staff_id, st.display_name AS staff, o.name AS shop,
            sv.name AS service, l.timezone
     FROM appointments a JOIN staff st ON st.id = a.staff_id JOIN organizations o ON o.id = a.org_id JOIN services sv ON sv.id = a.service_id
     JOIN locations l ON l.id = a.location_id WHERE a.id = ?`,
    id,
  );
  if (!a || a.customer_user_id !== user.id) notFound();
  if (!["pending", "confirmed"].includes(a.status)) redirect(`/me/bookings/${id}`);

  const anyBarber = sp.barber === "any";
  const staffId = anyBarber ? null : a.staff_id;
  const today = todayInZone(a.timezone);
  const strip = availabilityByDay(a.location_id, a.service_id, today, 14, staffId, a.id);
  const date = sp.date && isValidYmd(sp.date) && sp.date >= today ? sp.date : strip.find((d) => d.count > 0)?.date ?? today;
  const slots = daySlots(a.location_id, a.service_id, date, staffId, { excludeApptId: a.id });
  const q = (patch: SP) => {
    const p = new URLSearchParams({ date, ...(anyBarber ? { barber: "any" } : {}), ...patch } as Record<string, string>);
    for (const [k, v] of [...p.entries()]) if (!v) p.delete(k);
    return `/me/bookings/${id}/reschedule?${p}`;
  };
  const h = (l: string) => Number(l.slice(0, 2));
  const parts = [
    { key: "Morning", icon: Sunrise, items: slots.filter((x) => h(x.label) < 12) },
    { key: "Afternoon", icon: Sun, items: slots.filter((x) => h(x.label) >= 12 && h(x.label) < 17) },
    { key: "Evening", icon: Sunset, items: slots.filter((x) => h(x.label) >= 17) },
  ].filter((p) => p.items.length);

  return (
    <div className="page page-3xl">
      <nav aria-label="Breadcrumb" className="mb-4 text-sm text-ink-muted">
        <Link href="/me" className="hover:text-ink">Your bookings</Link> <span aria-hidden="true">/</span>{" "}
        <Link href={`/me/bookings/${id}`} className="hover:text-ink">{a.service}</Link> <span aria-hidden="true">/</span> Change time
      </nav>
      <h1 className="font-display text-[40px] leading-tight sm:text-[52px]">Pick a new time</h1>
      <p className="mt-2 text-ink-muted">Now: <span className="font-medium text-ink">{formatDateTime(a.start_at, a.timezone)}</span> · {a.service} with {a.staff} at {a.shop}</p>

      {a.status === "confirmed" && (
        <div className="mt-5"><Notice tone="warn">Moving a confirmed booking sends it back to the barber to accept. Your current time is released once you move it.</Notice></div>
      )}

      <div className="mt-6 inline-flex rounded-full bg-paper p-1 ring-1 ring-line" role="group" aria-label="Barber">
        <Link href={q({ barber: "", date: "" })} aria-current={!anyBarber ? "true" : undefined} className={cx("rounded-full px-4 py-1.5 text-sm", !anyBarber ? "bg-ink text-ivory" : "text-ink-muted hover:text-ink")}>Keep {a.staff}</Link>
        <Link href={q({ barber: "any", date: "" })} aria-current={anyBarber ? "true" : undefined} className={cx("rounded-full px-4 py-1.5 text-sm", anyBarber ? "bg-ink text-ivory" : "text-ink-muted hover:text-ink")}>Any barber</Link>
      </div>

      <div className="-mx-1 mt-5 flex gap-2 overflow-x-auto px-1 pb-2" role="group" aria-label="Date">
        {strip.map((d) => {
          const [wd, ...rest] = formatYmd(d.date).split(",");
          return (
            <Link key={d.date} href={q({ date: d.date })} aria-current={d.date === date ? "date" : undefined}
              className={cx("flex min-h-[4.5rem] min-w-[4.75rem] shrink-0 flex-col items-center justify-center rounded-2xl border px-3 text-sm",
                d.date === date ? "border-ink bg-ink font-medium text-ivory" : d.count === 0 ? "border-line text-ink-muted/60" : "border-line bg-paper hover:border-ink")}>
              <span className="text-[12px]">{d.date === today ? "Today" : wd}</span>
              <span className="tabular font-display text-[20px] leading-tight">{rest.join("").trim().split(" ").reverse()[0]}</span>
              <span className={cx("text-[11px]", d.date === date ? "text-ivory/70" : d.count ? "text-ok" : "")}>{d.closed ? "Closed" : d.count ? `${d.count} open` : "Full"}</span>
            </Link>
          );
        })}
      </div>

      <Card className="mt-5 p-6">
        {slots.length === 0 ? (
          <p className="text-ink-muted">No open times on {formatYmd(date)}. Try another day{anyBarber ? "" : " or any barber"}.</p>
        ) : (
          <ActionForm action={rescheduleMyBooking} className="flex flex-col gap-5">
            <input type="hidden" name="id" value={a.id} />
            <input type="hidden" name="staffId" value={staffId ?? ""} />
            {parts.map((p) => (
              <fieldset key={p.key}>
                <legend className="mb-2 inline-flex items-center gap-2 text-sm font-medium text-ink-muted"><p.icon aria-hidden="true" className="size-4 text-brass" />{p.key}</legend>
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-5 lg:grid-cols-6">
                  {p.items.map((x) => (
                    <label key={x.startIso} className="tabular flex min-h-11 cursor-pointer items-center justify-center rounded-xl border border-line-strong bg-paper text-sm transition-colors hover:border-ink has-[:checked]:border-ink has-[:checked]:bg-ink has-[:checked]:text-ivory">
                      <input type="radio" name="startIso" value={x.startIso} required className="sr-only" />{x.label}
                    </label>
                  ))}
                </div>
              </fieldset>
            ))}
            <p className="text-[13px] text-ink-muted">Times shown in shop time ({a.timezone.replace("_", " ")}).</p>
            <div className="flex flex-wrap items-center gap-3">
              <SubmitButton size="lg" pendingLabel="Moving…">Move my booking</SubmitButton>
              <Link href={`/me/bookings/${id}`} className="text-sm text-ink-muted underline underline-offset-4 hover:text-ink">Keep the current time</Link>
            </div>
          </ActionForm>
        )}
      </Card>
    </div>
  );
}
