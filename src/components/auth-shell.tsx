import Image from "next/image";
import type { ReactNode } from "react";
import { Eyebrow } from "./ui";

/**
 * Sign-in and sign-up: the form on paper beside a photograph of a barber at work.
 * The photograph hides on a phone so the form is the first thing on screen.
 */
export function AuthShell({ eyebrow, title, description, children, aside }: { eyebrow: string; title: string; description: ReactNode; children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="page !py-10 sm:!py-14">
      <div className="grid overflow-hidden rounded-[28px] border border-line bg-paper shadow-[var(--shadow-soft)] lg:grid-cols-[1.05fr_1fr]">
        <div className="relative hidden min-h-[640px] lg:block">
          <Image
            src="/assets/img/photo-f195948209-960.webp"
            alt="A barber lining up a customer’s beard with a straight razor"
            fill
            sizes="(min-width: 1024px) 640px, 0px"
            className="object-cover object-[50%_40%]"
            priority
          />
          <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-deep/85 via-deep/20 to-transparent" />
          <div className="absolute inset-x-10 bottom-10 text-cream">
            <p className="font-display text-[40px] leading-[1.05]">Your notes, your price, <span className="text-brass-light">your barber.</span></p>
            <p className="mt-3 max-w-sm text-[15px] leading-relaxed text-cream/80">Requests go to the barber who will cut. They answer within 24 hours, and you pay at the shop.</p>
          </div>
        </div>
        <div className="flex flex-col justify-center gap-8 p-8 sm:p-12">
          <div>
            <Eyebrow className="mb-3">{eyebrow}</Eyebrow>
            <h1 className="font-display text-[44px] leading-[1.02] text-ink">{title}</h1>
            <div className="mt-3 max-w-md text-ink-muted">{description}</div>
          </div>
          <div className="max-w-md">{children}</div>
          {aside}
        </div>
      </div>
    </div>
  );
}
