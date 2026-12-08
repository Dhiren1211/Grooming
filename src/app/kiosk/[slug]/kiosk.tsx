"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import { Check, Scissors } from "lucide-react";
import { kioskJoin, type KioskState } from "@/app/actions/kiosk";
import { cx } from "@/components/ui";

const IDLE_MS = 60_000;

function Go() {
  const { pending } = useFormStatus();
  return (
    <button disabled={pending} className="min-h-20 w-full rounded-full bg-bone text-2xl font-semibold text-deep transition hover:bg-[#e9e2d2] active:translate-y-px disabled:opacity-60">
      {pending ? "Adding you…" : "Join the queue"}
    </button>
  );
}

/** One screen, big targets; it clears itself after a minute idle or 20 seconds after a ticket is shown. */
export function Kiosk({ slug, shopName, services, waiting }: { slug: string; shopName: string; services: { id: string; name: string; price: string; duration: number }[]; waiting: number }) {
  const [state, action] = useActionState<KioskState, FormData>(kioskJoin, null);
  const [round, setRound] = useState(0);
  const [dismissed, setDismissed] = useState<KioskState>(null);
  const [svc, setSvc] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const reset = () => {
      setSvc("");
      setDismissed(state);
      setRound((r) => r + 1);
    };
    const arm = () => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(reset, state?.ticket ? 20_000 : IDLE_MS);
    };
    arm();
    window.addEventListener("pointerdown", arm);
    window.addEventListener("keydown", arm);
    return () => {
      if (timer.current) clearTimeout(timer.current);
      window.removeEventListener("pointerdown", arm);
      window.removeEventListener("keydown", arm);
    };
  }, [state]);

  const live = state !== dismissed ? state : null;
  const shown = live?.ticket ?? null;

  return (
    <div key={round} className="flex min-h-dvh flex-col bg-ivory px-6 py-10 text-ink sm:px-12">
      <header className="flex items-center justify-between">
        <p className="flex items-center gap-3 font-display text-[34px]"><Scissors aria-hidden="true" className="size-7 text-brass" />{shopName}</p>
        <p className="text-lg text-ink-muted tabular">{waiting} waiting now</p>
      </header>
      {shown ? (
        <div className="m-auto flex max-w-xl flex-col items-center gap-6 text-center" role="status">
          <span className="inline-flex size-20 items-center justify-center rounded-full bg-ok-soft text-ok"><Check aria-hidden="true" className="size-10" /></span>
          <p className="text-2xl">You’re in, {shown.name}.</p>
          <p className="font-display text-[120px] leading-none tabular">{shown.code}</p>
          <p className="text-xl text-ink-muted">
            {shown.ahead === 0 ? "You’re next." : `${shown.ahead} ahead of you`} · about {shown.low}–{shown.high} min. Watch the screen for your number.
          </p>
        </div>
      ) : (
        <form action={action} className="mx-auto mt-10 flex w-full max-w-3xl flex-col gap-8">
          <input type="hidden" name="shop" value={slug} />
          <h1 className="font-display text-[56px] leading-none">Walk-in? Check yourself in.</h1>
          <fieldset className="flex flex-col gap-3">
            <legend className="mb-3 text-xl text-ink-muted">1 · What would you like?</legend>
            <div className="grid gap-3 sm:grid-cols-2">
              {services.map((s) => (
                <label key={s.id} className={cx("flex min-h-20 cursor-pointer items-center justify-between gap-3 rounded-2xl border-2 px-5 text-lg transition", svc === s.id ? "border-bone bg-sand" : "border-line hover:border-line-strong")}>
                  <input type="radio" name="service" value={s.id} checked={svc === s.id} onChange={() => setSvc(s.id)} className="sr-only" />
                  <span className="font-medium">{s.name}</span>
                  <span className="text-right text-base text-ink-muted tabular">{s.price}<br />{s.duration} min</span>
                </label>
              ))}
            </div>
          </fieldset>
          <label className="flex flex-col gap-3">
            <span className="text-xl text-ink-muted">2 · Your first name</span>
            <input name="name" autoComplete="off" maxLength={30} className="min-h-20 rounded-2xl border-2 border-line bg-paper px-5 text-2xl focus:border-bone focus:outline-none" />
          </label>
          {live?.error && <p role="alert" className="rounded-xl bg-danger-soft px-4 py-3 text-lg text-danger">{live.error}</p>}
          <Go />
          <p className="text-center text-sm text-ink-muted">Only your first name is shown on the queue screen. This screen clears itself after a minute.</p>
        </form>
      )}
    </div>
  );
}
