import Link from "next/link";
import type { Metadata } from "next";
import { Languages, Sparkles } from "lucide-react";
import { Badge, EmptyState, Monogram, PageHeader, cx } from "@/components/ui";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { requireWorkspace } from "@/lib/permissions";
import { all, get, run } from "@/lib/db";
import { formatDateTime } from "@/lib/time";
import { LANGUAGE_NAMES } from "@/lib/market";
import { ruleIntent } from "@/lib/inbox";
import { setConversationStatus } from "@/app/actions/platform";
import { Composer } from "./composer";

export const metadata: Metadata = { title: "Studio · Inbox" };

type Conv = { id: string; status: string; shop_unread: number; last_message_at: string; name: string; lang: string; last: string | null; assigned: string | null };

export default async function InboxPage({ searchParams }: { searchParams: Promise<{ c?: string; status?: string }> }) {
  const sp = await searchParams;
  const ws = await requireWorkspace("inbox.manage");
  const showClosed = sp.status === "closed";
  const convs = all<Conv>(
    `SELECT c.id, c.status, c.shop_unread, c.last_message_at, u.name, u.preferred_language AS lang, c.assigned_staff_id AS assigned,
            (SELECT COALESCE(m.translation, m.body) FROM messages m WHERE m.conversation_id = c.id ORDER BY m.created_at DESC LIMIT 1) AS last
     FROM conversations c JOIN users u ON u.id = c.customer_user_id
     WHERE c.org_id = ? AND c.status = ? ORDER BY c.last_message_at DESC`,
    ws.orgId,
    showClosed ? "closed" : "open",
  );
  const activeId = convs.find((c) => c.id === sp.c)?.id ?? (sp.c ? get<{ id: string }>(`SELECT id FROM conversations WHERE id = ? AND org_id = ?`, sp.c, ws.orgId)?.id : convs[0]?.id);
  const active = activeId
    ? get<Conv>(
        `SELECT c.id, c.status, c.shop_unread, c.last_message_at, u.name, u.preferred_language AS lang, c.assigned_staff_id AS assigned, NULL AS last
         FROM conversations c JOIN users u ON u.id = c.customer_user_id WHERE c.id = ? AND c.org_id = ?`,
        activeId,
        ws.orgId,
      )
    : undefined;
  const messages = active
    ? all<{ id: string; side: "customer" | "shop"; body: string; lang: string | null; translation: string | null; translation_lang: string | null; ai_drafted: number; created_at: string; sender: string | null }>(
        `SELECT m.id, m.side, m.body, m.lang, m.translation, m.translation_lang, m.ai_drafted, m.created_at, u.name AS sender
         FROM messages m LEFT JOIN users u ON u.id = m.sender_user_id WHERE m.conversation_id = ? ORDER BY m.created_at`,
        active.id,
      )
    : [];
  // Opening a conversation marks it read for the shop.
  if (active && active.shop_unread > 0) run(`UPDATE conversations SET shop_unread = 0 WHERE id = ?`, active.id);
  const lastCustomer = [...messages].reverse().find((m) => m.side === "customer");
  const intent = lastCustomer ? ruleIntent(`${lastCustomer.body}\n${lastCustomer.translation ?? ""}`) : null;
  const team = all<{ id: string; display_name: string }>(`SELECT id, display_name FROM staff WHERE org_id = ? AND active = 1 ORDER BY display_name`, ws.orgId);
  const serviceIds = Object.fromEntries(all<{ canonical: string; id: string }>(`SELECT canonical, id FROM services WHERE org_id = ? AND active = 1`, ws.orgId).map((s) => [s.canonical, s.id]));
  const unreadTotal = all<{ n: number }>(`SELECT COUNT(*) AS n FROM conversations WHERE org_id = ? AND shop_unread > 0`, ws.orgId)[0]?.n ?? 0;

  return (
    <>
      <PageHeader
        eyebrow="Inbox"
        title="Messages"
        description="Customers write in their own language. You see a translation beside the original, and AI drafts wait for you to approve them."
      />
      <div className="mb-4 flex gap-2 text-sm">
        <Link href="/studio/inbox" className={cx("rounded-full px-3 py-1.5", !showClosed ? "bg-ink text-ivory" : "text-ink-muted hover:text-ink")}>
          Open {unreadTotal > 0 && <span className="ml-1 tabular">· {unreadTotal} unread</span>}
        </Link>
        <Link href="/studio/inbox?status=closed" className={cx("rounded-full px-3 py-1.5", showClosed ? "bg-ink text-ivory" : "text-ink-muted hover:text-ink")}>Closed</Link>
      </div>

      {convs.length === 0 && !active ? (
        <EmptyState title={showClosed ? "No closed conversations" : "No messages yet"}>
          When a customer writes from your profile, the conversation appears here.
        </EmptyState>
      ) : (
        <div className="grid min-h-[560px] overflow-hidden rounded-[var(--radius-card)] border border-line bg-paper shadow-[var(--shadow-soft)] lg:grid-cols-[18rem_minmax(0,1fr)]">
          <ul className="max-h-[640px] overflow-y-auto border-b border-line lg:border-b-0 lg:border-r">
            {convs.map((c) => (
              <li key={c.id}>
                <Link
                  href={`/studio/inbox?c=${c.id}${showClosed ? "&status=closed" : ""}`}
                  aria-current={c.id === active?.id ? "true" : undefined}
                  className={cx("flex gap-3 border-b border-line px-4 py-3.5 transition-colors", c.id === active?.id ? "bg-sand" : "hover:bg-sand/50")}
                >
                  <Monogram name={c.name} size="sm" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <p className={cx("truncate text-[15px]", c.shop_unread > 0 && c.id !== active?.id && "font-semibold")}>{c.name}</p>
                      {c.shop_unread > 0 && c.id !== active?.id && <span className="size-2 shrink-0 rounded-full bg-brass" aria-label="Unread" />}
                    </div>
                    <p className="truncate text-[13px] text-ink-muted">{c.last ?? "—"}</p>
                    <p className="mt-0.5 text-[11px] text-ink-muted">{LANGUAGE_NAMES[c.lang] ?? c.lang} · {formatDateTime(c.last_message_at, ws.timezone)}</p>
                  </div>
                </Link>
              </li>
            ))}
          </ul>

          {active ? (
            <section aria-label={`Conversation with ${active.name}`} className="flex min-w-0 flex-col">
              <header className="flex flex-wrap items-center gap-3 border-b border-line px-5 py-4">
                <div className="min-w-0 flex-1">
                  <h2 className="font-display text-[26px] leading-tight">{active.name}</h2>
                  <p className="text-[13px] text-ink-muted">Writes in {LANGUAGE_NAMES[active.lang] ?? active.lang}</p>
                </div>
                <ActionForm action={setConversationStatus} className="flex flex-wrap items-center gap-2">
                  <input type="hidden" name="conversation" value={active.id} />
                  <label htmlFor="assign" className="sr-only">Assign to</label>
                  <select id="assign" name="staff" defaultValue={active.assigned ?? ""} className="min-h-9 rounded-full border border-line-strong bg-paper px-3 text-sm">
                    <option value="">Unassigned</option>
                    {team.map((t) => <option key={t.id} value={t.id}>{t.display_name}</option>)}
                  </select>
                  <SubmitButton size="sm" variant="secondary" name="status" value="open">Assign</SubmitButton>
                  <SubmitButton size="sm" variant="ghost" name="status" value={active.status === "closed" ? "open" : "closed"}>
                    {active.status === "closed" ? "Reopen" : "Close"}
                  </SubmitButton>
                </ActionForm>
              </header>

              <ol className="flex flex-1 flex-col gap-4 overflow-y-auto px-5 py-6">
                {messages.map((m) => {
                  const mine = m.side === "shop";
                  return (
                    <li key={m.id} className={cx("flex max-w-[85%] flex-col gap-1", mine ? "self-end items-end" : "self-start")}>
                      <div className={cx("rounded-2xl px-4 py-3 text-[15px] leading-relaxed", mine ? "rounded-br-md bg-ink text-ivory" : "rounded-bl-md border border-line bg-ivory")}>
                        {!mine && m.translation ? (
                          <>
                            <p>{m.translation}</p>
                            <details className="mt-2 border-t border-line pt-2 text-[13px] text-ink-muted">
                              <summary className="inline-flex cursor-pointer items-center gap-1.5">
                                <Languages aria-hidden="true" className="size-3.5" /> Translated from {LANGUAGE_NAMES[m.lang ?? ""] ?? m.lang} · show original
                              </summary>
                              <p lang={m.lang ?? undefined} className="mt-1 text-charcoal">{m.body}</p>
                            </details>
                          </>
                        ) : (
                          <p lang={m.lang ?? undefined}>{m.body}</p>
                        )}
                        {mine && m.translation && (
                          <p lang={m.translation_lang ?? undefined} className="mt-2 border-t border-ivory/20 pt-2 text-[13px] text-ivory/75">
                            Sent in {LANGUAGE_NAMES[m.translation_lang ?? ""] ?? m.translation_lang}: {m.translation}
                          </p>
                        )}
                      </div>
                      <p className="flex items-center gap-1.5 text-[11px] text-ink-muted">
                        {mine ? m.sender ?? "Shop" : active.name} · {formatDateTime(m.created_at, ws.timezone)}
                        {m.ai_drafted === 1 && (
                          <Badge tone="outline"><Sparkles aria-hidden="true" className="size-3" />AI draft, approved</Badge>
                        )}
                      </p>
                    </li>
                  );
                })}
              </ol>

              <div className="border-t border-line p-5">
                {intent && intent.summary !== "No booking request found" && (
                  <p className="mb-3 text-[13px] text-ink-muted">
                    Latest message reads as: <span className="font-medium text-ink">{intent.summary}</span>
                  </p>
                )}
                <Composer
                  key={messages.length}
                  conversationId={active.id}
                  customerLang={active.lang}
                  customerLangName={LANGUAGE_NAMES[active.lang] ?? active.lang}
                  bookHref={`/shops/${ws.orgSlug}/book`}
                  serviceIds={serviceIds}
                  aiOn={Boolean(process.env.ANTHROPIC_API_KEY)}
                />
              </div>
            </section>
          ) : (
            <div className="p-8"><EmptyState title="Pick a conversation">Choose one on the left.</EmptyState></div>
          )}
        </div>
      )}
    </>
  );
}
