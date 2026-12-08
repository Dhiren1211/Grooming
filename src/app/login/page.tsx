import Link from "next/link";
import type { Metadata } from "next";
import { Field, Input } from "@/components/ui";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { AuthShell } from "@/components/auth-shell";
import { signIn } from "@/app/actions/auth";
import { DEMO_ACCOUNTS, DEMO_PASSWORD } from "@/lib/seed";

export const metadata: Metadata = { title: "Sign in" };

const LINK = "font-medium text-ink underline decoration-brass/50 decoration-1 underline-offset-4 transition-colors hover:decoration-ink";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next = "" } = await searchParams;
  const showDemo = process.env.NODE_ENV !== "production" || process.env.SHOW_DEMO_ACCOUNTS === "1";
  return (
    <AuthShell
      eyebrow="Welcome back"
      title="Sign in"
      description="One account for booking, and for your shop or barber workspace."
      aside={
        showDemo && (
          <details className="group max-w-md rounded-2xl border border-line bg-ivory/60 p-4 text-sm">
            <summary className="flex min-h-9 cursor-pointer list-none items-center justify-between font-medium text-ink">
              Demo accounts
              <span aria-hidden="true" className="text-ink-muted transition-transform group-open:rotate-45">+</span>
            </summary>
            <p className="mt-2 text-ink-muted">
              Every demo account uses the password <code className="rounded bg-sand px-1.5 py-0.5 text-ink">{DEMO_PASSWORD}</code>. Shown in development only.
            </p>
            <ul className="mt-3 divide-y divide-line">
              {DEMO_ACCOUNTS.map((a) => (
                <li key={a.email} className="flex items-center justify-between gap-3 py-2">
                  <span className="min-w-0">
                    <span className="block font-medium text-ink">{a.label}</span>
                    <span className="block truncate text-ink-muted">{a.email}</span>
                  </span>
                  <span className="shrink-0 text-xs text-ink-muted">{a.name}</span>
                </li>
              ))}
            </ul>
          </details>
        )
      }
    >
      <ActionForm action={signIn} className="flex flex-col gap-4">
        <input type="hidden" name="next" value={next} />
        <Field label="Email" htmlFor="email">
          <Input id="email" name="email" type="email" autoComplete="email" spellCheck={false} required placeholder="name@example.com…" />
        </Field>
        <Field label="Password" htmlFor="password">
          <Input id="password" name="password" type="password" autoComplete="current-password" required />
        </Field>
        <SubmitButton pendingLabel="Signing in…" size="lg" className="mt-2">Sign in</SubmitButton>
      </ActionForm>
      <p className="mt-6 text-sm text-ink-muted">
        New here?{" "}
        <Link href={`/register${next ? `?next=${encodeURIComponent(next)}` : ""}`} className={LINK}>
          Create an account
        </Link>
      </p>
    </AuthShell>
  );
}
