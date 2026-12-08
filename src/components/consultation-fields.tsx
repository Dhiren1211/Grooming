import type { ReactNode } from "react";
import { Field, Input, Select, Textarea } from "./ui";
import { PhotoCapture } from "./photo-capture";
import { LENGTHS, MAINTENANCE, PURPOSES } from "@/lib/consultation";

/** A numbered step: the number in a ring, a title and a one-line why. */
function Step({ n, title, why, children }: { n: number; title: string; why: string; children: ReactNode }) {
  return (
    <section aria-labelledby={`step-${n}`} className="grid gap-5 border-t border-line pt-8 first:border-0 first:pt-0 md:grid-cols-[3rem_minmax(0,1fr)]">
      <span aria-hidden="true" className="inline-flex size-11 items-center justify-center rounded-full border border-bone/40 bg-sand font-display text-[22px] text-brass-light">{n}</span>
      <div className="flex min-w-0 flex-col gap-5">
        <div>
          <h2 id={`step-${n}`} className="font-display text-[30px] leading-tight">{title}</h2>
          <p className="mt-1 text-[15px] text-ink-muted">{why}</p>
        </div>
        {children}
      </div>
    </section>
  );
}

export function ConsultationFields({ mode }: { mode: "customer" | "walkin" }) {
  const you = mode === "customer";
  return (
    <div className="flex flex-col gap-10">
      <Step n={1} title={you ? "What’s it for?" : "What’s the cut for?"} why="The occasion shapes the options. Nothing here implies one “correct” look.">
      <fieldset>
        <legend className="mb-1 text-sm font-medium">What’s the haircut for?</legend>
        <p className="mb-3 text-[13px] text-ink-muted">This shapes the suggestions. A purpose never implies one “correct” look.</p>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {Object.entries(PURPOSES).map(([k, v], i) => (
            <label
              key={k}
              className="flex min-h-12 cursor-pointer items-center gap-2.5 rounded-2xl border border-line-strong bg-paper px-3.5 py-2.5 text-[15px] transition-[border-color,background-color] duration-150 hover:border-charcoal has-[:checked]:border-action has-[:checked]:bg-action-soft has-[:focus-visible]:ring-4 has-[:focus-visible]:ring-action/15"
            >
              <input type="radio" name="purpose" value={k} required defaultChecked={i === 0} className="size-4 accent-action" />
              {v}
            </label>
          ))}
        </div>
      </fieldset>

      </Step>

      <Step n={2} title={you ? "Your hair now, and the goal" : "Hair now and the goal"} why="Skip anything you’re unsure about — your barber fills the gaps.">
      <Field label="How do you want to come across?" htmlFor="desiredImpression" optional hint="In your own words, e.g. “sharp but approachable”.">
        <Input id="desiredImpression" name="desiredImpression" maxLength={200} autoComplete="off" placeholder="Sharp but approachable…" />
      </Field>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Current length" htmlFor="currentLength" optional>
          <Select id="currentLength" name="currentLength" defaultValue="">
            <option value="">Not sure</option>
            {Object.entries(LENGTHS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </Select>
        </Field>
        <Field label="Length you want" htmlFor="desiredLength" optional>
          <Select id="desiredLength" name="desiredLength" defaultValue="">
            <option value="">Open to suggestions</option>
            {Object.entries(LENGTHS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </Select>
        </Field>
        <Field label="Upkeep you’re happy with" htmlFor="maintenance" optional>
          <Select id="maintenance" name="maintenance" defaultValue="">
            <option value="">No preference</option>
            {Object.entries(MAINTENANCE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </Select>
        </Field>
        <Field label="Daily styling time (minutes)" htmlFor="stylingMinutes" optional>
          <Input id="stylingMinutes" name="stylingMinutes" type="number" inputMode="numeric" min={0} max={60} placeholder="5…" />
        </Field>
      </div>

      <Field label="Beard" htmlFor="beard" optional>
        <Input id="beard" name="beard" maxLength={120} autoComplete="off" placeholder="e.g. keep length, tidy the cheek line…" />
      </Field>

      <Field
        label={you ? "Rules you need to follow" : "Rules the customer mentioned"}
        htmlFor="rulesText"
        optional
        hint="Only if a school, workplace or personal rule applies. We never assume one."
      >
        <Textarea id="rulesText" name="rulesText" maxLength={400} rows={2} placeholder="e.g. hair must not touch the collar…" />
      </Field>

      <Field label="Anything else" htmlFor="notes" optional>
        <Textarea id="notes" name="notes" maxLength={800} rows={3} placeholder={you ? "What you liked or didn’t like about past cuts…" : "What the customer described…"} />
      </Field>

      </Step>

      <Step n={3} title={you ? "Add a photo (optional)" : "Photo (optional)"} why={you ? "A current photo makes the advice specific — and lets you preview styles on yourself." : "Only with the customer’s okay."}>
      <fieldset className="rounded-2xl border border-line bg-ivory/60 p-4">
        <legend className="sr-only">Photo</legend>
        <p className="mb-4 text-[13px] leading-snug text-ink-muted">
          {you
            ? "A current photo helps your barber judge what’s achievable. It stays private: only you, and a shop you choose to share with, can see it. It is sent to an AI service only if you ask for a preview, with a separate yes each time, and never used for training or portfolios."
            : "Ask first. The photo is attached to this walk-in only and deleted automatically when the visit ends. It is not sent to any AI service."}
        </p>
        <PhotoCapture name="photo" facing={you ? "user" : "environment"} />
        <label className="mt-3 flex cursor-pointer gap-3 text-sm leading-snug">
          <input type="checkbox" name="consentPhoto" className="mt-0.5 size-4 shrink-0 accent-action" />
          <span>
            {you
              ? "I agree to this photo being stored privately for this consultation. I can delete it any time."
              : "The customer agreed to a photo for this consultation, explained as above."}
          </span>
        </label>
        <p className="mt-2 text-xs text-ink-muted">JPEG, PNG or WebP, up to 5 MB. You can skip the photo — text works fine.</p>
      </fieldset>
      </Step>
    </div>
  );
}
