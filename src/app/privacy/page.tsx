import Link from "next/link";
import type { Metadata } from "next";
import { Card, Notice, PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Privacy & photos" };

export default function PrivacyPage() {
  const sections = [
    { h: "Photos are private by default", p: "A consultation photo is visible only to you. If you choose to share a consultation when booking, only that shop’s staff can view it, for that booking. Every staff view is logged." },
    { h: "Your photo goes to AI only when you ask", p: "Consultation suggestions are written from your text answers only. A preview of you with a new cut sends that one photo to Google Gemini, and only after you tick the consent box for that preview. We don’t keep the photo you choose for it or the preview." },
    { h: "No training, no portfolios", p: "We don’t use your photos or consultations to train models, and they never appear in a public portfolio. That would need a separate, explicit yes." },
    { h: "Walk-in photos are temporary", p: "If a shop takes a photo during a walk-in consultation, it’s attached to that visit only and deleted automatically when the visit ends." },
    { h: "We don’t guess who you are", p: "We never infer ethnicity, religion, gender identity, age or health from photos or text. Suggestions use only what you tell us." },
    { h: "You’re in control", p: "Stop sharing a consultation, delete a photo, download all your data or delete your account at any time." },
  ];
  return (
    <div className="page page-3xl">
      <PageHeader eyebrow="Trust" title="Privacy & photos" description="Plain-language summary of how we handle your information in the pilot." />
      <div className="grid gap-3 sm:grid-cols-2">
        {sections.map((s) => (
          <Card key={s.h} className="p-5">
            <h2 className="font-sans text-[17px] font-semibold tracking-normal">{s.h}</h2>
            <p className="mt-1.5 text-sm leading-relaxed text-charcoal">{s.p}</p>
          </Card>
        ))}
      </div>
      <div className="mt-6 flex flex-col gap-3">
        <Link href="/me/privacy" className="font-medium text-ink underline decoration-brass/50 decoration-1 underline-offset-4 transition-colors hover:decoration-ink">Go to your privacy controls →</Link>
        <Notice tone="warn">Pilot summary — the full, legally reviewed privacy policy for each country must be published before public launch.</Notice>
      </div>
    </div>
  );
}
