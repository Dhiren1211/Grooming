"use client";

import { useState, useTransition } from "react";
import { Sparkles } from "lucide-react";
import { buttonClass, cx } from "@/components/ui";
import { summarizeDay } from "@/app/actions/platform";

/** Operations assistant: reads today's bookings, inbox, stock and waitlist; never changes anything. */
export function DaySummary() {
  const [out, setOut] = useState<{ headline?: string; points?: string[]; source?: string; error?: string } | null>(null);
  const [pending, start] = useTransition();
  return (
    <section aria-labelledby="ai-day" className="mb-10 rounded-[var(--radius-card)] border border-brass/25 bg-brass-soft/50 p-6">
      <div className="flex flex-wrap items-center gap-3">
        <h2 id="ai-day" className="flex items-center gap-2 font-display text-[26px]"><Sparkles aria-hidden="true" className="size-5 text-brass" />Summarize my day</h2>
        <button type="button" disabled={pending} onClick={() => start(async () => setOut(await summarizeDay()))} className={cx(buttonClass({ variant: "secondary", size: "sm" }), "ml-auto")}>
          {pending ? "Reading the day…" : out ? "Refresh" : "Summarize"}
        </button>
      </div>
      {out?.error && <p className="mt-3 text-sm text-danger">{out.error}</p>}
      {out?.headline && (
        <div className="mt-4" aria-live="polite">
          <p className="text-[17px] font-medium">{out.headline}</p>
          <ul className="mt-2 flex flex-col gap-1.5 text-[15px] text-charcoal">
            {out.points?.map((p) => <li key={p} className="grid grid-cols-[1rem_1fr] gap-2"><span aria-hidden="true" className="mt-2 size-1.5 rounded-full bg-brass" />{p}</li>)}
          </ul>
          <p className="mt-3 text-[12px] text-ink-muted">{out.source === "claude" ? "Written by AI from today’s data — check before acting." : "Built from today’s data with simple rules (AI key not configured)."}</p>
        </div>
      )}
      {!out && <p className="mt-2 text-sm text-ink-muted">A short brief of bookings, unanswered requests, messages, low stock and the waitlist.</p>}
    </section>
  );
}
