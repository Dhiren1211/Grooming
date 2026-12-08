import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { requireWorkspace } from "@/lib/permissions";
import { all } from "@/lib/db";
import { activeTickets } from "@/lib/queue";
import { publishedPriceLabel, type PriceModel } from "@/lib/money";
import { Kiosk } from "./kiosk";

export const metadata: Metadata = { title: "Check in", robots: { index: false } };

export default async function KioskPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const ws = await requireWorkspace("queue.manage");
  if (ws.orgSlug !== slug) notFound();
  const services = all<{ id: string; name: string; duration_min: number; price_model: PriceModel; price_min: number | null; price_max: number | null; currency: string }>(
    `SELECT id, name, duration_min, price_model, price_min, price_max, currency FROM services WHERE org_id = ? AND active = 1 AND price_model <> 'quote' ORDER BY category, price_min LIMIT 8`,
    ws.orgId,
  );
  return (
    <Kiosk
      slug={slug}
      shopName={ws.orgName}
      waiting={activeTickets(ws.locationId).filter((t) => t.status === "waiting").length}
      services={services.map((s) => ({ id: s.id, name: s.name, duration: s.duration_min, price: publishedPriceLabel(s) }))}
    />
  );
}
