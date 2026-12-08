import Link from "next/link";
import type { Metadata } from "next";
import { Field, Input } from "@/components/ui";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { AuthShell } from "@/components/auth-shell";
import { register } from "@/app/actions/auth";

export const metadata: Metadata = { title: "Create an account" };

const LINK = "font-medium text-ink underline decoration-brass/50 decoration-1 underline-offset-4 transition-colors hover:decoration-ink";

export default async function RegisterPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next = "" } = await searchParams;
  return (
    <AuthShell
      eyebrow="New to Tonsor"
      title="Create an account"
      description="Browse without one. You need an account to save consultations and book."
    >
      <ActionForm action={register} className="flex flex-col gap-4">
        <input type="hidden" name="next" value={next} />
        <Field label="Name" htmlFor="name">
          <Input id="name" name="name" autoComplete="name" required maxLength={80} />
        </Field>
        <Field label="Email" htmlFor="email">
          <Input id="email" name="email" type="email" autoComplete="email" spellCheck={false} required placeholder="name@example.com…" />
        </Field>
        <Field label="Password" htmlFor="password" hint="At least 8 characters.">
          <Input id="password" name="password" type="password" autoComplete="new-password" required minLength={8} />
        </Field>
        <label className="flex min-h-11 cursor-pointer items-start gap-3 pt-1 text-sm leading-snug">
          <input type="checkbox" name="terms" required className="mt-0.5 size-4 shrink-0 accent-action" />
          <span>
            I accept the terms and have read the <Link href="/privacy" className={LINK}>privacy notice</Link>.
          </span>
        </label>
        <label className="flex min-h-11 cursor-pointer items-start gap-3 text-sm leading-snug text-ink-muted">
          <input type="checkbox" name="marketing" className="mt-0.5 size-4 shrink-0 accent-action" />
          <span>Send me occasional rebooking reminders and offers. You can turn this off any time.</span>
        </label>
        <SubmitButton pendingLabel="Creating account…" size="lg" className="mt-1">Create account</SubmitButton>
      </ActionForm>
      <p className="mt-6 text-sm text-ink-muted">
        Already have an account?{" "}
        <Link href={`/login${next ? `?next=${encodeURIComponent(next)}` : ""}`} className={LINK}>Sign in</Link>
      </p>
    </AuthShell>
  );
}
