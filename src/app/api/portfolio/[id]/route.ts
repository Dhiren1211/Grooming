import { get } from "@/lib/db";
import { readMedia } from "@/lib/media";

/** Public portfolio photos: served only while the item is published and its shop is active. */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const item = get<{ media_id: string }>(
    `SELECT p.media_id FROM portfolio_items p JOIN organizations o ON o.id = p.org_id WHERE p.id = ? AND p.status = 'published' AND o.active = 1`,
    id,
  );
  const file = item ? readMedia(item.media_id) : null;
  if (!file) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(file.bytes), {
    headers: { "Content-Type": file.mime, "Cache-Control": "public, max-age=300", "X-Content-Type-Options": "nosniff" },
  });
}
