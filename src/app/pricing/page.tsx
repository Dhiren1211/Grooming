import Link from "next/link";
import type { Metadata } from "next";
import { Check, Minus, Sparkles } from "lucide-react";
import { buttonClass, cx } from "@/components/ui";
import { AI_CREDIT_USES, BOOKING_FEE, PLANS } from "@/lib/plans";
import { MARKET } from "@/lib/market";

export const metadata: Metadata = {
  title: "Pricing",
  description: "Free for customers. Simple monthly plans for barbershops and independent barbers in Busan — free during the pilot.",
};

const MATRIX: { group: string; rows: { label: string; plans: Record<string, boolean | string> }[] }[] = [
  {
    group: "Get found and booked",
    rows: [
      { label: "Verified profile, map pin and search listing", plans: { free: true, independent: true, studio: true, pro: true } },
      { label: "Online booking with published prices", plans: { free: true, independent: true, studio: true, pro: true } },
      { label: "Walk-in queue and TV display", plans: { free: true, independent: true, studio: true, pro: true } },
      { label: "QR codes and website embed", plans: { free: true, independent: true, studio: true, pro: true } },
      { label: "Self check-in kiosk", plans: { free: false, independent: false, studio: false, pro: true } },
    ],
  },
  {
    group: "Talk to customers",
    rows: [
      { label: "Inbox with translation (original always shown)", plans: { free: true, independent: true, studio: true, pro: true } },
      { label: "AI reply drafts you approve", plans: { free: true, independent: true, studio: true, pro: true } },
      { label: "Review replies", plans: { free: true, independent: true, studio: true, pro: true } },
      { label: "Consent-based campaigns", plans: { free: false, independent: false, studio: true, pro: true } },
      { label: "Waitlist offers", plans: { free: false, independent: true, studio: true, pro: true } },
    ],
  },
  {
    group: "Run the business",
    rows: [
      { label: "Customer notes and visit history", plans: { free: false, independent: true, studio: true, pro: true } },
      { label: "Payments ledger, refunds and CSV export", plans: { free: false, independent: true, studio: true, pro: true } },
      { label: "Analytics and revenue by barber", plans: { free: false, independent: false, studio: true, pro: true } },
      { label: "Inventory and reorder alerts", plans: { free: false, independent: false, studio: true, pro: true } },
      { label: "Staff roles and invitations", plans: { free: "2 staff", independent: "1", studio: "8 staff", pro: "Unlimited" } },
      { label: "Calendar sync connections", plans: { free: false, independent: false, studio: false, pro: true } },
      { label: "Support", plans: { free: "2 days", independent: "1 day", studio: "1 day", pro: "Same day" } },
    ],
  },
];

const FAQ = [
  { q: "Do customers pay anything?", a: "No. Searching, the style consultation, AI previews and booking are free for customers. Customers pay the shop for the haircut, at the shop." },
  { q: "What does the booking fee cover?", a: `After the pilot, ${BOOKING_FEE.label.replace(/\(.*\)/, "").trim()} that came through Tonsor. It is charged to the shop, shown on every invoice and never added to the customer’s price. Walk-ins and bookings you enter yourself are never charged.` },
  { q: "What happens when AI credits run out?", a: "Nothing breaks. Drafts and translations fall back to templates and the original text, and you can top up or wait for next month. Setting up your profile with the assistant never uses credits." },
  { q: "Is there a contract?", a: "No. Plans are monthly, you can change or cancel any time from Settings, and you can export all of your data as CSV whenever you like." },
  { q: "What do you need to verify my shop?", a: "A business registration certificate (사업자등록증) and a photo of the shopfront. The verified badge appears once a person on our team has checked them." },
];

