import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { Card, Textarea } from "@/components/ui";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { requireUser } from "@/lib/auth";
import { all, get, run } from "@/lib/db";
import { MessageThread, type ThreadMessage } from "@/components/message-thread";
import { sendCustomerMessage } from "@/app/actions/customer";
import { MARKET } from "@/lib/market";

export const metadata: Metadata = { title: "Conversation" };

export default async function MyConversation({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser(`/me/messages/${id}`);
  const conv = get<{ id: string; name: string; slug: string; customer_unread: number }>(
    `SELECT c.id, o.name, o.slug, c.customer_unread FROM conversations c JOIN organizations o ON o.id = c.org_id WHERE c.id = ? AND c.customer_user_id = ?`,
    id,
    user.id,
  );
  if (!conv) notFound();
  if (conv.customer_unread > 0) run(`UPDATE conversations SET customer_unread = 0 WHERE id = ?`, conv.id);
  const messages = all<ThreadMessage>(`SELECT id, side, body, lang, translation, translation_lang, created_at FROM messages WHERE conversation_id = ? ORDER BY created_at`, conv.id);
  return (
    <div className="page max-w-3xl">
      <nav aria-label="Breadcrumb" className="mb-6 text-sm text-ink-muted">
        <Link href="/me/messages" className="hover:text-ink">Messages</Link> <span aria-hidden="true">/</span> <span className="text-ink">{conv.name}</span>
      </nav>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="font-display text-[44px] leading-tight">{conv.name}</h1>
        <Link href={`/shops/${conv.slug}/book`} className="text-sm font-medium underline decoration-brass/50 underline-offset-4 hover:decoration-ink">Book a time</Link>
      </div>
      <Card className="mt-6 flex flex-col gap-6 p-6">
        <MessageThread messages={messages} shopName={conv.name} timezone={MARKET.timezone} />
        <ActionForm action={sendCustomerMessage} resetOnOk className="flex flex-col gap-3 border-t border-line pt-5">
          <input type="hidden" name="shop" value={conv.slug} />
          <label htmlFor="msg" className="sr-only">Reply</label>
          <Textarea id="msg" name="body" required maxLength={2000} placeholder="Write a reply…" />
          <div><SubmitButton pendingLabel="Sending…">Send</SubmitButton></div>
        </ActionForm>
      </Card>
    </div>
  );
}
