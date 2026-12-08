"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { cx } from "./ui";

/**
 * A main-nav link that knows when it is the current section: aria-current for screen readers,
 * a brass underline for sighted users. Styled for the ink header bar. `match` is the path prefix that counts as "here".
 */
export function NavLink({ href, match, children, mobile }: { href: string; match?: string; children: ReactNode; mobile?: boolean }) {
  const path = usePathname() ?? "";
  const prefix = match ?? href;
  const here = path === prefix || path.startsWith(`${prefix}/`);
  return (
    <Link
      href={href}
      aria-current={here ? "page" : undefined}
      className={cx(
        mobile
          ? "inline-flex min-h-11 items-center whitespace-nowrap rounded-full px-3.5 text-sm font-medium transition-colors"
          : "relative inline-flex min-h-11 items-center px-3 text-[15px] font-medium transition-colors after:absolute after:inset-x-3 after:bottom-2 after:h-px after:origin-left after:bg-brass-light after:transition-transform after:duration-200",
        // The header is the ink bar (as on the landing page), so the words are ivory on it.
        mobile
          ? here ? "bg-ivory text-ink" : "text-ivory/75 hover:bg-ivory/10 hover:text-ivory"
          : here ? "text-ivory after:scale-x-100" : "text-ivory/70 hover:text-ivory after:scale-x-0 hover:after:scale-x-100",
      )}
    >
      {children}
    </Link>
  );
}
