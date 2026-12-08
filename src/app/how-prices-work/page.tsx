import type { Metadata } from "next";
import { Card, PageHeader } from "@/components/ui";
import { MIN_SAMPLE, MAX_AGE_DAYS } from "@/lib/pricing";

export const metadata: Metadata = { title: "How prices work" };

export default function HowPricesWork() {
  const items = [
    {
      k: "Local estimate",
      body: `The median published price for a comparable service at nearby shops. We use one price per shop, only prices verified in the last ${MAX_AGE_DAYS} days, and we show how many shops it’s based on. With fewer than ${MIN_SAMPLE} comparable shops, we show no number at all.`,
      not: "It isn’t a quote, and no shop has to match it.",
    },
    {
      k: "Published price",
      body: "The price on the shop’s own menu. Shops set and update their prices; we never change them. Some services say “from” or show a range because the result depends on your hair.",
      not: "When you book, the price at that moment is saved with your booking, so later menu changes don’t affect you.",
    },
    {
      k: "Confirmed quote",
      body: "The price your barber agrees for your request — required for “quote” and range services, and whenever the work differs from the menu. You see it before the service starts and can say no.",
      not: "Nobody can change it afterwards without asking you.",
    },
    {
      k: "Final amount",
      body: "What you actually pay at the shop, including any extras you approved and any tip. In the pilot, payment happens at the shop; nothing is charged online.",
      not: "",
    },
  ];
  return (
    <div className="page page-5xl">
      <PageHeader eyebrow="Price honesty" title="How prices work" description="Every amount is labelled with where it came from. Here’s what each label means." />
      <ol className="grid gap-4 md:grid-cols-2">
        {items.map((x, i) => (
          <li key={x.k}>
            <Card className="h-full p-7">
              <p className="font-display text-[44px] leading-none text-brass">{String(i + 1).padStart(2, "0")}</p>
              <h2 className="mt-4 text-[30px] leading-tight">{x.k}</h2>
              <p className="mt-3 leading-relaxed text-charcoal">{x.body}</p>
              {x.not && <p className="mt-4 border-t border-line pt-4 text-sm text-ink-muted">{x.not}</p>}
            </Card>
          </li>
        ))}
      </ol>
      <p className="mt-6 text-sm text-ink-muted">Distances are straight-line from the area you choose, not travel time. There are no paid placements in search during the pilot.</p>
    </div>
  );
}
