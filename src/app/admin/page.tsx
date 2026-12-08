import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { BadgeCheck, Flag, LifeBuoy, ShieldCheck, Star } from "lucide-react";
import { Badge, Card, EmptyState, PageHeader } from "@/components/ui";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { requireUser } from "@/lib/auth";
import { all, get } from "@/lib/db";
import { formatDateTime } from "@/lib/time";
import { MARKET } from "@/lib/market";
import { moderateReview, resolveCase, setVerified } from "@/app/actions/admin";

export const metadata: Metadata = { title: "Trust & support", robots: { index: false } };

const field = "min-h-9 w-full rounded-full border border-line-strong bg-paper px-3 text-sm";

export default async function AdminPage() {
  const user = await requireUser("/admin");
  if (!user.isPlatformAdmin) notFound();
  const tz = MARKET.timezone;
  const shops = all<{ id: string; name: string; slug: string; area: string; verified: number; onboarding: string; plan: string; created_at: string; bookings: number }>(
    `SELECT o.id, o.name, o.slug, l.area, o.verified, o.onboarding, o.plan, o.created_at, (SELECT COUNT(*) FROM appointments a WHERE a.org_id = o.id) AS bookings
     FROM organizations o JOIN locations l ON l.org_id = o.id ORDER BY o.verified, o.created_at DESC`,
  );
  const reported = all<{ id: string; rating: number; body: string; shop: string; author: string; reason: string | null }>(
    `SELECT r.id, r.rating, r.body, o.name AS shop, u.name AS author,
            (SELECT body FROM support_cases sc WHERE sc.resource_ref = 'review:' || r.id ORDER BY created_at DESC LIMIT 1) AS reason
     FROM reviews r JOIN organizations o ON o.id = r.org_id JOIN users u ON u.id = r.user_id WHERE r.status = 'reported'`,
  );
  const cases = all<{ id: string; kind: string; subject: string; body: string; status: string; created_at: string; shop: string | null; who: string | null }>(
    `SELECT sc.id, sc.kind, sc.subject, sc.body, sc.status, sc.created_at, o.name AS shop, u.name AS who FROM support_cases sc
     LEFT JOIN organizations o ON o.id = sc.org_id LEFT JOIN users u ON u.id = sc.user_id
     WHERE sc.status <> 'resolved' AND sc.kind <> 'report_review' ORDER BY sc.created_at`,
  );
  const stats = {
    shops: shops.length,
    verified: shops.filter((s) => s.verified).length,
    bookings: get<{ n: number }>(`SELECT COUNT(*) AS n FROM appointments`)!.n,
    users: get<{ n: number }>(`SELECT COUNT(*) AS n FROM users WHERE deleted_at IS NULL`)!.n,
  };

  return (
    <div className="page">
      <PageHeader eyebrow="Platform" title="Trust & support" description={`${MARKET.city} pilot. Every decision needs a written reason; it is audited and shown to the people affected.`} />
      <dl className="mb-10 grid grid-cols-2 gap-px overflow-hidden rounded-[var(--radius-card)] border border-line bg-line md:grid-cols-4">
        {[["Shops", stats.shops], ["Verified", stats.verified], ["Bookings", stats.bookings], ["Accounts", stats.users]].map(([k, v]) => (
          <div key={k} className="bg-paper p-5"><dt className="text-[13px] text-ink-muted">{k}</dt><dd className="mt-2 text-[32px] font-medium leading-none tabular">{v}</dd></div>
        ))}
      </dl>

      <section aria-labelledby="ver" className="mb-12">
        <h2 id="ver" className="mb-3 flex items-center gap-2 text-[28px]"><BadgeCheck aria-hidden="true" className="size-6 text-brass" />Verification</h2>
        <ul className="flex flex-col gap-2">
          {shops.map((s) => (
            <li key={s.id}>
              <Card className="flex flex-wrap items-center gap-4 p-4">
                <div className="min-w-0 flex-1">
                  <p className="font-medium"><Link href={`/shops/${s.slug}`} className="hover:underline">{s.name}</Link> <span className="font-normal text-ink-muted">· {s.area}</span></p>
                  <p className="text-[12px] text-ink-muted">Joined {formatDateTime(s.created_at, tz)} · {s.onboarding === "ai" ? "AI-assisted setup" : s.onboarding === "manual" ? "manual setup" : "seeded"} · {s.plan} · {s.bookings} bookings</p>
                </div>
                {s.verified ? <Badge tone="green">Verified</Badge> : <Badge tone="warn">Unverified</Badge>}
                <ActionForm action={setVerified} className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
                  <input type="hidden" name="org" value={s.id} />
                  <input type="hidden" name="on" value={s.verified ? "0" : "1"} />
                  <label htmlFor={`v-${s.id}`} className="sr-only">Reason</label>
                  <input id={`v-${s.id}`} name="reason" placeholder={s.verified ? "Why remove the badge?" : "What did you check?"} className={`${field} sm:w-56`} />
                  <SubmitButton size="sm" variant={s.verified ? "danger" : "primary"}>{s.verified ? "Unverify" : "Verify"}</SubmitButton>
                </ActionForm>
              </Card>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="mod" className="mb-12">
        <h2 id="mod" className="mb-3 flex items-center gap-2 text-[28px]"><Flag aria-hidden="true" className="size-6 text-brass" />Reported reviews</h2>
        {reported.length === 0 ? <EmptyState title="Nothing reported">Reported reviews stay visible until someone here decides.</EmptyState> : (
          <ul className="flex flex-col gap-3">
            {reported.map((r) => (
              <li key={r.id}>
                <Card className="p-5">
                  <p className="flex items-center gap-2 text-sm text-ink-muted"><Star aria-hidden="true" className="size-4 fill-brass text-brass" />{r.rating} · {r.author} on {r.shop}</p>
                  <p className="mt-2">{r.body}</p>
                  {r.reason && <p className="mt-2 rounded-xl bg-warn-soft px-3 py-2 text-sm text-warn">Shop’s report: {r.reason}</p>}
                  <ActionForm action={moderateReview} className="mt-3 flex flex-wrap items-center gap-2">
                    <input type="hidden" name="id" value={r.id} />
                    <label htmlFor={`m-${r.id}`} className="sr-only">Reason</label>
                    <input id={`m-${r.id}`} name="reason" placeholder="Decision reason (both sides see it)" className={`${field} sm:w-80`} />
                    <SubmitButton size="sm" variant="secondary" name="decision" value="keep">Keep published</SubmitButton>
                    <SubmitButton size="sm" variant="danger" name="decision" value="remove">Remove</SubmitButton>
                  </ActionForm>
                </Card>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="sup">
        <h2 id="sup" className="mb-3 flex items-center gap-2 text-[28px]"><LifeBuoy aria-hidden="true" className="size-6 text-brass" />Open cases</h2>
        {cases.length === 0 ? <EmptyState title="Inbox zero">No open support cases.</EmptyState> : (
          <ul className="flex flex-col gap-3">
            {cases.map((c) => (
              <li key={c.id}>
                <Card className="p-5">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-medium">{c.subject}</p>
                    <Badge tone="outline">{c.kind.replace("_", " ")}</Badge>
                    <Badge tone={c.status === "open" ? "warn" : "copper"}>{c.status.replace("_", " ")}</Badge>
                    <span className="ml-auto text-[12px] text-ink-muted">{c.who ?? "System"}{c.shop ? ` · ${c.shop}` : ""} · {formatDateTime(c.created_at, tz)}</span>
                  </div>
                  {c.body && <p className="mt-2 text-sm text-charcoal">{c.body}</p>}
                  <ActionForm action={resolveCase} className="mt-3 flex flex-wrap items-center gap-2">
                    <input type="hidden" name="id" value={c.id} />
                    <label htmlFor={`c-${c.id}`} className="sr-only">Resolution</label>
                    <input id={`c-${c.id}`} name="note" placeholder="Resolution the person will see" className={`${field} sm:w-96`} />
                    <SubmitButton size="sm" variant="ghost" name="status" value="in_progress">In progress</SubmitButton>
                    <SubmitButton size="sm" name="status" value="resolved">Resolve</SubmitButton>
                  </ActionForm>
                </Card>
              </li>
            ))}
          </ul>
        )}
      </section>
      <p className="mt-10 flex items-center gap-2 text-[12px] text-ink-muted"><ShieldCheck aria-hidden="true" className="size-4" />Admins see case data only; customer photos and private notes are never shown here.</p>
    </div>
  );
}
