import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { Card, Notice, PageHeader } from "@/components/ui";
import { ConsultationResultView } from "@/components/consultation-result";
import { requireWorkspace } from "@/lib/permissions";
import { get } from "@/lib/db";
import { audit } from "@/lib/audit";
import { PURPOSES, LENGTHS, MAINTENANCE, type ConsultationResult } from "@/lib/consultation";

export const metadata: Metadata = { title: "Studio · Consultation" };

export default async function StudioConsultation({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ws = await requireWorkspace("consultations.view");
  const c = get<{
    id: string;
    context: string;
    purpose: keyof typeof PURPOSES;
    desired_impression: string;
    current_length: keyof typeof LENGTHS | "";
    desired_length: keyof typeof LENGTHS | "";
    maintenance: keyof typeof MAINTENANCE | "";
    beard: string;
    rules_text: string;
    notes: string;
    result_json: string | null;
    ai_source: string | null;
    photo_media_id: string | null;
    shared_org_id: string | null;
    retention: string;
    walkin_org: string | null;
  }>(
    `SELECT c.*, (SELECT l.org_id FROM queue_tickets t JOIN locations l ON l.id = t.location_id WHERE t.consultation_id = c.id LIMIT 1) AS walkin_org
     FROM consultations c WHERE c.id = ? AND c.deleted_at IS NULL`,
    id,
  );
  // Visible only if explicitly shared with this org, or captured here as a walk-in.
  if (!c || !c.result_json || (c.shared_org_id !== ws.orgId && c.walkin_org !== ws.orgId)) notFound();
  audit({ actor: ws.user.id, orgId: ws.orgId, action: "consultation.viewed", resourceType: "consultation", resourceId: c.id });
  const result = JSON.parse(c.result_json) as ConsultationResult;
  const brief: [string, string][] = [
    ["Purpose", PURPOSES[c.purpose] ?? c.purpose],
    ["Wants to come across as", c.desired_impression],
    ["Current length", c.current_length ? LENGTHS[c.current_length] : ""],
    ["Wants", c.desired_length ? LENGTHS[c.desired_length] : ""],
    ["Upkeep", c.maintenance ? MAINTENANCE[c.maintenance] : ""],
    ["Beard", c.beard],
    ["Rules to respect", c.rules_text],
    ["Notes", c.notes],
  ].filter(([, v]) => v) as [string, string][];

  return (
    <>
      <PageHeader
        eyebrow={c.context === "walkin" ? "Walk-in consultation" : "Shared by the customer"}
        title="Consultation"
        description="Confirm feasibility, scope, price and duration with the customer before starting."
      />
      <div className="grid gap-8 lg:grid-cols-[1fr_17rem]">
        <ConsultationResultView result={result} source={c.ai_source} />
        <aside className="flex flex-col gap-4">
          <Card className="p-5">
            <h2 className="mb-3 font-sans text-[17px] font-semibold tracking-normal">Customer’s brief</h2>
            <dl className="flex flex-col gap-2 text-sm">
              {brief.map(([k, v]) => (
                <div key={k}><dt className="text-xs text-ink-muted">{k}</dt><dd>{v}</dd></div>
              ))}
            </dl>
          </Card>
          {c.photo_media_id ? (
            <Card className="p-5">
              <h2 className="mb-3 font-sans text-[17px] font-semibold tracking-normal">Photo</h2>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/api/media/${c.photo_media_id}`} alt="Customer’s current hair, shared for this consultation" width={240} height={240} className="aspect-square w-full rounded-xl object-cover" />
              <p className="mt-2 text-xs text-ink-muted">
                {c.retention === "ephemeral" ? "Deleted automatically when the visit ends." : "Shared for this booking only. Don’t download or reuse."}
              </p>
            </Card>
          ) : (
            <Notice>No photo shared.</Notice>
          )}
        </aside>
      </div>
    </>
  );
}
