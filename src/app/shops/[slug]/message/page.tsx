import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import type { Metadata } from "next";
import { Languages } from "lucide-react";
import { Card, Notice, Textarea } from "@/components/ui";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { currentUser } from "@/lib/auth";
import { all, get } from "@/lib/db";
import { MessageThread, type ThreadMessage } from "@/components/message-thread";
import { sendCustomerMessage } from "@/app/actions/customer";

export const metadata: Metadata = { title: "Message the shop" };

export default async function MessageShopPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const user = await currentUser();
  if (!user) redirect(`/login?next=/shops/${slug}/message`);
  const shop = get<{ id: string; name: string; accepts_messages: number; timezone: string }>(
    `SELECT o.id, o.name, o.accepts_messages, l.timezone FROM organizations o JOIN locations l ON l.org_id = o.id WHERE o.slug = ? AND o.active = 1`,
    slug,
  );
  if (!shop) notFound();
  const conv = get<{ id: string }>(`SELECT id FROM conversations WHERE org_id = ? AND customer_user_id = ?`, shop.id, user.id);
  const messages = conv ? all<ThreadMessage>(`SELECT id, side, body, lang, translation, translation_lang, created_at FROM messages WHERE conversation_id = ? ORDER BY created_at`, conv.id) : [];

  return (
    <div className="page max-w-3xl">
      <nav aria-label="Breadcrumb" className="mb-6 text-sm text-ink-muted">
        <Link href={`/shops/${slug}`} className="hover:text-ink">{shop.name}</Link> <span aria-hidden="true">/</span> <span className="text-ink">Message</span>
      </nav>
      <h1 className="font-display text-[44px] leading-tight">Message {shop.name}</h1>
      <p className="mt-2 flex items-center gap-2 text-ink-muted"><Languages aria-hidden="true" className="size-4" />Write in any language — Korean, English, 中文, 日本語, Tiếng Việt, বাংলা… The shop sees a translation with your original beside it.</p>
      {!shop.accepts_messages ? (
        <div className="mt-8"><Notice tone="warn">This shop isn’t taking messages right now. You can still book online.</Notice></div>
      ) : (
        <Card className="mt-8 flex flex-col gap-6 p-6">
          {messages.length > 0 ? <MessageThread messages={messages} shopName={shop.name} timezone={shop.timezone} /> : <p className="text-sm text-ink-muted">Ask about a style, a time, prices or parking. For a booking, the booking page shows live times.</p>}
          <ActionForm action={sendCustomerMessage} resetOnOk className="flex flex-col gap-3 border-t border-line pt-5">
            <input type="hidden" name="shop" value={slug} />
            <label htmlFor="msg" className="sr-only">Your message</label>
            <Textarea id="msg" name="body" required maxLength={2000} placeholder="Hello, do you have time for a skin fade on Saturday afternoon?" />
            <div className="flex items-center gap-3">
              <SubmitButton pendingLabel="Sending…">Send</SubmitButton>
              <Link href={`/shops/${slug}/book`} className="text-sm font-medium underline decoration-brass/50 underline-offset-4 hover:decoration-ink">Or see live times</Link>
            </div>
          </ActionForm>
        </Card>
      )}
    </div>
  );
}
