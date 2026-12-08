import Link from "next/link";
import type { Metadata } from "next";
import { Camera, ListChecks, Lock, Scissors, Sparkles, Wand2 } from "lucide-react";
import { Card, Notice } from "@/components/ui";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { ConsultationFields } from "@/components/consultation-fields";
import { createConsultation } from "@/app/actions/consultation";
import { currentUser } from "@/lib/auth";
import { get } from "@/lib/db";

export const metadata: Metadata = { title: "Haircut suggestions" };

const GETS = [
  { icon: ListChecks, title: "Three directions", body: "Options that fit your purpose, with how long each takes every morning." },
  { icon: Wand2, title: "Preview on you", body: "With your photo, see a style on yourself — you say yes each time." },
  { icon: Scissors, title: "A cut card", body: "Top, sides and neckline in barber terms, ready to show at the chair." },
];

export default async function ConsultPage({ searchParams }: { searchParams: Promise<{ shop?: string }> }) {
  const { shop = "" } = await searchParams;
  const user = await currentUser();
  const aiOn = Boolean(process.env.ANTHROPIC_API_KEY);
  const shopName = shop ? get<{ name: string }>(`SELECT name FROM organizations WHERE slug = ?`, shop)?.name : undefined;

  return (
    <div className="page">
      {/* Hero: what this is, in one line, and what comes out of it */}
      <section className="relative overflow-hidden rounded-[32px] bg-ink px-6 py-12 text-ivory sm:px-12 sm:py-16">
        <div aria-hidden="true" className="pointer-events-none absolute -right-24 -top-24 size-[420px] rounded-full bg-[radial-gradient(circle,rgb(216_207_188/0.18),transparent_65%)]" />
        <div className="relative grid gap-10 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] lg:items-end">
          <div>
            <p className="inline-flex items-center gap-2 rounded-full border border-ivory/20 px-3 py-1 text-[13px] text-brass-light">
              <Sparkles aria-hidden="true" className="size-3.5" />Free haircut suggestions{shopName ? ` · for ${shopName}` : ""}
            </p>
            <h1 className="mt-5 font-display text-[46px] leading-[1.02] sm:text-[68px]">Find the cut that suits you</h1>
            <p className="mt-4 max-w-xl text-lg leading-relaxed text-ivory/75">
              Answer three short steps, add a photo or take one with your camera, and get suggestions your barber can actually follow.
            </p>
          </div>
          <ol className="grid gap-3 sm:grid-cols-3 lg:grid-cols-1">
            {["Tell us the occasion", "Describe your hair", "Upload or snap a photo"].map((t, i) => (
              <li key={t} className="flex items-center gap-3 rounded-2xl border border-ivory/15 bg-ivory/5 px-4 py-3">
                <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-brass-light font-display text-[18px] text-ink">{i + 1}</span>
                <span className="text-[15px]">{t}</span>
                {i === 2 && <Camera aria-hidden="true" className="ml-auto size-4 text-brass-light" />}
              </li>
            ))}
          </ol>
        </div>
      </section>

      <div className="mt-10 grid gap-8 lg:grid-cols-[minmax(0,1fr)_20rem]">
        {!user ? (
          <Card className="flex flex-col items-start gap-4 p-8">
            <p className="font-display text-[30px] leading-tight">Sign in to start</p>
            <p className="text-ink-muted">Your consultation is saved to your account, so you can preview styles and share it with a shop when you book.</p>
            <div className="flex gap-2">
              <Link href={`/login?next=${encodeURIComponent(`/consult${shop ? `?shop=${shop}` : ""}`)}`} className="inline-flex min-h-11 items-center rounded-full bg-action px-5 font-medium text-deep hover:bg-action-deep">Sign in</Link>
              <Link href={`/register?next=${encodeURIComponent("/consult")}`} className="inline-flex min-h-11 items-center rounded-full border border-line-strong bg-paper px-5 font-medium hover:border-charcoal">Create account</Link>
            </div>
          </Card>
        ) : (
          <Card className="p-6 sm:p-10">
            <ActionForm action={createConsultation} className="flex flex-col gap-10">
              <input type="hidden" name="shop" value={shop} />
              <ConsultationFields mode="customer" />
              <div className="flex flex-col gap-4 border-t border-line pt-8">
                <Notice>
                  {aiOn ? "Suggestions are written by an AI model from your text answers. " : "Suggestions come from our style guide based on your answers. "}
                  They’re illustrative — your barber confirms what’s achievable, and prices only ever come from the shop.
                </Notice>
                <div><SubmitButton variant="gold" size="lg" pendingLabel="Preparing your suggestions…">Get my suggestions</SubmitButton></div>
              </div>
            </ActionForm>
          </Card>
        )}

        <aside className="flex flex-col gap-4 lg:sticky lg:top-24 lg:self-start">
          <p className="text-[13px] font-medium uppercase tracking-[0.12em] text-brass">What you’ll get</p>
          {GETS.map((g) => (
            <div key={g.title} className="flex gap-4 rounded-2xl border border-line bg-paper p-4">
              <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl bg-sand text-brass"><g.icon aria-hidden="true" className="size-5" /></span>
              <div>
                <p className="font-medium">{g.title}</p>
                <p className="mt-0.5 text-[13px] leading-relaxed text-ink-muted">{g.body}</p>
              </div>
            </div>
          ))}
          <div className="flex gap-3 rounded-2xl bg-sand/60 p-4 text-[13px] leading-relaxed text-charcoal">
            <Lock aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-brass" />
            Your photo is private. The camera never records — only the still you keep is saved, and you can delete it any time.
          </div>
        </aside>
      </div>
    </div>
  );
}
