"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

/**
 * Working screens (the shop studio, the queue display on a TV) get a slim footer instead of the
 * marketing one: staff don't need "Book a haircut" under their calendar.
 */
export function FooterSwitch({ full, slim }: { full: ReactNode; slim: ReactNode }) {
  const path = usePathname() ?? "";
  const working = path.startsWith("/studio") || path.startsWith("/display");
  return <>{working ? slim : full}</>;
}

/** Kiosk and embed screens run inside a tablet or another site's iframe: no site header or footer. */
export function ChromeGate({ children }: { children: ReactNode }) {
  const path = usePathname() ?? "";
  if (path.startsWith("/kiosk") || path.startsWith("/embed")) return null;
  return <>{children}</>;
}
