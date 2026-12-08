"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { CalendarPlus, Languages, Sparkles } from "lucide-react";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { buttonClass, cx, inputClass } from "@/components/ui";
import { draftInboxReply, sendShopMessage } from "@/app/actions/platform";
import type { Intent } from "@/lib/inbox";

/**
 * Reply box. "Draft with AI" fills the box for a person to edit; nothing is sent until they press
 * Send (V4 §18). A detected booking request links to the booking flow with the service preselected.
 */
export function Composer({ conversationId, customerLang, customerLangName, bookHref, serviceIds, aiOn }: {
  aiOn: boolean;
  conversationId: string;
  customerLang: string;
  customerLangName: string;
  bookHref: string;
  serviceIds: Record<string, string>;
}) {
  const [body, setBody] = useState("");
  const [ai, setAi] = useState(false);
  const [intent, setIntent] = useState<Intent | null>(null);
  const [note, setNote] = useState("");
  const [pending, start] = useTransition();

  const draft = () =>
    start(async () => {
      setNote("");
      const out = await draftInboxReply(conversationId);
      if (out.error) return setNote(out.error);
      setBody(out.reply ?? "");
      setIntent(out.intent ?? null);
      setAi(true);
      setNote(out.source === "claude" ? "Drafted by AI — read and edit before sending." : "Drafted from a template (AI key not configured) — edit before sending.");
    });

  const svc = intent?.service ? serviceIds[intent.service] : undefined;

  return (
    <div className="flex flex-col gap-3">
      {intent && intent.summary !== "No booking request found" && (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-brass/30 bg-brass-soft px-4 py-3 text-sm">
          <CalendarPlus aria-hidden="true" className="size-4 text-brass" />
          <span><span className="font-medium">Booking request detected:</span> {intent.summary}</span>
          <Link href={`${bookHref}${svc ? `?service=${svc}` : ""}`} className="ml-auto text-[13px] font-medium underline decoration-brass/50 underline-offset-4 hover:decoration-ink">
            Open booking page
          </Link>
        </div>
      )}
      <ActionForm action={sendShopMessage} resetOnOk className="flex flex-col gap-3">
        <input type="hidden" name="conversation" value={conversationId} />
        <input type="hidden" name="ai_drafted" value={ai ? "1" : "0"} />
        <label htmlFor="reply" className="sr-only">Reply</label>
        <textarea
          id="reply"
          name="body"
          rows={4}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder="Write a reply…"
          className={cx(inputClass, "min-h-28 py-3 leading-relaxed")}
          maxLength={2000}
        />
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" onClick={draft} disabled={pending} className={cx(buttonClass({ variant: "secondary", size: "sm" }), "gap-2")}>
            <Sparkles aria-hidden="true" className="size-4" />
            {pending ? "Drafting…" : "Draft with AI"}
          </button>
          {customerLang !== "en" && customerLang !== "ko" && (
            <label className="inline-flex min-h-10 cursor-pointer items-center gap-2 text-sm text-charcoal">
              <input type="checkbox" name="translate" value="1" defaultChecked className="size-4 accent-action" />
              <Languages aria-hidden="true" className="size-4 text-ink-muted" />
              Also send in {customerLangName}
              {!aiOn && <span className="text-[12px] text-ink-muted">(needs the AI key — sent in your language for now)</span>}
            </label>
          )}
          <SubmitButton size="sm" className="ml-auto" pendingLabel="Sending…">Send</SubmitButton>
        </div>
        {note && <p className="text-[13px] text-ink-muted">{note}</p>}
      </ActionForm>
    </div>
  );
}
