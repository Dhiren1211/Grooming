import type { Metadata } from "next";
import { Download } from "lucide-react";
import { Badge, Card, Field, Input, PageHeader, Select, Textarea, cx } from "@/components/ui";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { requireWorkspace, can } from "@/lib/permissions";
import { all, get } from "@/lib/db";
import { MARKET, LANGUAGE_NAMES } from "@/lib/market";
import { WEEKDAYS } from "@/lib/queries";
import { PLANS } from "@/lib/plans";
import { changePlan, saveHours, saveShopProfile } from "@/app/actions/platform";

export const metadata: Metadata = { title: "Studio · Settings" };

const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

export default async function SettingsPage() {
  const ws = await requireWorkspace("settings.manage");
  const org = get<{ name: string; tagline: string; description: string; verified: number; plan: string; accepts_messages: number; onboarding: string }>(
    `SELECT name, tagline, description, verified, plan, accepts_messages, onboarding FROM organizations WHERE id = ?`,
    ws.orgId,
  )!;
  const loc = get<{ address: string; area: string; languages: string; accessibility: string; walkins: number; cancel_notice_hours: number; policy_text: string }>(
    `SELECT address, area, languages, accessibility, walkins, cancel_notice_hours, policy_text FROM locations WHERE id = ?`,
    ws.locationId,
  )!;
  const hours = new Map(all<{ weekday: number; open_min: number; close_min: number }>(`SELECT weekday, open_min, close_min FROM location_hours WHERE location_id = ?`, ws.locationId).map((h) => [h.weekday, h]));
  const langs = new Set(loc.languages.split(","));
  const canBill = can(ws.role, "billing.manage");

  return (
    <>
      <PageHeader
        eyebrow="Settings"
        title="Shop profile & plan"
        description={<>What customers see on your profile and in search. {org.verified ? <Badge tone="green">Verified business</Badge> : <Badge tone="warn">Verification pending</Badge>}</>}
      />
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="flex min-w-0 flex-col gap-6">
          <Card className="p-6">
            <h2 className="mb-4 font-display text-[26px]">Profile</h2>
            <ActionForm action={saveShopProfile} className="grid gap-4 sm:grid-cols-2">
              <Field label="Shop name" htmlFor="nm"><Input id="nm" name="name" defaultValue={org.name} required maxLength={80} /></Field>
              <Field label="Tagline" htmlFor="tg" optional><Input id="tg" name="tagline" defaultValue={org.tagline} maxLength={120} /></Field>
              <div className="sm:col-span-2"><Field label="About" htmlFor="ds" optional><Textarea id="ds" name="description" defaultValue={org.description} maxLength={1200} /></Field></div>
              <Field label="Area" htmlFor="ar">
                <Select id="ar" name="area" defaultValue={loc.area}>
                  {Object.keys(MARKET.areas).map((a) => <option key={a} value={a}>{a}</option>)}
                </Select>
              </Field>
              <Field label="Street and district" htmlFor="ad" hint="No unit numbers needed — customers see this on the map card."><Input id="ad" name="address" defaultValue={loc.address} maxLength={160} /></Field>
              <fieldset className="sm:col-span-2">
                <legend className="mb-2 text-sm font-medium">Languages your team speaks</legend>
                <div className="flex flex-wrap gap-2">
                  {Object.entries(LANGUAGE_NAMES).map(([k, v]) => (
                    <label key={k} className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-full border border-line-strong px-3 text-sm has-[:checked]:border-bone has-[:checked]:bg-sand">
                      <input type="checkbox" name="languages" value={k} defaultChecked={langs.has(k)} className="size-4 accent-action" />{v}
                    </label>
                  ))}
                </div>
              </fieldset>
              <Field label="Accessibility" htmlFor="ac" optional><Input id="ac" name="accessibility" defaultValue={loc.accessibility} maxLength={120} placeholder="Lift to 2F, step-free inside" /></Field>
              <Field label="Cancellation notice (hours)" htmlFor="cn"><Input id="cn" name="notice" type="number" min={0} max={72} defaultValue={loc.cancel_notice_hours} /></Field>
              <div className="sm:col-span-2"><Field label="Policies shown before booking" htmlFor="pl"><Textarea id="pl" name="policy" defaultValue={loc.policy_text} maxLength={600} /></Field></div>
              <div className="flex flex-wrap gap-6 sm:col-span-2">
                <label className="inline-flex cursor-pointer items-center gap-2 text-sm"><input type="checkbox" name="walkins" value="1" defaultChecked={loc.walkins === 1} className="size-4 accent-action" />Take walk-ins</label>
                <label className="inline-flex cursor-pointer items-center gap-2 text-sm"><input type="checkbox" name="messages" value="1" defaultChecked={org.accepts_messages === 1} className="size-4 accent-action" />Accept customer messages</label>
              </div>
              <div className="sm:col-span-2"><SubmitButton>Save profile</SubmitButton></div>
            </ActionForm>
          </Card>

          <Card className="p-6">
            <h2 className="mb-4 font-display text-[26px]">Opening hours</h2>
            <ActionForm action={saveHours} className="flex flex-col gap-2">
              {WEEKDAYS.map((d, wd) => {
                const h = hours.get(wd);
                return (
                  <div key={d} className="grid grid-cols-[7rem_auto_1fr] items-center gap-3 sm:grid-cols-[8rem_auto_8rem_8rem]">
                    <span className="text-sm font-medium">{d}</span>
                    <label className="inline-flex items-center gap-2 text-sm text-ink-muted"><input type="checkbox" name={`open-${wd}`} value="1" defaultChecked={Boolean(h)} className="size-4 accent-action" />Open</label>
                    <div className="col-span-3 flex gap-2 sm:col-span-2">
                      <label className="sr-only" htmlFor={`f-${wd}`}>{d} opens</label>
                      <Input id={`f-${wd}`} name={`from-${wd}`} type="time" defaultValue={hhmm(h?.open_min ?? 600)} />
                      <label className="sr-only" htmlFor={`t-${wd}`}>{d} closes</label>
                      <Input id={`t-${wd}`} name={`to-${wd}`} type="time" defaultValue={hhmm(h?.close_min ?? 1260)} />
                    </div>
                  </div>
                );
              })}
              <div className="mt-2"><SubmitButton>Save hours</SubmitButton></div>
            </ActionForm>
          </Card>
        </div>

        <aside className="flex flex-col gap-6">
          <Card className="p-5">
            <h2 className="font-display text-[24px]">Plan</h2>
            <p className="mt-1 text-sm text-ink-muted">Free for every shop during the Busan pilot. Your plan sets which tools appear once billing starts.</p>
            <ActionForm action={changePlan} className="mt-4 flex flex-col gap-2">
              {PLANS.map((p) => (
                <label key={p.id} className={cx("flex cursor-pointer items-start gap-3 rounded-2xl border p-3 text-sm transition", org.plan === p.id ? "border-bone bg-sand" : "border-line hover:border-line-strong", !canBill && "pointer-events-none opacity-70")}>
                  <input type="radio" name="plan" value={p.id} defaultChecked={org.plan === p.id} disabled={!canBill} className="mt-1 size-4 accent-action" />
                  <span className="flex-1">
                    <span className="flex items-baseline justify-between gap-2"><span className="font-medium">{p.name}</span><span className="tabular text-ink-muted">{p.priceLabel}</span></span>
                    <span className="block text-[12px] text-ink-muted">{p.short}</span>
                  </span>
                </label>
              ))}
              {canBill ? <SubmitButton size="sm" variant="secondary">Change plan</SubmitButton> : <p className="text-[12px] text-ink-muted">Only the owner can change the plan.</p>}
            </ActionForm>
            <a href="/pricing" className="mt-3 inline-block text-sm font-medium underline decoration-brass/50 underline-offset-4 hover:decoration-ink">Compare plans</a>
          </Card>
          <Card className="p-5">
            <h2 className="font-display text-[24px]">Your data</h2>
            <p className="mt-1 text-sm text-ink-muted">Export everything as CSV — it’s yours, whether you stay or go.</p>
            <ul className="mt-3 flex flex-col gap-2">
              {[["bookings", "Bookings"], ["customers", "Customer notes"], ["payments", "Payments"], ["services", "Services & prices"]].map(([t, l]) => (
                <li key={t}>
                  <a href={`/api/studio/export?type=${t}`} className="flex min-h-10 items-center justify-between rounded-xl border border-line px-3 text-sm hover:border-line-strong">
                    {l} <Download aria-hidden="true" className="size-4 text-ink-muted" />
                  </a>
                </li>
              ))}
            </ul>
          </Card>
          <p className="px-1 text-[12px] text-ink-muted">Set up {org.onboarding === "ai" ? "with the AI assistant" : org.onboarding === "manual" ? "by hand" : "by the Tonsor team"}.</p>
        </aside>
      </div>
    </>
  );
}
