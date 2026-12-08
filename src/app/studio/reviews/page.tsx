import type { Metadata } from "next";
import { Flag, Star } from "lucide-react";
import { Badge, Card, EmptyState, PageHeader, Textarea } from "@/components/ui";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { requireWorkspace } from "@/lib/permissions";
import { all } from "@/lib/db";
import { formatDate } from "@/lib/time";
import { replyToReview, reportReview } from "@/app/actions/platform";

export const metadata: Metadata = { title: "Studio · Reviews" };

export default async function ReviewsPage() {
  const ws = await requireWorkspace("reviews.manage");
  const reviews = all<{ id: string; rating: number; body: string; reply: string | null; status: string; created_at: string; name: string; service: string; staff: string }>(
    `SELECT r.id, r.rating, r.body, r.reply, r.status, r.created_at, u.name, sv.name AS service, st.display_name AS staff
     FROM reviews r JOIN users u ON u.id = r.user_id JOIN appointments a ON a.id = r.appointment_id JOIN services sv ON sv.id = a.service_id JOIN staff st ON st.id = a.staff_id
     WHERE r.org_id = ? ORDER BY r.created_at DESC`,
    ws.orgId,
  );
  const published = reviews.filter((r) => r.status !== "removed");
  const avg = published.length ? published.reduce((s, r) => s + r.rating, 0) / published.length : 0;
  const dist = [5, 4, 3, 2, 1].map((n) => ({ n, c: published.filter((r) => r.rating === n).length }));
  const unanswered = published.filter((r) => !r.reply).length;

  return (
    <>
      <PageHeader eyebrow="Reviews" title="What customers say" description="Only customers with a completed booking can review. Reply in public, or report a review that breaks the rules — a person on the trust team decides." />
      <div className="mb-8 grid gap-4 md:grid-cols-[16rem_minmax(0,1fr)]">
        <Card className="flex flex-col justify-center p-6">
          <p className="font-display text-[56px] leading-none tabular">{avg ? avg.toFixed(1) : "—"}</p>
          <p className="mt-2 flex gap-0.5" aria-label={`${avg.toFixed(1)} out of 5`}>
            {Array.from({ length: 5 }, (_, i) => <Star key={i} aria-hidden="true" className={`size-4 ${i < Math.round(avg) ? "fill-brass text-brass" : "text-line-strong"}`} />)}
          </p>
          <p className="mt-2 text-sm text-ink-muted">{published.length} reviews · {unanswered} without a reply</p>
        </Card>
        <Card className="flex flex-col justify-center gap-2 p-6">
          {dist.map((d) => (
            <div key={d.n} className="grid grid-cols-[2rem_1fr_2rem] items-center gap-3 text-sm">
              <span className="tabular text-ink-muted">{d.n}★</span>
              <span className="h-2 overflow-hidden rounded-full bg-sand"><span className="block h-full rounded-full bg-brass" style={{ width: `${published.length ? (d.c / published.length) * 100 : 0}%` }} /></span>
              <span className="tabular text-right text-ink-muted">{d.c}</span>
            </div>
          ))}
        </Card>
      </div>

      {reviews.length === 0 ? (
        <EmptyState title="No reviews yet">After a completed visit, customers are invited to leave one.</EmptyState>
      ) : (
        <ul className="flex flex-col gap-4">
          {reviews.map((r) => (
            <li key={r.id}>
              <Card className="p-6">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="flex gap-0.5" aria-label={`${r.rating} out of 5`}>
                    {Array.from({ length: 5 }, (_, i) => <Star key={i} aria-hidden="true" className={`size-4 ${i < r.rating ? "fill-brass text-brass" : "text-line-strong"}`} />)}
                  </span>
                  <span className="font-medium">{r.name}</span>
                  <span className="text-sm text-ink-muted">{r.service} with {r.staff} · {formatDate(r.created_at, ws.timezone)}</span>
                  {r.status === "reported" && <Badge tone="warn">Reported — awaiting trust team</Badge>}
                  {r.status === "removed" && <Badge tone="danger">Removed by trust team</Badge>}
                </div>
                <p className="mt-3 text-[16px] leading-relaxed">{r.body || <span className="text-ink-muted">No written comment.</span>}</p>
                <div className="mt-4 grid gap-4 border-t border-line pt-4 lg:grid-cols-[minmax(0,1fr)_16rem]">
                  <ActionForm action={replyToReview} className="flex flex-col gap-2">
                    <input type="hidden" name="id" value={r.id} />
                    <label htmlFor={`rp-${r.id}`} className="text-sm font-medium">Public reply</label>
                    <Textarea id={`rp-${r.id}`} name="reply" defaultValue={r.reply ?? ""} maxLength={1000} placeholder="Thank them, or explain what you’ve changed…" />
                    <div><SubmitButton size="sm" variant="secondary">{r.reply ? "Update reply" : "Publish reply"}</SubmitButton></div>
                  </ActionForm>
                  {r.status === "published" && (
                    <details className="text-sm">
                      <summary className="inline-flex cursor-pointer items-center gap-1.5 text-ink-muted hover:text-ink"><Flag aria-hidden="true" className="size-3.5" />Report this review</summary>
                      <ActionForm action={reportReview} className="mt-2 flex flex-col gap-2">
                        <input type="hidden" name="id" value={r.id} />
                        <label htmlFor={`rr-${r.id}`} className="sr-only">Reason</label>
                        <Textarea id={`rr-${r.id}`} name="reason" required minLength={10} placeholder="e.g. Not a real visit, personal details, abuse…" />
                        <p className="text-[12px] text-ink-muted">Low ratings alone aren’t grounds for removal.</p>
                        <div><SubmitButton size="sm" variant="danger">Send report</SubmitButton></div>
                      </ActionForm>
                    </details>
                  )}
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
