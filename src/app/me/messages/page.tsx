import Link from "next/link";
import type { Metadata } from "next";
import { EmptyState, Monogram, PageHeader, ButtonLink, cx } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { all } from "@/lib/db";
import { formatDateTime } from "@/lib/time";
import { MARKET } from "@/lib/market";

export const metadata: Metadata = { title: "Messages" };

export default async function MyMessages() {
  const user = await requireUser("/me/messages");
  const convs = all<{ id: string; name: string; slug: string; customer_unread: number; last_message_at: string; last: string | null }>(
    `SELECT c.id, o.name, o.slug, c.customer_unread, c.last_message_at,
            (SELECT COALESCE(CASE WHEN m.side = 'shop' THEN m.translation END, m.body) FROM messages m WHERE m.conversation_id = c.id ORDER BY m.created_at DESC LIMIT 1) AS last
     FROM conversations c JOIN organizations o ON o.id = c.org_id WHERE c.customer_user_id = ? ORDER BY c.last_message_at DESC`,
    user.id,
  );
  return (
    <div className="page max-w-3xl">
      <PageHeader eyebrow="Your account" title="Messages" description="Conversations with shops, in your language." />
      {convs.length === 0 ? (
        <EmptyState title="No messages yet" action={<ButtonLink href="/search" variant="secondary">Find a barber</ButtonLink>}>Open a shop’s profile and choose “Message the shop”.</EmptyState>
      ) : (
        <ul className="overflow-hidden rounded-[var(--radius-card)] border border-line bg-paper">
          {convs.map((c) => (
            <li key={c.id}>
              <Link href={`/me/messages/${c.id}`} className="flex items-center gap-4 border-b border-line px-5 py-4 transition-colors last:border-0 hover:bg-sand/50">
                <Monogram name={c.name} size="sm" />
                <div className="min-w-0 flex-1">
                  <p className={cx("truncate", c.customer_unread > 0 && "font-semibold")}>{c.name}</p>
                  <p className="truncate text-sm text-ink-muted">{c.last}</p>
                </div>
                <span className="text-[12px] text-ink-muted">{formatDateTime(c.last_message_at, MARKET.timezone)}</span>
                {c.customer_unread > 0 && <span className="size-2 rounded-full bg-brass" aria-label="Unread" />}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