export default function PricingPage() {
  return (
    <div className="page">
      <section className="mx-auto max-w-3xl text-center">
        <p className="mb-4 inline-flex items-center gap-2 rounded-full border border-brass/30 bg-brass-soft px-3 py-1 text-[13px] font-medium text-brass">
          <Sparkles aria-hidden="true" className="size-3.5" />Every plan is free during the {MARKET.city} pilot
        </p>
        <h1 className="font-display text-[48px] leading-[1.02] sm:text-[72px]">Free for customers. Fair for shops.</h1>
        <p className="mx-auto mt-5 max-w-2xl text-lg leading-relaxed text-ink-muted">
          Customers never pay to find a barber, plan a cut or book. Shops pick a plan for the tools they need, in won, with no contract and no hidden commission.
        </p>
      </section>

      <section aria-label="Plans" className="mt-14 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {PLANS.map((p) => (
          <article
            key={p.id}
            className={cx(
              "relative flex flex-col gap-5 rounded-[var(--radius-card)] p-7 transition-transform duration-200 hover:-translate-y-0.5",
              p.highlight ? "bg-ink text-ivory shadow-[0_30px_60px_-30px_rgb(0_0_0/0.8)]" : "border border-line bg-paper",
            )}
          >
            {p.highlight && <span className="absolute -top-3 left-7 rounded-full bg-brass px-3 py-1 text-[12px] font-semibold text-ivory">Most shops pick this</span>}
            <div>
              <p className={cx("text-[13px] font-medium", p.highlight ? "text-brass-light" : "text-brass")}>{p.forWho}</p>
              <h2 className="mt-1 font-display text-[34px] leading-none">{p.name}</h2>
            </div>
            <div>
              <p className="font-display text-[44px] leading-none tabular">
                {p.price === 0 ? "₩0" : `₩${p.price.toLocaleString("en")}`}
                {p.price > 0 && <span className={cx("ml-1 font-sans text-base", p.highlight ? "text-ivory/60" : "text-ink-muted")}>/month</span>}
              </p>
              <p className={cx("mt-2 text-sm", p.highlight ? "text-ivory/70" : "text-ink-muted")}>{p.price > 0 ? "₩0 until the pilot ends" : "Free, always"}</p>
            </div>
            <p className={cx("text-[15px]", p.highlight ? "text-ivory/85" : "text-charcoal")}>{p.short}</p>
            <ul className="flex flex-col gap-2.5 text-[14px]">
              {p.features.map((f) => (
                <li key={f} className="grid grid-cols-[1.25rem_1fr] gap-2">
                  <Check aria-hidden="true" className={cx("mt-0.5 size-4", p.highlight ? "text-brass-light" : "text-brass")} />{f}
                </li>
              ))}
            </ul>
            <dl className={cx("mt-auto grid grid-cols-2 gap-3 border-t pt-4 text-[13px]", p.highlight ? "border-ivory/15" : "border-line")}>
              <div><dt className={p.highlight ? "text-ivory/60" : "text-ink-muted"}>Team</dt><dd className="font-medium">{p.seats}</dd></div>
              <div><dt className={p.highlight ? "text-ivory/60" : "text-ink-muted"}>AI credits</dt><dd className="font-medium tabular">{p.aiCredits.toLocaleString("en")}/mo</dd></div>
            </dl>
            <Link href={`/for-shops/start?plan=${p.id}`} className={cx(buttonClass({ variant: p.highlight ? "gold" : "secondary" }), "w-full")}>
              {p.id === "free" ? "List your shop free" : `Start with ${p.name}`}
            </Link>
          </article>
        ))}
      </section>

      <section aria-labelledby="cust" className="mt-6 flex flex-col items-start gap-4 rounded-[var(--radius-card)] border border-line bg-sand/60 p-7 sm:flex-row sm:items-center">
        <div className="flex-1">
          <h2 id="cust" className="font-display text-[30px] leading-tight">Booking a haircut? It’s free.</h2>
          <p className="mt-1 text-ink-muted">Search, consultation, AI style previews and booking cost customers nothing. You pay the shop for the cut — the price you see is the price you pay.</p>
        </div>
        <Link href="/search" className={buttonClass({ variant: "gold", size: "lg" })}>Find a barber</Link>
      </section>

      <section aria-labelledby="cmp" className="mt-20">
        <h2 id="cmp" className="font-display text-[40px] leading-tight">Compare plans</h2>
        <div className="mt-6 overflow-x-auto rounded-[var(--radius-card)] border border-line bg-paper">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead>
              <tr className="border-b border-line">
                <th scope="col" className="p-4 font-medium text-ink-muted">Feature</th>
                {PLANS.map((p) => <th key={p.id} scope="col" className={cx("p-4 text-center font-display text-[20px]", p.highlight && "bg-sand/60")}>{p.name}</th>)}
              </tr>
            </thead>
            {MATRIX.map((g) => (
              <tbody key={g.group}>
                <tr><th colSpan={5} scope="colgroup" className="bg-ivory px-4 pb-2 pt-5 text-[12px] font-semibold uppercase tracking-[0.12em] text-brass">{g.group}</th></tr>
                {g.rows.map((r) => (
                  <tr key={r.label} className="border-t border-line">
                    <th scope="row" className="p-4 font-normal text-charcoal">{r.label}</th>
                    {PLANS.map((p) => {
                      const v = r.plans[p.id];
                      return (
                        <td key={p.id} className={cx("p-4 text-center", p.highlight && "bg-sand/60")}>
                          {v === true ? <Check aria-label="Included" className="mx-auto size-4 text-ok" /> : v === false ? <Minus aria-label="Not included" className="mx-auto size-4 text-line-strong" /> : <span className="font-medium tabular">{v}</span>}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            ))}
          </table>
        </div>
      </section>

      <section aria-labelledby="ai" className="mt-20 grid gap-8 lg:grid-cols-2">
        <div>
          <h2 id="ai" className="font-display text-[40px] leading-tight">AI credits, in plain numbers</h2>
          <p className="mt-3 max-w-lg text-ink-muted">AI drafts and translates; a person on your team always approves before anything is sent. Each plan includes a monthly allowance. Extra credits cost ₩5,000 per 500.</p>
        </div>
        <ul className="divide-y divide-line overflow-hidden rounded-[var(--radius-card)] border border-line bg-paper">
          {AI_CREDIT_USES.map((u) => (
            <li key={u.what} className="flex items-center justify-between px-5 py-3.5 text-[15px]">
              <span>{u.what}</span>
              <span className="tabular font-medium">{u.credits === 0 ? "Free" : `${u.credits} ${u.credits === 1 ? "credit" : "credits"}`}</span>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="faq" className="mt-20 max-w-3xl">
        <h2 id="faq" className="font-display text-[40px] leading-tight">Questions</h2>
        <div className="mt-6 divide-y divide-line border-y border-line">
          {FAQ.map((f) => (
            <details key={f.q} className="group py-4">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-[17px] font-medium">
                {f.q}<span aria-hidden="true" className="text-2xl leading-none text-brass transition-transform group-open:rotate-45">+</span>
              </summary>
              <p className="mt-3 leading-relaxed text-ink-muted">{f.a}</p>
            </details>
          ))}
        </div>
      </section>
    </div>
  );
}
