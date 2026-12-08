"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  CalendarClock,
  BarChart3, Boxes, CalendarDays, ClipboardList, Footprints, History, Hourglass, Images, Inbox, LayoutDashboard, LifeBuoy,
  Megaphone, PlugZap, QrCode, Scissors, Settings, Star, UserRound, Users, Wallet,
} from "lucide-react";

const ICONS = {
  today: LayoutDashboard,
  bookings: ClipboardList,
  calendar: CalendarDays,
  schedule: CalendarClock,
  queue: Footprints,
  waitlist: Hourglass,
  inbox: Inbox,
  customers: UserRound,
  reviews: Star,
  marketing: Megaphone,
  payments: Wallet,
  analytics: BarChart3,
  inventory: Boxes,
  services: Scissors,
  team: Users,
  portfolio: Images,
  qr: QrCode,
  settings: Settings,
  integrations: PlugZap,
  support: LifeBuoy,
  audit: History,
} as const;

export function StudioNav({ items }: { items: { href: string; label: string; icon: string; group?: string }[] }) {
  const path = usePathname();
  return (
    <nav aria-label="Studio" className="flex gap-1 overflow-x-auto lg:flex-col lg:overflow-visible">
      {items.map((it, i) => {
        const active = it.href === "/studio" ? path === "/studio" : path.startsWith(it.href);
        const Icon = ICONS[it.icon as keyof typeof ICONS] ?? LayoutDashboard;
        const heading = it.group && it.group !== items[i - 1]?.group ? it.group : null;
        return (
          <div key={it.href} className="contents">
            {heading && <p className="hidden px-3 pb-1 pt-4 text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-muted first:pt-0 lg:block">{heading}</p>}
            <Link
              href={it.href}
              aria-current={active ? "page" : undefined}
              className={`relative flex min-h-10 shrink-0 items-center gap-3 rounded-xl px-3 text-[15px] transition-colors duration-150 ${
                active ? "bg-ink font-medium text-ivory before:absolute before:inset-y-2.5 before:left-0 before:w-0.5 before:rounded-full before:bg-brass-light" : "text-charcoal hover:bg-sand/70 hover:text-ink"
              }`}
            >
              <Icon aria-hidden="true" className={`size-4.5 ${active ? "text-brass-light" : "text-ink-muted"}`} />
              {it.label}
            </Link>
          </div>
        );
      })}
    </nav>
  );
}
