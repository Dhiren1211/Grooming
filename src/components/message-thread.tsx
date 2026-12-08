import { Languages } from "lucide-react";
import { cx } from "./ui";
import { LANGUAGE_NAMES } from "@/lib/market";
import { formatDateTime } from "@/lib/time";

export type ThreadMessage = { id: string; side: "customer" | "shop"; body: string; lang: string | null; translation: string | null; translation_lang: string | null; created_at: string };

/** The customer's view: their own words as written; a shop reply shows the translation into their language first. */
export function MessageThread({ messages, shopName, timezone }: { messages: ThreadMessage[]; shopName: string; timezone: string }) {
  return (
    <ol className="flex flex-col gap-4">
      {messages.map((m) => {
        const mine = m.side === "customer";
        const translated = !mine && m.translation;
        return (
          <li key={m.id} className={cx("flex max-w-[85%] flex-col gap-1", mine ? "self-end items-end" : "self-start")}>
            <div className={cx("rounded-2xl px-4 py-3 text-[15px] leading-relaxed", mine ? "rounded-br-md bg-ink text-ivory" : "rounded-bl-md border border-line bg-paper")}>
              <p lang={(translated ? m.translation_lang : m.lang) ?? undefined}>{translated ? m.translation : m.body}</p>
              {translated && (
                <details className="mt-2 border-t border-line pt-2 text-[13px] text-ink-muted">
                  <summary className="inline-flex cursor-pointer items-center gap-1.5"><Languages aria-hidden="true" className="size-3.5" />Translated · show original</summary>
                  <p lang={m.lang ?? undefined} className="mt-1">{m.body}</p>
                </details>
              )}
            </div>
            <p className="text-[11px] text-ink-muted">{mine ? "You" : shopName} · {formatDateTime(m.created_at, timezone)}{mine && m.translation ? ` · shop sees it in ${LANGUAGE_NAMES[m.translation_lang ?? ""] ?? "English"}` : ""}</p>
          </li>
        );
      })}
    </ol>
  );
}
