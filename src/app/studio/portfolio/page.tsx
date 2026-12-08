import type { Metadata } from "next";
import { ImagePlus } from "lucide-react";
import { Badge, Card, EmptyState, Field, Input, PageHeader, Select } from "@/components/ui";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { requireWorkspace } from "@/lib/permissions";
import { all } from "@/lib/db";
import { formatDate } from "@/lib/time";
import { addPortfolioItem, setPortfolioStatus } from "@/app/actions/platform";

export const metadata: Metadata = { title: "Studio · Portfolio" };

export default async function PortfolioPage() {
  const ws = await requireWorkspace("portfolio.manage");
  const items = all<{ id: string; caption: string; tags: string; status: string; created_at: string; staff: string | null }>(
    `SELECT p.id, p.caption, p.tags, p.status, p.created_at, st.display_name AS staff FROM portfolio_items p LEFT JOIN staff st ON st.id = p.staff_id
     WHERE p.org_id = ? AND p.status <> 'removed' ORDER BY p.created_at DESC`,
    ws.orgId,
  );
  const team = all<{ id: string; display_name: string }>(`SELECT id, display_name FROM staff WHERE org_id = ? AND active = 1 ORDER BY display_name`, ws.orgId);

  return (
    <>
      <PageHeader eyebrow="Portfolio" title="Show your work" description="Photos appear on your public profile. Only publish photos you took, with the client’s consent to show them." />
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <section aria-label="Published photos">
          {items.length === 0 ? (
            <EmptyState title="No photos yet">Add your best fades, crops and perms — customers decide faster when they can see real work.</EmptyState>
          ) : (
            <ul className="grid grid-cols-2 gap-4 md:grid-cols-3">
              {items.map((p) => (
                <li key={p.id}>
                  <Card className="overflow-hidden">
                    <div className="relative aspect-square bg-sand">
                      {/* eslint-disable-next-line @next/next/no-img-element -- private uploads served by our own route */}
                      <img src={`/api/portfolio/${p.id}`} alt={p.caption || "Portfolio photo"} className={`size-full object-cover ${p.status === "hidden" ? "opacity-40" : ""}`} loading="lazy" />
                      {p.status === "hidden" && <Badge tone="outline" className="absolute left-2 top-2 bg-paper">Hidden</Badge>}
                    </div>
                    <div className="flex flex-col gap-2 p-3">
                      <p className="truncate text-sm font-medium">{p.caption || "Untitled"}</p>
                      <p className="truncate text-[12px] text-ink-muted">{p.staff ?? "Shop"} · {formatDate(p.created_at, ws.timezone)}</p>
                      <ActionForm action={setPortfolioStatus}>
                        <input type="hidden" name="id" value={p.id} />
                        <SubmitButton size="sm" variant="ghost" name="status" value={p.status === "hidden" ? "published" : "hidden"}>
                          {p.status === "hidden" ? "Show on profile" : "Hide"}
                        </SubmitButton>
                      </ActionForm>
                    </div>
                  </Card>
                </li>
              ))}
            </ul>
          )}
        </section>
        <Card className="h-fit p-5">
          <h2 className="flex items-center gap-2 font-display text-[24px]"><ImagePlus aria-hidden="true" className="size-5 text-brass" />Add a photo</h2>
          <ActionForm action={addPortfolioItem} resetOnOk className="mt-4 flex flex-col gap-3">
            <Field label="Photo" htmlFor="pf" hint="JPEG, PNG or WebP up to 5 MB.">
              <input id="pf" name="photo" type="file" accept="image/jpeg,image/png,image/webp" required className="text-sm file:mr-3 file:rounded-full file:border file:border-line-strong file:bg-paper file:px-4 file:py-2 file:text-ink" />
            </Field>
            <Field label="Caption" htmlFor="cap" optional><Input id="cap" name="caption" maxLength={120} placeholder="Mid skin fade, textured top" /></Field>
            <Field label="Tags" htmlFor="tags" optional><Input id="tags" name="tags" maxLength={120} placeholder="fade, crop" /></Field>
            <Field label="Barber" htmlFor="stf">
              <Select id="stf" name="staff" defaultValue={ws.staffId ?? ""}>
                <option value="">The shop</option>
                {team.map((t) => <option key={t.id} value={t.id}>{t.display_name}</option>)}
              </Select>
            </Field>
            <label className="flex cursor-pointer items-start gap-3 rounded-xl bg-sand/60 p-3 text-sm">
              <input type="checkbox" name="rights" value="1" required className="mt-0.5 size-4 accent-action" />
              <span>I took this photo or have the rights to it, and the client agreed to it being shown publicly.</span>
            </label>
            <SubmitButton pendingLabel="Uploading…">Publish</SubmitButton>
          </ActionForm>
        </Card>
      </div>
    </>
  );
}
