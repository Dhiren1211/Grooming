import Image from "next/image";
import type { Metadata } from "next";
import { CalendarRange, ClipboardCheck, Footprints, MonitorSmartphone, ShieldCheck, Tags } from "lucide-react";
import { ButtonLink, Eyebrow } from "@/components/ui";

export const metadata: Metadata = { title: "For shops & barbers" };

const FEATURES = [
  { icon: Footprints, t: "Walk-ins without bumping bookings", b: "See exactly which booked appointments a walk-in would run into before you commit. Bookings are never moved or shortened." },
  { icon: ClipboardCheck, t: "Requests your barbers decide", b: "The barber who does the cut accepts or declines. They can delegate to a manager — visibly, and logged." },
  { icon: CalendarRange, t: "Works alongside your other apps", b: "Record bookings from other platforms, phone or messages as blocks so nothing double-books. No passwords shared, no scraping." },
  { icon: Tags, t: "Your prices, clearly labelled", b: "Fixed, “from”, range or quote-only. Price changes never alter existing bookings, and every change is versioned." },
  { icon: MonitorSmartphone, t: "Queue display for the shop floor", b: "Show ticket numbers and estimated waits on any screen. Customer names never appear." },
  { icon: ShieldCheck, t: "Consultations that save explaining", b: "Customers arrive with structured notes — top, sides, neckline, what to avoid — and an optional photo they chose to share." },
];

export default function ForShops() {
  return (
    <div className="page">
      {/* Hero: the promise beside a photograph of the floor it is for */}
      <section className="grid items-center gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-16">
        <div>
          <Eyebrow className="mb-4">For shops & independent barbers</Eyebrow>
          <h1 className="font-display text-[44px] leading-[1.02] sm:text-[64px]">Run bookings, walk-ins and the queue from one screen</h1>
          <p className="mt-5 max-w-xl text-[17px] leading-relaxed text-ink-muted">
            Built with pilot barbershops. Free during the pilot; pricing will be tested with shops before it’s introduced.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <ButtonLink href="/for-shops/start" variant="gold" size="lg">List your shop free</ButtonLink>
            <ButtonLink href="/login?next=/studio" variant="secondary" size="lg">Sign in to your studio</ButtonLink>
            <ButtonLink href="/pricing" variant="ghost" size="lg">Pricing</ButtonLink>
          </div>
        </div>
        <div className="relative aspect-[4/5] overflow-hidden rounded-[28px] shadow-[var(--shadow-lift)] max-lg:aspect-[4/3]">
          <Image
            src="/assets/img/photo-f81018956-960.webp"
            alt="A barber combing up a customer’s hair before cutting it"
            fill
            sizes="(min-width: 1024px) 620px, 100vw"
            className="object-cover object-[50%_30%]"
            priority
          />
        </div>
      </section>

      <section id="features" aria-labelledby="features-h" className="mt-24 scroll-mt-28">
        <Eyebrow className="mb-3">What the studio does</Eyebrow>
        <h2 id="features-h" className="max-w-2xl text-[36px] leading-[1.05] sm:text-[44px]">Six things your shop stops worrying about</h2>
        <ul className="mt-10 grid gap-px overflow-hidden rounded-[var(--radius-card)] border border-line bg-line md:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f) => (
            <li key={f.t} className="flex flex-col gap-4 bg-paper p-7">
              <span className="inline-flex size-11 items-center justify-center rounded-full border border-brass/30 bg-brass-soft text-brass">
                <f.icon aria-hidden="true" className="size-5" />
              </span>
              <h3 className="text-[17px] font-semibold text-ink">{f.t}</h3>
              <p className="leading-relaxed text-ink-muted">{f.b}</p>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="pilot-h" className="mt-16 grid gap-6 rounded-[28px] bg-ink p-8 text-ivory sm:p-12 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center">
        <div>
          <p className="text-[13px] font-medium text-brass-light">Joining the pilot</p>
          <h2 id="pilot-h" className="mt-2 text-[34px] leading-tight">Set up in person, with your team</h2>
          <p className="mt-3 max-w-2xl leading-relaxed text-ivory/75">
            Our onboarding team sets up your shop, menu and staff with you in person, and trains your team on walk-ins, the queue and photo consent.
          </p>
        </div>
        <ButtonLink href="/for-shops/start" variant="gold" size="lg">List your shop free</ButtonLink>
      </section>
    </div>
  );
}
