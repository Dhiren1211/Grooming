import { requireWorkspace, can, type Permission } from "@/lib/permissions";
import { membershipsOf } from "@/lib/auth";
import { switchWorkspace } from "@/app/actions/auth";
import { StudioNav } from "./studio-nav";

const NAV: { href: string; label: string; perm: Permission; icon: string; group: string }[] = [
  { href: "/studio", label: "Today", perm: "dashboard.view", icon: "today", group: "Run the day" },
  { href: "/studio/bookings", label: "Bookings", perm: "dashboard.view", icon: "bookings", group: "Run the day" },
  { href: "/studio/calendar", label: "Calendar", perm: "calendar.view", icon: "calendar", group: "Run the day" },
  { href: "/studio/schedule", label: "Team schedule", perm: "calendar.view", icon: "schedule", group: "Run the day" },
  { href: "/studio/queue", label: "Walk-ins & queue", perm: "queue.manage", icon: "queue", group: "Run the day" },
  { href: "/studio/waitlist", label: "Waitlist", perm: "waitlist.manage", icon: "waitlist", group: "Run the day" },
  { href: "/studio/inbox", label: "Inbox", perm: "inbox.manage", icon: "inbox", group: "Customers" },
  { href: "/studio/customers", label: "Customers", perm: "customers.view", icon: "customers", group: "Customers" },
  { href: "/studio/reviews", label: "Reviews", perm: "reviews.manage", icon: "reviews", group: "Customers" },
  { href: "/studio/marketing", label: "Marketing", perm: "marketing.manage", icon: "marketing", group: "Customers" },
  { href: "/studio/payments", label: "Payments", perm: "payments.manage", icon: "payments", group: "Business" },
  { href: "/studio/analytics", label: "Analytics", perm: "analytics.view", icon: "analytics", group: "Business" },
  { href: "/studio/inventory", label: "Inventory", perm: "inventory.manage", icon: "inventory", group: "Business" },
  { href: "/studio/services", label: "Services & prices", perm: "services.manage", icon: "services", group: "Shop" },
  { href: "/studio/staff", label: "Team", perm: "dashboard.view", icon: "team", group: "Shop" },
  { href: "/studio/portfolio", label: "Portfolio", perm: "portfolio.manage", icon: "portfolio", group: "Shop" },
  { href: "/studio/qr", label: "QR, kiosk & embed", perm: "settings.manage", icon: "qr", group: "Shop" },
  { href: "/studio/settings", label: "Settings & plan", perm: "settings.manage", icon: "settings", group: "Shop" },
  { href: "/studio/integrations", label: "Connections", perm: "integrations.manage", icon: "integrations", group: "Shop" },
  { href: "/studio/support", label: "Support", perm: "support.manage", icon: "support", group: "Shop" },
  { href: "/studio/audit", label: "Activity log", perm: "audit.view", icon: "audit", group: "Shop" },
];

const ROLE_LABEL = { owner: "Owner", manager: "Manager", reception: "Reception", barber: "Barber" } as const;

export default async function StudioLayout({ children }: { children: React.ReactNode }) {
  const ws = await requireWorkspace();
  const memberships = membershipsOf(ws.user.id);
  const items = NAV.filter((n) => can(ws.role, n.perm)).map(({ href, label, icon, group }) => ({ href, label, icon, group }));

  return (
    <div className="page grid grid-cols-[minmax(0,1fr)] gap-8 !pt-8 lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-12">
      <aside className="flex min-w-0 flex-col gap-4 lg:sticky lg:top-24 lg:max-h-[calc(100dvh-7rem)] lg:overflow-y-auto lg:pb-6">
        <div className="rounded-[var(--radius-card)] border border-line bg-paper p-4 shadow-[var(--shadow-soft)]">
          <p className="eyebrow-rule text-[13px] font-medium text-brass">Workspace</p>
          {memberships.length > 1 ? (
            <form action={switchWorkspace} className="mt-1">
              <label htmlFor="ws" className="sr-only">Switch workspace</label>
              <select id="ws" name="orgId" defaultValue={ws.orgId} className="w-full rounded-lg bg-transparent py-1 font-semibold">
                {memberships.map((m) => <option key={m.org_id} value={m.org_id}>{m.org_name}</option>)}
              </select>
              <button className="mt-1 text-xs font-medium text-ink underline decoration-brass/50 decoration-1 underline-offset-4 transition-colors hover:decoration-ink">Switch</button>
            </form>
          ) : (
            <p className="mt-2 truncate font-display text-xl font-semibold leading-tight">{ws.orgName}</p>
          )}
          <p className="mt-1 text-xs text-ink-muted">Signed in as {ROLE_LABEL[ws.role]}</p>
        </div>
        <StudioNav items={items} />
        <a href={`/display/${ws.orgSlug}`} target="_blank" rel="noopener noreferrer" className="hidden min-h-11 items-center rounded-xl px-3 text-sm text-ink-muted transition-colors hover:bg-sand/60 hover:text-ink lg:flex">
          Open queue display ↗
        </a>
      </aside>
      <div className="min-w-0">{children}</div>
    </div>
  );
}
