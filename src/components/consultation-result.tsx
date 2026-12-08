import { Check, CircleHelp, Scissors, X } from "lucide-react";
import { Badge, cx } from "./ui";
import { CutDiagram } from "./cut-diagram";
import { PreviewStyleButton } from "./preview-style-button";
import { STANDARD_CAVEATS, type ConsultationResult } from "@/lib/consultation";

/** Daily styling time as five marks (one per three minutes), so options compare at a glance. */
function Effort({ minutes, inverse }: { minutes: number; inverse?: boolean }) {
  const filled = Math.max(1, Math.min(5, Math.ceil(minutes / 3)));
  return (
    <span className="flex gap-1" aria-hidden="true">
      {Array.from({ length: 5 }, (_, i) => (
        <i key={i} className={cx("h-1.5 w-5 rounded-full", i < filled ? (inverse ? "bg-brass-light" : "bg-brass") : inverse ? "bg-ivory/15" : "bg-line-strong/60")} />
      ))}
    </span>
  );
}

export function ConsultationResultView({
  result,
  source,
  previewable = false,
  withSummary = true,
}: {
  result: ConsultationResult;
  source: string | null;
  /** The customer's own page: each style card offers "Preview on me". */
  previewable?: boolean;
  /** The customer page shows the summary in its header instead. */
  withSummary?: boolean;
}) {
  const ins = result.instruction;
  const zones = [
    { n: 1, label: "Top", value: ins.top },
    { n: 2, label: "Sides", value: ins.sides },
    { n: 3, label: "Back & neckline", value: ins.back_and_neckline },
  ];
  const extras: [string, string][] = (
    [
      ["Transition", ins.transition],
      ["Beard", ins.beard],
      ["Styling", ins.styling],
    ] as [string, string][]
  ).filter(([, v]) => v);

  return (
    <div className="flex flex-col gap-16">
      {withSummary && (
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={source === "claude" ? "copper" : "outline"}>{source === "claude" ? "AI-generated suggestions" : "Style-guide suggestions"}</Badge>
            <Badge tone="outline">Illustrative, not guaranteed</Badge>
          </div>
          <p className="max-w-3xl text-lg leading-relaxed">{result.summary}</p>
        </div>
      )}

      {/* Three directions, the top pick first and set apart in ink */}
      <section aria-labelledby="opts-h" className="flex flex-col gap-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 id="opts-h" className="font-display text-[36px] leading-tight sm:text-[44px]">
            {result.options.length} directions <span className="text-ink-muted">for your hair</span>
          </h2>
          <p className="text-sm text-ink-muted">Compare the upkeep and the time each takes every morning.</p>
        </div>
        <ol className="grid gap-4 md:grid-cols-3">
          {result.options.map((o, i) => {
            const top = i === 0;
            return (
              <li key={o.name} className="min-w-0">
                <article
                  className={cx(
                    "relative flex h-full flex-col gap-5 overflow-hidden rounded-[var(--radius-card)] p-6 sm:p-7",
                    top ? "bg-ink text-ivory shadow-[0_24px_48px_-28px_rgb(0_0_0/0.7)]" : "border border-line bg-paper shadow-[var(--shadow-soft)]",
                  )}
                >
                  <div className="flex items-center gap-3">
                    <span className={cx("font-mono text-[12px] tracking-[0.12em]", top ? "text-brass-light" : "text-brass")}>{String(i + 1).padStart(2, "0")}</span>
                    {top && <span className="rounded-full bg-brass-light px-2.5 py-0.5 text-[12px] font-semibold text-ink">Top pick</span>}
                  </div>
                  <h3 className="font-display text-[32px] leading-[1.05]">{o.name}</h3>
                  <p className={cx("text-[15px] leading-relaxed", top ? "text-ivory/80" : "text-charcoal")}>{o.why_it_fits}</p>
                  <dl className={cx("mt-auto grid gap-4 border-t pt-5", top ? "border-ivory/15" : "border-line")}>
                    <div className="flex items-center justify-between gap-3">
                      <dt className={cx("text-[13px]", top ? "text-ivory/60" : "text-ink-muted")}>Every morning</dt>
                      <dd className="flex items-center gap-3">
                        <Effort minutes={o.styling_minutes} inverse={top} />
                        <span className="tabular text-sm font-medium">{o.styling_minutes} min</span>
                      </dd>
                    </div>
                    <div className="flex items-start justify-between gap-3">
                      <dt className={cx("text-[13px]", top ? "text-ivory/60" : "text-ink-muted")}>Upkeep</dt>
                      <dd className="text-right text-sm font-medium">{o.upkeep}</dd>
                    </div>
                    <div>
                      <dt className="sr-only">Limits</dt>
                      <dd className={cx("text-[13px] leading-relaxed", top ? "text-ivory/60" : "text-ink-muted")}>{o.limitations}</dd>
                    </div>
                  </dl>
                  {previewable && <PreviewStyleButton index={i} name={o.name} inverse={top} />}
                </article>
              </li>
            );
          })}
        </ol>
      </section>

      {/* The cut card: what the barber reads, laid out like a guide chart */}
      <section id="cut-card" aria-labelledby="card-h" className="scroll-mt-28">
        <div className="overflow-hidden rounded-[var(--radius-card)] border border-line bg-paper shadow-[var(--shadow-soft)]">
          <header className="flex flex-wrap items-center justify-between gap-3 border-b border-dashed border-line-strong px-6 py-4 sm:px-8">
            <div className="flex items-center gap-3">
              <span className="inline-flex size-9 items-center justify-center rounded-full bg-ink text-ivory"><Scissors aria-hidden="true" className="size-4" /></span>
              <div>
                <h2 id="card-h" className="font-display text-[28px] leading-none">The cut card</h2>
                <p className="mt-1 text-[13px] text-ink-muted">Show this to your barber before they start.</p>
              </div>
            </div>
            <span className="font-mono text-[12px] uppercase tracking-[0.14em] text-brass">{ins.cut}</span>
          </header>

          <div className="grid gap-8 p-6 sm:p-8 md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] md:items-center">
            <div className="rounded-2xl bg-cream p-4">
              <CutDiagram zones={{ top: Boolean(ins.top), sides: Boolean(ins.sides), back: Boolean(ins.back_and_neckline) }} className="mx-auto h-auto w-full max-w-[300px]" />
            </div>
            <div className="flex flex-col gap-6">
              <ol className="flex flex-col gap-5">
                {zones.map((z) => (
                  <li key={z.n} className="grid grid-cols-[2rem_1fr] gap-3">
                    <span className="inline-flex size-8 items-center justify-center rounded-full bg-ink font-mono text-[13px] font-semibold text-ivory">{z.n}</span>
                    <div>
                      <p className="text-[13px] font-medium text-ink-muted">{z.label}</p>
                      <p className="mt-0.5 text-[17px] leading-snug">{z.value || "Barber’s call"}</p>
                    </div>
                  </li>
                ))}
              </ol>
              {extras.length > 0 && (
                <dl className="grid gap-x-6 gap-y-3 border-t border-line pt-5 sm:grid-cols-3">
                  {extras.map(([k, v]) => (
                    <div key={k}>
                      <dt className="text-[13px] text-ink-muted">{k}</dt>
                      <dd className="mt-0.5 text-[15px] font-medium leading-snug">{v}</dd>
                    </div>
                  ))}
                </dl>
              )}
              {ins.avoid.length > 0 && (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[13px] font-medium text-danger">Avoid</span>
                  {ins.avoid.map((a) => (
                    <span key={a} className="inline-flex items-center gap-1.5 rounded-full border border-danger/25 bg-danger-soft px-3 py-1 text-[13px] text-danger">
                      <X aria-hidden="true" className="size-3.5" />{a}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Before the first snip */}
      <section aria-labelledby="confirm-h" className="grid gap-4 md:grid-cols-2">
        <h2 id="confirm-h" className="sr-only">Before the cut</h2>
        <div className="rounded-[var(--radius-card)] bg-sand/70 p-6 sm:p-7">
          <h3 className="font-display text-[26px] leading-tight">Your barber will confirm</h3>
          <ul className="mt-4 flex flex-col gap-3">
            {result.barber_should_confirm.map((q) => (
              <li key={q} className="grid grid-cols-[1.5rem_1fr] gap-2 text-[15px] leading-relaxed">
                <Check aria-hidden="true" className="mt-1 size-4 text-brass" />{q}
              </li>
            ))}
          </ul>
        </div>
        {result.clarifying_questions.length > 0 ? (
          <div className="rounded-[var(--radius-card)] border border-line p-6 sm:p-7">
            <h3 className="font-display text-[26px] leading-tight">Worth deciding before you go</h3>
            <ul className="mt-4 flex flex-col gap-3">
              {result.clarifying_questions.map((q) => (
                <li key={q} className="grid grid-cols-[1.5rem_1fr] gap-2 text-[15px] leading-relaxed">
                  <CircleHelp aria-hidden="true" className="mt-1 size-4 text-ink-muted" />{q}
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <div className="rounded-[var(--radius-card)] border border-line p-6 sm:p-7">
            <h3 className="font-display text-[26px] leading-tight">Good to know</h3>
            <ul className="mt-4 flex flex-col gap-2 text-[14px] leading-relaxed text-ink-muted">
              {STANDARD_CAVEATS.map((c) => <li key={c}>{c}</li>)}
            </ul>
          </div>
        )}
      </section>

      {result.clarifying_questions.length > 0 && (
        <ul className="-mt-8 space-y-1 text-[13px] leading-relaxed text-ink-muted">
          {STANDARD_CAVEATS.map((c) => <li key={c}>{c}</li>)}
        </ul>
      )}
    </div>
  );
}
