"use client";

import { useState, type ReactNode } from "react";
import { SlidersHorizontal } from "lucide-react";
import { cx } from "./ui";

/**
 * On a phone the filters fold behind one button so the results come first; on a desktop they
 * are always open beside the results. Without JavaScript the panel simply stays open.
 */
export function FilterToggle({ count, children }: { count: number; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        aria-expanded={open}
        aria-controls="filters-panel"
        onClick={() => setOpen((o) => !o)}
        className="flex min-h-12 w-full cursor-pointer items-center justify-between rounded-full border border-line-strong bg-paper px-5 text-[15px] font-medium text-ink transition-colors hover:border-ink lg:hidden"
      >
        <span className="inline-flex items-center gap-2"><SlidersHorizontal aria-hidden="true" className="size-4" />Filters</span>
        <span className="text-sm text-ink-muted tabular">{count > 0 ? `${count} active` : open ? "Hide" : "Show"}</span>
      </button>
      <div id="filters-panel" className={cx("max-lg:mt-3", open ? "block" : "max-lg:hidden")}>{children}</div>
    </>
  );
}
