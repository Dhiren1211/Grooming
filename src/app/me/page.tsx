import Link from "next/link";
import { MARKET } from "@/lib/market";
import type { Metadata } from "next";
import { Badge, ButtonLink, Card, EmptyState, PageHeader, buttonClass } from "@/components/ui";
import { acceptInvitation } from "@/app/actions/customer";
import { requireUser } from "@/lib/auth";
import { all, run, nowIso } from "@/lib/db";
import { expireStale, sendDueReminders, STATUS_LABEL, STATUS_TONE, type AppointmentStatus } from "@/lib/booking";
import { formatDateTime } from "@/lib/time";
import { PURPOSES } from "@/lib/consultation";

export const metadata: Metadata = { title: "My bookings" };

export default async function MePage() {
  const user = await requireUser("/me");
  expireStale();
  sendDueReminders();
  const appts = all<{
    id: string;
    status: AppointmentStatus;
    start_at: string;
    shop: string;
    slug: string;
    service: string;
    staff: string;
    timezone: string;
  }>(
    `SELECT a.id, a.status, a.start_at, o.name AS shop, o.slug, sv.name AS service, st.display_name AS staff, l.timezone
     FROM appointments a JOIN organizations o ON o.id = a.org_id JOIN services sv ON sv.id = a.service_id
     JOIN staff st ON st.id = a.staff_id JOIN locations l ON l.id = a.location_id
     WHERE a.customer_user_id = ? ORDER BY a.start_at DESC`,
    user.id,
  );
  const now = nowIso();
  const upcoming = appts.filter((a) => a.start_at >= now && ["pending", "confirmed", "checked_in", "reschedule_requested"].includes(a.status)).reverse();
  const past = appts.filter((a) => !upcoming.includes(a));
  const consultations = all<{ id: string; purpose: keyof typeof PURPOSES; created_at: string; shared: string | null }>(
    `SELECT c.id, c.purpose, c.created_at, o.name AS shared FROM consultations c LEFT JOIN organizations o ON o.id = c.shared_org_id
     WHERE c.customer_user_id = ? AND c.deleted_at IS NULL AND c.context = 'online' ORDER BY c.created_at DESC`,
    user.id,
  );
  const notes = all<{ id: string; body: string; href: string | null; created_at: string; read_at: string | null }>(
    `SELECT id, body, href, created_at, read_at FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 8`,
    user.id,
  );
  const invites = all<{ id: string; role: string; org: string }>(
    `SELECT i.id, i.role, o.name AS org FROM invitations i JOIN organizations o ON o.id = i.org_id WHERE i.email = ? AND i.status = 'pending'`,
    user.email.toLowerCase(),
  );
  const unreadMsgs = all<{ n: number }>(`SELECT COALESCE(SUM(customer_unread), 0) AS n FROM conversations WHERE customer_user_id = ?`, user.id)[0]?.n ?? 0;
  // Viewing the list marks updates as read.
  run(`UPDATE notifications SET read_at = ? WHERE user_id = ? AND read_at IS NULL`, now, user.id);

  return (
    <div className="page page-5xl">
      <PageHeader
        eyebrow={`Hi, ${user.name.split(" ")[0]}`}
        title="Your bookings"
        actions={
          <>
            <ButtonLink href="/consult" variant="secondary">New consultation</ButtonLink>
            <ButtonLink href="/search">Book a cut</ButtonLink>
          </>
        }
      />

      <div className="grid gap-10 lg:grid-cols-[1fr_18rem]">
        <div className="flex min-w-0 flex-col gap-10">
          <section aria-labelledby="up">
            <h2 id="up" className="mb-4 text-[28px] leading-tight">Upcoming</h2>
            {upcoming.length === 0 ? (
              <EmptyState title="Nothing booked" action={<ButtonLink href="/search" variant="secondary">Find a barber</ButtonLink>}>
                When you send a request it shows here with its status.
              </EmptyState>
            ) : (
              <ul className="flex flex-col gap-3">{upcoming.map((a) => <ApptRow key={a.id} a={a} />)}</ul>
            )}
          </section>

          <section aria-labelledby="past">
            <h2 id="past" className="mb-4 text-[28px] leading-tight">History</h2>
            {past.length === 0 ? (
              <p className="text-ink-muted">No past visits yet.</p>
            ) : (
              <ul className="flex flex-col gap-3">{past.map((a) => <ApptRow key={a.id} a={a} />)}</ul>
            )}
          </section>

          <section aria-labelledby="cons">
            <h2 id="cons" className="mb-4 text-[28px] leading-tight">Consultations</h2>
            {consultations.length === 0 ? (
              <p className="text-ink-muted">No saved consultations. <Link href="/consult" className="font-medium text-ink underline decoration-brass/50 decoration-1 underline-offset-4 transition-colors hover:decoration-ink">Start one</Link>.</p>
            ) : (
              <ul className="grid gap-2 sm:grid-cols-2">
                {consultations.map((c) => (
                  <li key={c.id}>
                    <Link href={`/consult/${c.id}`} className="lift flex h-full flex-col rounded-[var(--radius-card)] border border-line bg-paper p-5 shadow-[var(--shadow-soft)]">
                      <span className="font-display text-[24px] leading-tight">{PURPOSES[c.purpose] ?? c.purpose}</span>
                      <span className="text-sm text-ink-muted">{formatDateTime(c.created_at, MARKET.timezone)}</span>
                      <span className="mt-1 text-xs text-ink-muted">{c.shared ? `Shared with ${c.shared}` : "Private"}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <aside className="flex flex-col gap-4">
          {invites.map((i) => (
            <Card key={i.id} className="border-brass/30 bg-brass-soft p-5 text-sm">
              <h2 className="font-sans text-[17px] font-semibold tracking-normal">Team invitation</h2>
              <p className="mt-1 text-charcoal">{i.org} invited you to join as {i.role}.</p>
              <form action={acceptInvitation} className="mt-3">
                <input type="hidden" name="id" value={i.id} />
                <button className={buttonClass({ size: "sm" })}>Accept and open the studio</button>
              </form>
            </Card>
          ))}
          <Card className="p-5 text-sm">
            <h2 className="mb-1 font-sans text-[17px] font-semibold tracking-normal">Messages</h2>
            <p className="text-ink-muted">{unreadMsgs > 0 ? `${unreadMsgs} new ${unreadMsgs === 1 ? "reply" : "replies"} from shops.` : "Your conversations with shops."}</p>
            <Link href="/me/messages" className="mt-2 inline-block font-medium text-ink underline decoration-brass/50 decoration-1 underline-offset-4 transition-colors hover:decoration-ink">Open messages</Link>
          </Card>
          <Card className="p-5">
            <h2 className="mb-3 font-sans text-[17px] font-semibold tracking-normal">Updates</h2>
            {notes.length === 0 ? (
              <p className="text-sm text-ink-muted">No updates yet.</p>
            ) : (
              <ul className="flex flex-col gap-3 text-sm">
                {notes.map((n) => (
                  <li key={n.id} className="flex gap-2">
                    {!n.read_at && <span className="mt-1.5 size-2 shrink-0 rounded-full bg-brass" aria-label="New" />}
                    <span>{n.body}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card className="p-5 text-sm">
            <h2 className="mb-2 font-sans text-[17px] font-semibold tracking-normal">Privacy</h2>
            <p className="text-ink-muted">Download your data or delete your account.</p>
            <Link href="/me/privacy" className="mt-2 inline-block font-medium text-ink underline decoration-brass/50 decoration-1 underline-offset-4 transition-colors hover:decoration-ink">Privacy controls</Link>
            <Link href="/support" className="mt-2 block font-medium text-ink underline decoration-brass/50 decoration-1 underline-offset-4 transition-colors hover:decoration-ink">Help & support</Link>
          </Card>
        </aside>
      </div>
    </div>
  );
}

const dayOf = (iso: string, tz: string) => new Intl.DateTimeFormat("en", { day: "numeric", timeZone: tz }).format(new Date(iso));
const monthOf = (iso: string, tz: string) => new Intl.DateTimeFormat("en", { month: "short", timeZone: tz }).format(new Date(iso)).toUpperCase();

function ApptRow({ a }: { a: { id: string; status: AppointmentStatus; start_at: string; shop: string; service: string; staff: string; timezone: string } }) {
  return (
    <li>
      <Link href={`/me/bookings/${a.id}`} className="lift group flex items-center gap-5 rounded-[var(--radius-card)] border border-line bg-paper p-4 pr-5 shadow-[var(--shadow-soft)]">
        <span aria-hidden="true" className="flex size-16 shrink-0 flex-col items-center justify-center rounded-2xl bg-ink text-ivory">
          <span className="font-display text-[28px] leading-none">{dayOf(a.start_at, a.timezone)}</span>
          <span className="mt-0.5 text-[11px] font-medium tracking-[0.08em] text-brass-light">{monthOf(a.start_at, a.timezone)}</span>
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[17px] font-medium text-ink">{a.service} <span className="text-ink-muted">at {a.shop}</span></p>
          <p className="mt-0.5 text-sm text-ink-muted">{formatDateTime(a.start_at, a.timezone)} · with {a.staff}</p>
        </div>
        <Badge tone={STATUS_TONE[a.status]}>{STATUS_LABEL[a.status]}</Badge>
      </Link>
    </li>
  );
}
