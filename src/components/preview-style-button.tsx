"use client";

import { Sparkles } from "lucide-react";
import { cx } from "./ui";

export const PREVIEW_EVENT = "tonsor:preview-style";

/** On a style card: picks that style in "See it on you" and scrolls there. */
export function PreviewStyleButton({ index, name, inverse = false }: { index: number; name: string; inverse?: boolean }) {
  return (
    <button
      type="button"
      onClick={() => {
        window.dispatchEvent(new CustomEvent(PREVIEW_EVENT, { detail: index }));
        document.getElementById("preview")?.scrollIntoView({ behavior: "smooth", block: "start" });
      }}
      aria-label={`Preview ${name} on your photo`}
      className={cx(
        "inline-flex min-h-11 cursor-pointer items-center gap-2 self-start rounded-full border px-4 text-sm font-medium transition-colors",
        inverse ? "border-ivory/25 text-ivory hover:border-ivory hover:bg-ivory hover:text-ink" : "border-line-strong text-ink hover:border-ink hover:bg-ink hover:text-ivory",
      )}
    >
      <Sparkles aria-hidden="true" className="size-4" />
      Preview on me
    </button>
  );
}
