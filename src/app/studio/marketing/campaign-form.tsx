"use client";

import { useState, useTransition } from "react";
import { Sparkles } from "lucide-react";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Field, Input, buttonClass, cx, inputClass } from "@/components/ui";
import { draftCampaign, sendCampaign } from "@/app/actions/platform";

export function CampaignForm({ audience, blockedUntil }: { audience: number; blockedUntil: string | null }) {
  const [goal, setGoal] = useState("");
  const [name, setName] = useState("");
  const [body, setBody] = useState("");
  const [ai, setAi] = useState(false);
  const [note, setNote] = useState("");
  const [pending, start] = useTransition();

  const draft = () =>
    start(async () => {
      const out = await draftCampaign(goal);
      if (out.error) return setNote(out.error);
      setName(out.name ?? "");
      setBody(out.body ?? "");
      setAi(true);
      setNote(out.source === "claude" ? "AI draft — edit it so it sounds like you." : "Template draft (AI key not configured) — edit before sending.");
    });

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2 rounded-2xl border border-dashed border-line-strong p-4">
        <label htmlFor="goal" className="text-sm font-medium">What’s it for?</label>
        <div className="flex flex-wrap gap-2">
          <input id="goal" value={goal} onChange={(e) => setGoal(e.target.value)} placeholder="e.g. New Sunday hours from January" className={cx(inputClass, "min-w-0 flex-1")} />
          <button type="button" onClick={draft} disabled={pending} className={cx(buttonClass({ variant: "secondary" }), "gap-2")}>
            <Sparkles aria-hidden="true" className="size-4" />{pending ? "Drafting…" : "Draft with AI"}
          </button>
        </div>
        {note && <p className="text-[13px] text-ink-muted">{note}</p>}
      </div>
      <ActionForm action={sendCampaign} className="flex flex-col gap-3">
        <input type="hidden" name="ai_drafted" value={ai ? "1" : "0"} />
        <Field label="Campaign name" htmlFor="cname"><Input id="cname" name="name" value={name} onChange={(e) => setName(e.target.value)} required maxLength={80} /></Field>
        <Field label="Message" htmlFor="cbody" hint={`${body.length}/600 · sent as an in-app notification`}>
          <textarea id="cbody" name="body" value={body} onChange={(e) => setBody(e.target.value)} rows={4} maxLength={600} required className={cx(inputClass, "min-h-28 py-3")} />
        </Field>
        <div className="flex flex-wrap items-center gap-3">
          <SubmitButton pendingLabel="Sending…">Send to {audience} opted-in {audience === 1 ? "customer" : "customers"}</SubmitButton>
          {blockedUntil && <span className="text-[13px] text-warn">Frequency cap: next send allowed {blockedUntil}.</span>}
        </div>
      </ActionForm>
    </div>
  );
}
