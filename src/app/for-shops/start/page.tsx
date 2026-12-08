import Link from "next/link";
import type { Metadata } from "next";
import { Eyebrow } from "@/components/ui";
import { currentUser, membershipsOf } from "@/lib/auth";
import { MARKET, LANGUAGE_NAMES } from "@/lib/market";
import { CANONICAL_SERVICES } from "@/lib/pricing";
import { Onboarding } from "./onboarding";

export const metadata: Metadata = { title: "List your shop" };

export default async function StartPage() {
  const user = await currentUser();
  const owns = user ? membershipsOf(user.id).filter((m) => m.role === "owner") : [];
  return (
    <div className="page max-w-5xl">
      <Eyebrow className="mb-3">For barbershops in {MARKET.city}</Eyebrow>
      <h1 className="font-display text-[46px] leading-[1.02] sm:text-[64px]">List your shop in minutes</h1>
      <p className="mt-4 max-w-2xl text-lg text-ink-muted">Free during the pilot. Let the AI assistant draft your profile from a short description, or fill it in yourself — either way you check every detail before it goes live.</p>
      {owns.length > 0 && (
        <p className="mt-4 text-sm text-ink-muted">You already own {owns.map((o) => o.org_name).join(", ")}. <Link href="/studio" className="underline">Open the studio</Link>, or add another shop below.</p>
      )}
      <div className="mt-10">
        {user ? (
          <Onboarding areas={Object.keys(MARKET.areas)} languages={LANGUAGE_NAMES} services={CANONICAL_SERVICES} />
        ) : (
          <div className="flex flex-col items-start gap-4 rounded-[var(--radius-card)] border border-line bg-paper p-8">
            <p className="text-lg">First, create an account or sign in — it becomes the owner login for your studio.</p>
            <div className="flex gap-3">
              <Link href="/register?next=/for-shops/start" className="inline-flex min-h-11 items-center rounded-full bg-bone px-6 font-medium text-deep hover:bg-[#e9e2d2]">Create an account</Link>
              <Link href="/login?next=/for-shops/start" className="inline-flex min-h-11 items-center rounded-full border border-line-strong px-6 font-medium hover:border-ink">Sign in</Link>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
