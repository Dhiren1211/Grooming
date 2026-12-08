import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { Cormorant_Garamond, Instrument_Sans, DM_Mono } from "next/font/google";
import { HeaderFallback, SiteFooter, SiteHeader, SlimFooter } from "@/components/site-header";
import { ChromeGate, FooterSwitch } from "@/components/chrome-switch";
import { BRAND } from "@/lib/brand";
import "./globals.css";

/* Display: a high-contrast serif for headings. Text: a calm grotesque for everything you read and tap. */
const display = Cormorant_Garamond({ subsets: ["latin"], weight: ["500", "600"], variable: "--font-display-face", display: "swap" });
const text = Instrument_Sans({ subsets: ["latin"], variable: "--font-text-face", display: "swap" });
const mono = DM_Mono({ subsets: ["latin"], weight: ["400", "500"], variable: "--font-mono-face", display: "swap" });

export const metadata: Metadata = {
  title: { default: `${BRAND} — find a barber, explain the cut, book with clear prices`, template: `%s · ${BRAND}` },
  description:
    "Discover barbers and shops near you, describe the haircut you want with a guided consultation, compare clear prices and book.",
};

export const viewport: Viewport = { themeColor: "#11120d" };

function PageFallback() {
  return (
    <div className="page" aria-busy="true" aria-live="polite">
      <span className="sr-only">Loading…</span>
      <div className="h-3 w-28 animate-pulse rounded bg-sand" />
      <div className="mt-4 h-12 w-80 max-w-full animate-pulse rounded-xl bg-sand" />
      <div className="mt-4 h-4 w-[28rem] max-w-full animate-pulse rounded bg-sand/70" />
      <div className="mt-12 grid gap-3">
        {[0, 1, 2].map((i) => <div key={i} className="h-28 animate-pulse rounded-[var(--radius-card)] bg-paper" />)}
      </div>
    </div>
  );
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${display.variable} ${text.variable} ${mono.variable}`}>
      <body className="flex min-h-dvh flex-col">
        <ChromeGate>
          <Suspense fallback={<HeaderFallback />}>
            <SiteHeader />
          </Suspense>
        </ChromeGate>
        <main id="main" className="flex-1">
          <Suspense fallback={<PageFallback />}>{children}</Suspense>
        </main>
        <ChromeGate>
          <FooterSwitch full={<SiteFooter />} slim={<SlimFooter />} />
        </ChromeGate>
      </body>
    </html>
  );
}
