"use client";

import { useState, useTransition } from "react";
import { Bot, PenLine, Plus, Sparkles, Trash2, Wand2 } from "lucide-react";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Field, Input, Select, buttonClass, cx, inputClass } from "@/components/ui";
import { createShop, draftShopWithAI, type ShopDraft } from "@/app/actions/onboarding";

type Mode = "choose" | "ai" | "manual";
const EMPTY: ShopDraft = {
  name: "", kind: "shop", tagline: "", description: "", area: "Seomyeon", address: "", languages: ["ko"], walkins: true,
  open: "10:00", close: "21:00", closedDay: null, accessibility: "",
  services: [{ name: "Haircut", canonical: "classic_cut", duration: 30, price: 20000 }],
};
const EXAMPLE =
  "We're called Harbor Line Barbers, a three-chair shop in Gwangalli near the beach. Haircuts 22,000 won, skin fades 28,000, two-block 25,000, beard trims 12,000. Open 10am to 9pm, closed Mondays. We speak Korean and English and take walk-ins. Lift access.";
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export function Onboarding({ areas, languages, services }: { areas: string[]; languages: Record<string, string>; services: Record<string, string> }) {
  const [mode, setMode] = useState<Mode>("choose");
  const [text, setText] = useState("");
  const [draft, setDraft] = useState<ShopDraft | null>(null);
  const [note, setNote] = useState("");
  const [pending, start] = useTransition();

  const runAI = () =>
    start(async () => {
      setNote("");
      const out = await draftShopWithAI(text);
      if (out.error) return setNote(out.error);
      setDraft(out.draft!);
      setNote(out.source === "claude" ? "The assistant drafted this from your description. Check every price and hour — customers book from them." : "Drafted with simple rules (AI key not configured). Check and complete every field.");
    });

  const d = draft ?? EMPTY;
  const set = (patch: Partial<ShopDraft>) => setDraft({ ...d, ...patch });
  const setSvc = (i: number, patch: Partial<ShopDraft["services"][number]>) => set({ services: d.services.map((s, j) => (j === i ? { ...s, ...patch } : s)) });

  if (mode === "choose") {
    return (
      <div className="grid gap-4 md:grid-cols-2">
        {[
          { m: "ai" as const, icon: Bot, title: "Set up with the AI assistant", body: "Describe your shop in a few sentences — in English or Korean. The assistant drafts your profile, menu, prices and hours. You review everything before it goes live.", cta: "Use the assistant", tag: "About 2 minutes" },
          { m: "manual" as const, icon: PenLine, title: "Set up manually", body: "Fill in a short form yourself: name, area, services and prices, hours and languages. Nothing is sent to AI.", cta: "Fill in the form", tag: "About 5 minutes" },
        ].map((c) => (
          <button
            key={c.m}
            type="button"
            onClick={() => { setMode(c.m); if (c.m === "manual") setDraft(EMPTY); }}
            className="group flex flex-col items-start gap-4 rounded-[var(--radius-card)] border border-line bg-paper p-7 text-left transition duration-200 hover:-translate-y-0.5 hover:border-line-strong hover:shadow-[var(--shadow-soft)]"
          >
            <span className="inline-flex size-12 items-center justify-center rounded-2xl bg-brass-soft text-brass"><c.icon aria-hidden="true" className="size-6" /></span>
            <span className="font-display text-[30px] leading-tight">{c.title}</span>
            <span className="text-[15px] leading-relaxed text-ink-muted">{c.body}</span>
            <span className="mt-auto flex w-full items-center justify-between pt-2">
              <span className={buttonClass({ variant: c.m === "ai" ? "gold" : "secondary" })}>{c.cta}</span>
              <span className="text-[13px] text-ink-muted">{c.tag}</span>
            </span>
          </button>
        ))}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <button type="button" onClick={() => { setMode("choose"); setDraft(null); setNote(""); }} className="self-start text-sm text-ink-muted underline underline-offset-4 hover:text-ink">← Choose another way</button>

      {mode === "ai" && (
        <section className="rounded-[var(--radius-card)] border border-brass/25 bg-brass-soft/50 p-6">
          <h2 className="flex items-center gap-2 font-display text-[28px]"><Sparkles aria-hidden="true" className="size-5 text-brass" />Tell the assistant about your shop</h2>
          <p className="mt-1 text-sm text-ink-muted">Name, neighbourhood, services with prices, opening hours, languages, walk-ins. The more you include, the less you edit.</p>
          <label htmlFor="desc" className="sr-only">Describe your shop</label>
          <textarea id="desc" value={text} onChange={(e) => setText(e.target.value)} rows={5} maxLength={3000} placeholder={EXAMPLE} className={cx(inputClass, "mt-4 min-h-32 py-3 leading-relaxed")} />
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <button type="button" onClick={runAI} disabled={pending} className={cx(buttonClass({ variant: "gold" }), "gap-2")}>
              <Wand2 aria-hidden="true" className="size-4" />{pending ? "Drafting your profile…" : draft ? "Draft again" : "Draft my profile"}
            </button>
            {!text && <button type="button" onClick={() => setText(EXAMPLE)} className="text-sm text-ink-muted underline underline-offset-4 hover:text-ink">Use an example</button>}
          </div>
          {note && <p className="mt-3 text-[13px] text-charcoal">{note}</p>}
        </section>
      )}

      {draft && (
        <ActionForm action={createShop} className="flex flex-col gap-6">
          <input type="hidden" name="mode" value={mode} />
          <section className="grid gap-4 rounded-[var(--radius-card)] border border-line bg-paper p-6 sm:grid-cols-2">
            <h2 className="font-display text-[26px] sm:col-span-2">{mode === "ai" ? "Review your draft" : "Your shop"}</h2>
            <Field label="Shop name" htmlFor="o-name"><Input id="o-name" name="name" value={d.name} onChange={(e) => set({ name: e.target.value })} required maxLength={80} /></Field>
            <Field label="Type" htmlFor="o-kind">
              <Select id="o-kind" name="kind" value={d.kind} onChange={(e) => set({ kind: e.target.value as ShopDraft["kind"] })}>
                <option value="shop">Barbershop with a team</option><option value="independent">Independent barber</option>
              </Select>
            </Field>
            <Field label="Tagline" htmlFor="o-tag" optional><Input id="o-tag" name="tagline" value={d.tagline} onChange={(e) => set({ tagline: e.target.value })} maxLength={120} /></Field>
            <Field label="Area" htmlFor="o-area">
              <Select id="o-area" name="area" value={d.area} onChange={(e) => set({ area: e.target.value })}>{areas.map((a) => <option key={a} value={a}>{a}</option>)}</Select>
            </Field>
            <div className="sm:col-span-2"><Field label="About" htmlFor="o-desc" optional><textarea id="o-desc" name="description" value={d.description} onChange={(e) => set({ description: e.target.value })} rows={3} maxLength={1200} className={cx(inputClass, "py-3")} /></Field></div>
            <Field label="Street and district" htmlFor="o-addr" optional><Input id="o-addr" name="address" value={d.address} onChange={(e) => set({ address: e.target.value })} maxLength={160} placeholder="Gwanganhaebyeon-ro, Suyeong-gu" /></Field>
            <Field label="Accessibility" htmlFor="o-acc" optional><Input id="o-acc" name="accessibility" value={d.accessibility} onChange={(e) => set({ accessibility: e.target.value })} maxLength={120} /></Field>
            <fieldset className="sm:col-span-2">
              <legend className="mb-2 text-sm font-medium">Languages you serve customers in</legend>
              <div className="flex flex-wrap gap-2">
                {Object.entries(languages).map(([k, v]) => (
                  <label key={k} className={cx("inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-full border px-3 text-sm", d.languages.includes(k) ? "border-bone bg-sand" : "border-line-strong")}>
                    <input type="checkbox" name="languages" value={k} checked={d.languages.includes(k)} onChange={(e) => set({ languages: e.target.checked ? [...d.languages, k] : d.languages.filter((x) => x !== k) })} className="size-4 accent-action" />{v}
                  </label>
                ))}
              </div>
            </fieldset>
          </section>

          <section className="grid gap-4 rounded-[var(--radius-card)] border border-line bg-paper p-6 sm:grid-cols-4">
            <h2 className="font-display text-[26px] sm:col-span-4">Hours</h2>
            <Field label="Opens" htmlFor="o-open"><Input id="o-open" name="open" type="time" value={d.open} onChange={(e) => set({ open: e.target.value })} required /></Field>
            <Field label="Closes" htmlFor="o-close"><Input id="o-close" name="close" type="time" value={d.close} onChange={(e) => set({ close: e.target.value })} required /></Field>
            <Field label="Closed on" htmlFor="o-closed">
              <Select id="o-closed" name="closedDay" value={d.closedDay ?? ""} onChange={(e) => set({ closedDay: e.target.value === "" ? null : Number(e.target.value) })}>
                <option value="">Open every day</option>{DAYS.map((day, i) => <option key={day} value={i}>{day}</option>)}
              </Select>
            </Field>
            <label className="flex items-end gap-2 pb-3 text-sm"><input type="checkbox" name="walkins" value="1" checked={d.walkins} onChange={(e) => set({ walkins: e.target.checked })} className="size-4 accent-action" />Take walk-ins</label>
          </section>

          <section className="flex flex-col gap-3 rounded-[var(--radius-card)] border border-line bg-paper p-6">
            <h2 className="font-display text-[26px]">Services and prices</h2>
            <p className="-mt-2 text-sm text-ink-muted">Prices in won. Customers see exactly these numbers.</p>
            {d.services.map((s, i) => (
              <div key={i} className="grid gap-2 rounded-2xl border border-line p-3 sm:grid-cols-[1.4fr_1.2fr_6rem_8rem_auto] sm:items-end">
                <Field label="Service" htmlFor={`sn-${i}`}><Input id={`sn-${i}`} name="svc_name" value={s.name} onChange={(e) => setSvc(i, { name: e.target.value })} maxLength={80} /></Field>
                <Field label="Comparable to" htmlFor={`sc-${i}`}>
                  <Select id={`sc-${i}`} name="svc_canonical" value={s.canonical} onChange={(e) => setSvc(i, { canonical: e.target.value })}>{Object.entries(services).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select>
                </Field>
                <Field label="Minutes" htmlFor={`sd-${i}`}><Input id={`sd-${i}`} name="svc_duration" type="number" min={5} max={240} value={s.duration} onChange={(e) => setSvc(i, { duration: Number(e.target.value) })} /></Field>
                <Field label="Price (₩)" htmlFor={`sp-${i}`}><Input id={`sp-${i}`} name="svc_price" inputMode="numeric" value={String(s.price)} onChange={(e) => setSvc(i, { price: Number(e.target.value.replace(/\D/g, "")) || 0 })} /></Field>
                <button type="button" onClick={() => set({ services: d.services.filter((_, j) => j !== i) })} disabled={d.services.length === 1} aria-label={`Remove ${s.name || "service"}`} className="inline-flex size-11 items-center justify-center rounded-full text-ink-muted hover:bg-danger-soft hover:text-danger disabled:opacity-30">
                  <Trash2 aria-hidden="true" className="size-4" />
                </button>
              </div>
            ))}
            <button type="button" onClick={() => set({ services: [...d.services, { name: "", canonical: "classic_cut", duration: 30, price: 0 }] })} className={cx(buttonClass({ variant: "secondary", size: "sm" }), "gap-2 self-start")}>
              <Plus aria-hidden="true" className="size-4" />Add a service
            </button>
          </section>

          <section className="flex flex-col gap-3 rounded-[var(--radius-card)] border border-line bg-paper p-6">
            {d.kind === "shop" && <label className="flex items-center gap-3 text-sm"><input type="checkbox" name="cuts" value="1" defaultChecked className="size-4 accent-action" />I also cut hair here (give me a chair on the booking page)</label>}
            <label className="flex items-start gap-3 text-sm"><input type="checkbox" name="confirm" value="1" required className="mt-0.5 size-4 accent-action" />I checked these details. Prices, hours and services are accurate, and I’m authorised to list this business.</label>
            <div><SubmitButton variant="gold" size="lg" pendingLabel="Creating your studio…">Create my shop</SubmitButton></div>
            <p className="text-[12px] text-ink-muted">Your profile goes live unverified. Our Busan team checks your business registration for the verified badge.</p>
          </section>
        </ActionForm>
      )}
    </div>
  );
}
