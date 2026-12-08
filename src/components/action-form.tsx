"use client";

import { useActionState, useEffect, useRef, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { buttonClass, cx } from "./ui";

export type ActionState = { error?: string; ok?: string } | null;
export type FormAction = (prev: ActionState, formData: FormData) => Promise<ActionState>;

/**
 * Form wrapper for server actions: progressive enhancement, inline result
 * announced via aria-live, focus moves to the error on failure.
 */
export function ActionForm({
  action,
  children,
  className,
  resetOnOk,
}: {
  action: FormAction;
  children: ReactNode;
  className?: string;
  resetOnOk?: boolean;
}) {
  const [state, formAction] = useActionState(action, null);
  const errRef = useRef<HTMLParagraphElement>(null);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state?.error) errRef.current?.focus();
    if (state?.ok && resetOnOk) formRef.current?.reset();
  }, [state, resetOnOk]);

  return (
    <form ref={formRef} action={formAction} className={className}>
      {children}
      <div aria-live="polite" className="empty:hidden">
        {state?.error && (
          <p ref={errRef} tabIndex={-1} className="mt-3 rounded-xl bg-danger-soft px-3 py-2 text-sm text-danger">
            {state.error}
          </p>
        )}
        {state?.ok && <p className="mt-3 rounded-xl bg-ok-soft px-3 py-2 text-sm text-ok">{state.ok}</p>}
      </div>
    </form>
  );
}

export function SubmitButton({
  children,
  pendingLabel = "Saving…",
  variant = "primary",
  size = "md",
  className,
  name,
  value,
}: {
  children: ReactNode;
  pendingLabel?: string;
  variant?: "primary" | "secondary" | "ghost" | "danger" | "copper" | "gold";
  size?: "sm" | "md" | "lg";
  className?: string;
  name?: string;
  value?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" name={name} value={value} disabled={pending} aria-disabled={pending} className={cx(buttonClass({ variant, size }), className)}>
      {pending && (
        <svg aria-hidden="true" viewBox="0 0 24 24" className="size-4 animate-spin">
          <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeOpacity=".25" strokeWidth="3" />
          <path d="M21 12a9 9 0 0 0-9-9" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
        </svg>
      )}
      {pending ? pendingLabel : children}
    </button>
  );
}
