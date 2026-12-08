import type { Metadata } from "next";
import { AlertTriangle, Minus, Plus } from "lucide-react";
import { Badge, Card, EmptyState, Field, Input, PageHeader } from "@/components/ui";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { requireWorkspace } from "@/lib/permissions";
import { all } from "@/lib/db";
import { formatDate } from "@/lib/time";
import { adjustStock, saveInventoryItem } from "@/app/actions/platform";

export const metadata: Metadata = { title: "Studio · Inventory" };

export default async function InventoryPage() {
  const ws = await requireWorkspace("inventory.manage");
  const items = all<{ id: string; name: string; supplier: string; unit: string; stock: number; reorder_level: number; updated_at: string }>(
    `SELECT * FROM inventory_items WHERE org_id = ? ORDER BY (stock <= reorder_level) DESC, name`,
    ws.orgId,
  );
  const low = items.filter((i) => i.stock <= i.reorder_level);

  return (
    <>
      <PageHeader eyebrow="Inventory" title="Stock & supplies" description="Optional. Track the products you use and sell, and see what to reorder before you run out." />
      {low.length > 0 && (
        <div className="mb-6 flex items-center gap-3 rounded-[var(--radius-card)] border border-warn/30 bg-warn-soft px-5 py-4 text-warn">
          <AlertTriangle aria-hidden="true" className="size-5 shrink-0" />
          <p className="text-sm"><span className="font-medium">Reorder soon:</span> {low.map((i) => i.name).join(", ")}</p>
        </div>
      )}
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_20rem]">
        {items.length === 0 ? (
          <EmptyState title="Nothing tracked yet">Add the products you keep on the shelf.</EmptyState>
        ) : (
          <ul className="flex flex-col gap-2">
            {items.map((i) => {
              const isLow = i.stock <= i.reorder_level;
              return (
                <li key={i.id}>
                  <Card className="flex flex-wrap items-center gap-4 p-4">
                    <div className="min-w-0 flex-1">
                      <p className="flex items-center gap-2 font-medium">{i.name}{isLow && <Badge tone="warn">Low</Badge>}</p>
                      <p className="text-[12px] text-ink-muted">{i.supplier || "No supplier"} · reorder at {i.reorder_level} · updated {formatDate(i.updated_at, ws.timezone)}</p>
                    </div>
                    <p className="tabular font-display text-[28px] leading-none">{i.stock}<span className="ml-1 text-sm text-ink-muted">{i.unit}</span></p>
                    <ActionForm action={adjustStock} className="flex gap-1">
                      <input type="hidden" name="id" value={i.id} />
                      <button name="delta" value="-1" aria-label={`Use one ${i.name}`} className="inline-flex size-10 items-center justify-center rounded-full border border-line-strong hover:border-ink"><Minus aria-hidden="true" className="size-4" /></button>
                      <button name="delta" value="1" aria-label={`Add one ${i.name}`} className="inline-flex size-10 items-center justify-center rounded-full border border-line-strong hover:border-ink"><Plus aria-hidden="true" className="size-4" /></button>
                    </ActionForm>
                  </Card>
                </li>
              );
            })}
          </ul>
        )}
        <Card className="h-fit p-5">
          <h2 className="font-display text-[24px]">Add an item</h2>
          <ActionForm action={saveInventoryItem} resetOnOk className="mt-4 flex flex-col gap-3">
            <Field label="Name" htmlFor="in"><Input id="in" name="name" required maxLength={80} placeholder="Matte clay 85g" /></Field>
            <Field label="Supplier" htmlFor="is" optional><Input id="is" name="supplier" maxLength={80} /></Field>
            <div className="grid grid-cols-3 gap-2">
              <Field label="In stock" htmlFor="ist"><Input id="ist" name="stock" type="number" min={0} defaultValue={0} /></Field>
              <Field label="Reorder at" htmlFor="ir"><Input id="ir" name="reorder" type="number" min={0} defaultValue={2} /></Field>
              <Field label="Unit" htmlFor="iu"><Input id="iu" name="unit" defaultValue="pcs" maxLength={20} /></Field>
            </div>
            <SubmitButton>Add</SubmitButton>
          </ActionForm>
        </Card>
      </div>
    </>
  );
}
