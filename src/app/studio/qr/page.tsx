import type { Metadata } from "next";
import { headers } from "next/headers";
import { Code2, ExternalLink, MonitorSmartphone, QrCode } from "lucide-react";
import { Card, PageHeader, buttonClass } from "@/components/ui";
import { requireWorkspace } from "@/lib/permissions";
import { qrSvg } from "@/lib/qr";

export const metadata: Metadata = { title: "Studio · QR, kiosk & embed" };

export default async function QrPage() {
  const ws = await requireWorkspace("settings.manage");
  const h = await headers();
  const origin = `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host") ?? "localhost:3000"}`;
  const profile = `${origin}/shops/${ws.orgSlug}`;
  const book = `${origin}/shops/${ws.orgSlug}/book`;
  const embedSnippet = `<iframe src="${origin}/embed/${ws.orgSlug}" title="Book at ${ws.orgName}" width="100%" height="560" style="border:0;border-radius:16px" loading="lazy"></iframe>`;
  const codes = [
    { title: "Window sticker", body: "Opens your profile with prices, hours and reviews.", url: profile },
    { title: "Book now", body: "Goes straight to booking — good for the counter and receipts.", url: book },
  ];

  return (
    <>
      <PageHeader eyebrow="Channels" title="QR codes, kiosk and website embed" description="Bring customers from the street, the counter and your own website into the same booking calendar." />
      <div className="grid gap-6 md:grid-cols-2">
        {codes.map((c) => (
          <Card key={c.title} className="flex flex-col gap-4 p-6 sm:flex-row sm:items-center">
            <div className="w-40 shrink-0 overflow-hidden rounded-2xl border border-line" aria-label={`QR code for ${c.url}`} dangerouslySetInnerHTML={{ __html: qrSvg(c.url) }} />
            <div className="flex min-w-0 flex-col gap-2">
              <h2 className="flex items-center gap-2 font-display text-[24px]"><QrCode aria-hidden="true" className="size-5 text-brass" />{c.title}</h2>
              <p className="text-sm text-ink-muted">{c.body}</p>
              <p className="truncate font-mono text-[12px] text-ink-muted">{c.url}</p>
              <a
                href={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(qrSvg(c.url, { light: "#ffffff", dark: "#000000" }))}`}
                download={`${ws.orgSlug}-${c.title.toLowerCase().replace(/\s+/g, "-")}-qr.svg`}
                className={buttonClass({ variant: "secondary", size: "sm" }) + " self-start"}
              >
                Download SVG for print
              </a>
            </div>
          </Card>
        ))}

        <Card className="flex flex-col gap-3 p-6">
          <h2 className="flex items-center gap-2 font-display text-[24px]"><MonitorSmartphone aria-hidden="true" className="size-5 text-brass" />Self check-in kiosk</h2>
          <p className="text-sm text-ink-muted">
            Open this on a tablet at the door while signed in as staff. Walk-ins add themselves to the queue and see the live wait; the screen resets itself after 60 seconds without a touch, so the next customer never sees the last one’s name.
          </p>
          <a href={`/kiosk/${ws.orgSlug}`} target="_blank" rel="noopener noreferrer" className={buttonClass({ size: "sm" }) + " self-start gap-2"}>
            Open kiosk <ExternalLink aria-hidden="true" className="size-4" />
          </a>
        </Card>

        <Card className="flex flex-col gap-3 p-6">
          <h2 className="flex items-center gap-2 font-display text-[24px]"><Code2 aria-hidden="true" className="size-5 text-brass" />Embed on your website</h2>
          <p className="text-sm text-ink-muted">Paste this where you want your menu and a “Book” button. Prices update when you change them here.</p>
          <label htmlFor="embed" className="sr-only">Embed code</label>
          <textarea id="embed" readOnly value={embedSnippet} rows={4} className="w-full rounded-xl border border-line-strong bg-ivory p-3 font-mono text-[12px] text-charcoal" />
          <a href={`/embed/${ws.orgSlug}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 self-start text-sm font-medium underline decoration-brass/50 underline-offset-4 hover:decoration-ink">
            Preview the embed <ExternalLink aria-hidden="true" className="size-3.5" />
          </a>
        </Card>
      </div>
    </>
  );
}
