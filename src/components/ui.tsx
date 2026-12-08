import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(" ");
}

/*
 * Buttons: one shape (a pill), one primary (ink), one secondary (outlined on paper).
 * Hover steps the colour, press moves 1px, focus shows the brass ring (globals.css). 44px minimum target.
 */
const BTN_BASE =
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full font-medium tracking-[-0.005em] transition-[background-color,color,border-color,box-shadow,transform] duration-200 ease-out active:translate-y-px disabled:opacity-55 disabled:pointer-events-none min-h-11 cursor-pointer select-none";
const BTN_VARIANT = {
  primary: "bg-action text-deep shadow-[0_1px_0_rgb(255_255_255/0.25)_inset,0_6px_16px_-8px_rgb(0_0_0/0.6)] hover:bg-action-deep hover:shadow-[0_1px_0_rgb(255_255_255/0.25)_inset,0_10px_22px_-10px_rgb(0_0_0/0.7)]",
  secondary: "bg-paper text-ink border border-line-strong hover:border-ink hover:bg-sand",
  ghost: "text-ink hover:bg-sand/70",
  danger: "bg-paper text-danger border border-danger/40 hover:border-danger hover:bg-danger-soft",
  /* the gold button on the emerald bars (header, footer), matching the landing page */
  gold: "bg-bone text-deep shadow-[0_6px_16px_-8px_rgb(0_0_0/0.5)] hover:bg-[#e9e2d2]",
  copper: "bg-brass-soft text-ink border border-brass/25 hover:border-brass/60",
} as const;
const BTN_SIZE = { sm: "px-4 text-sm min-h-9", md: "px-5 text-[15px]", lg: "px-7 text-base min-h-12" } as const;

type BtnStyle = { variant?: keyof typeof BTN_VARIANT; size?: keyof typeof BTN_SIZE };

export function buttonClass({ variant = "primary", size = "md" }: BtnStyle = {}) {
  return cx(BTN_BASE, BTN_VARIANT[variant], BTN_SIZE[size]);
}

export function Button({ variant, size, className, ...rest }: ComponentProps<"button"> & BtnStyle) {
  return <button className={cx(buttonClass({ variant, size }), className)} {...rest} />;
}

export function ButtonLink({ variant, size, className, ...rest }: ComponentProps<typeof Link> & BtnStyle) {
  return <Link className={cx(buttonClass({ variant, size }), className)} {...rest} />;
}

/** The one card: paper on the ivory ground, a hairline and a soft shadow. */
export function Card({ className, ...rest }: ComponentProps<"div">) {
  return <div className={cx("rounded-[var(--radius-card)] border border-line bg-paper shadow-[var(--shadow-soft)]", className)} {...rest} />;
}

const BADGE_TONE = {
  neutral: "bg-sand text-charcoal",
  green: "bg-ok-soft text-ok",
  copper: "bg-brass-soft text-brass",
  warn: "bg-warn-soft text-warn",
  danger: "bg-danger-soft text-danger",
  outline: "border border-line-strong text-ink-muted",
} as const;

export function Badge({ tone = "neutral", className, children }: { tone?: keyof typeof BADGE_TONE; className?: string; children: ReactNode }) {
  return (
    <span className={cx("inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium", BADGE_TONE[tone], className)}>
      {children}
    </span>
  );
}

/** A small label above a heading: brass, with a short rule before it. */
export function Eyebrow({ children, className }: { children: ReactNode; className?: string }) {
  return <p className={cx("eyebrow-rule text-[13px] font-medium tracking-[0.02em] text-brass", className)}>{children}</p>;
}

export function PageHeader({ eyebrow, title, description, actions }: { eyebrow?: string; title: string; description?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="flex flex-col gap-5 pb-10 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        {eyebrow && <Eyebrow className="mb-3">{eyebrow}</Eyebrow>}
        <h1 className="font-display text-[42px] leading-[1.02] text-ink sm:text-[56px]">{title}</h1>
        {description && <div className="mt-3 max-w-2xl text-[17px] leading-relaxed text-ink-muted">{description}</div>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function Field({
  label,
  htmlFor,
  hint,
  children,
  optional,
}: {
  label: string;
  htmlFor: string;
  hint?: ReactNode;
  children: ReactNode;
  optional?: boolean;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={htmlFor} className="text-sm font-medium text-ink">
        {label}
        {optional && <span className="ml-1.5 font-normal text-ink-muted">(optional)</span>}
      </label>
      {children}
      {hint && <p className="text-[13px] leading-snug text-ink-muted">{hint}</p>}
    </div>
  );
}

export const inputClass =
  "w-full rounded-xl border border-line-strong bg-paper px-3.5 py-2.5 text-[15px] text-ink shadow-[0_1px_0_rgb(0_0_0/0.03)] placeholder:text-ink-muted/70 transition-[border-color,box-shadow] duration-150 hover:border-ink-muted focus-visible:border-ink focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brass/15 min-h-11";

export function Input(props: ComponentProps<"input">) {
  return <input {...props} className={cx(inputClass, props.className)} />;
}

export function Textarea(props: ComponentProps<"textarea">) {
  return <textarea {...props} className={cx(inputClass, "min-h-24 resize-y", props.className)} />;
}

export function Select(props: ComponentProps<"select">) {
  return <select {...props} className={cx(inputClass, "appearance-auto pr-8", props.className)} />;
}

export function EmptyState({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-3 rounded-[var(--radius-card)] border border-dashed border-line-strong bg-paper/50 p-8">
      <span aria-hidden="true" className="h-px w-8 bg-brass" />
      <p className="font-display text-2xl text-ink">{title}</p>
      {children && <div className="max-w-prose leading-relaxed text-ink-muted">{children}</div>}
      {action}
    </div>
  );
}

/** A labelled amount: makes the estimate/published/quote/final distinction visible (V4 §11). */
export function PriceTag({ kind, value, note }: { kind: string; value: string; note?: string }) {
  return (
    <div className="flex flex-col">
      <span className="text-[13px] font-medium text-ink-muted">{kind}</span>
      <span className="tabular text-xl font-medium text-ink">{value}</span>
      {note && <span className="text-xs text-ink-muted">{note}</span>}
    </div>
  );
}

export function Notice({ tone = "neutral", title, children }: { tone?: "neutral" | "warn" | "danger" | "green"; title?: string; children: ReactNode }) {
  const tones = {
    neutral: "border-line bg-sand/60 text-charcoal",
    warn: "border-warn/30 bg-warn-soft text-warn",
    danger: "border-danger/30 bg-danger-soft text-danger",
    green: "border-ok/25 bg-ok-soft text-ok",
  };
  return (
    <div className={cx("rounded-2xl border px-4 py-3 text-sm leading-relaxed", tones[tone])}>
      {title && <p className="mb-0.5 font-semibold">{title}</p>}
      {children}
    </div>
  );
}

/** Initials in a serif on a warm disc with a brass hairline: the stand-in until a shop adds a photo. */
export function Monogram({ name, size = "md" }: { name: string; size?: "sm" | "md" | "lg" }) {
  const initials = name
    .split(/\s+/)
    .filter((w) => /[A-Za-z]/.test(w[0] ?? ""))
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();
  const sizes = { sm: "size-9 text-base", md: "size-12 text-xl", lg: "size-16 text-[26px]" };
  return (
    <span
      aria-hidden="true"
      className={cx(
        "inline-flex shrink-0 items-center justify-center rounded-full bg-sand font-display font-semibold text-ink ring-1 ring-brass/30 ring-offset-2 ring-offset-paper",
        sizes[size],
      )}
    >
      {initials}
    </span>
  );
}
