import type { Metadata } from "next";
import { Badge, Card, Field, Input, Monogram, PageHeader, Select, buttonClass } from "@/components/ui";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { changeRole, inviteStaff, revokeInvitation } from "@/app/actions/platform";
import { requireWorkspace, can } from "@/lib/permissions";
import { all, get } from "@/lib/db";
import { LANGUAGE_NAMES } from "@/lib/queries";
import { revokeMember, toggleDelegation } from "@/app/actions/studio";

export const metadata: Metadata = { title: "Studio · Team" };

export default async function StaffPage() {
  const ws = await requireWorkspace("dashboard.view");
  const staff = all<{ id: string; display_name: string; title: string; languages: string; specialties: string; user_id: string | null; delegate_decisions: number; email: string | null }>(
    `SELECT s.id, s.display_name, s.title, s.languages, s.specialties, s.user_id, s.delegate_decisions, u.email
     FROM staff s LEFT JOIN users u ON u.id = s.user_id WHERE s.org_id = ? AND s.active = 1 ORDER BY s.display_name`,
    ws.orgId,
  );
  const members = can(ws.role, "staff.view")
    ? all<{ id: string; role: string; name: string; email: string; user_id: string }>(
        `SELECT m.id, m.role, u.name, u.email, u.id AS user_id FROM memberships m JOIN users u ON u.id = m.user_id
         WHERE m.org_id = ? AND m.status = 'active' ORDER BY m.role, u.name`,
        ws.orgId,
      )
    : [];
  const invites = can(ws.role, "staff.manage")
    ? all<{ id: string; email: string; role: string; created_at: string }>(`SELECT id, email, role, created_at FROM invitations WHERE org_id = ? AND status = 'pending' ORDER BY created_at DESC`, ws.orgId)
    : [];
  const me = ws.staffId ? get<{ delegate_decisions: number }>(`SELECT delegate_decisions FROM staff WHERE id = ?`, ws.staffId) : null;

  return (
    <>
      <PageHeader title="Team" description="Who performs services, and who can use this workspace." />

      {me && (
        <Card className="mb-8 p-6">
          <h2 className="font-sans text-[17px] font-semibold tracking-normal">Your booking decisions</h2>
          <p className="mt-1 text-sm text-ink-muted">
            You accept or decline requests for your own chair. You can let managers decide for you — this is visible to them and logged.
          </p>
          <form action={toggleDelegation} className="mt-4 flex flex-wrap items-center gap-3">
            <label className="flex cursor-pointer items-center gap-3 text-sm">
              <input type="checkbox" name="delegate" defaultChecked={me.delegate_decisions === 1} className="size-4 accent-action" />
              Allow managers to accept or decline my requests
            </label>
            <button className={buttonClass({ variant: "secondary", size: "sm" })}>Save</button>
          </form>
        </Card>
      )}

      <h2 className="mb-3 text-[28px] leading-tight">Barbers</h2>
      <ul className="grid gap-3 md:grid-cols-2">
        {staff.map((s) => (
          <li key={s.id}>
            <Card className="flex h-full gap-4 p-5">
              <Monogram name={s.display_name} />
              <div className="min-w-0">
                <p className="font-semibold">{s.display_name}</p>
                <p className="text-sm text-ink-muted">{s.title} · {s.languages.split(",").map((l) => LANGUAGE_NAMES[l] ?? l).join(", ")}</p>
                <p className="mt-1 text-sm">{s.specialties}</p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {s.user_id ? <Badge tone="green">Has an account</Badge> : <Badge tone="outline">No account — managers decide requests</Badge>}
                  {s.delegate_decisions === 1 && <Badge tone="copper">Delegated decisions</Badge>}
                </div>
              </div>
            </Card>
          </li>
        ))}
      </ul>

      {members.length > 0 && (
        <>
          <h2 className="mb-3 mt-10 text-[28px] leading-tight">Workspace access</h2>
          <Card className="divide-y divide-line">
            {members.map((m) => (
              <div key={m.id} className="flex flex-wrap items-center gap-3 px-5 py-3">
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{m.name}</p>
                  <p className="truncate text-sm text-ink-muted">{m.email}</p>
                </div>
                {can(ws.role, "staff.manage") && m.user_id !== ws.user.id ? (
                  <ActionForm action={changeRole} className="flex items-center gap-2">
                    <input type="hidden" name="id" value={m.id} />
                    <label htmlFor={`role-${m.id}`} className="sr-only">Role for {m.name}</label>
                    <select id={`role-${m.id}`} name="role" defaultValue={m.role} className="min-h-9 rounded-full border border-line-strong bg-paper px-3 text-sm">
                      {["owner", "manager", "reception", "barber"].map((r) => <option key={r} value={r}>{r}</option>)}
                    </select>
                    <SubmitButton size="sm" variant="ghost">Change</SubmitButton>
                  </ActionForm>
                ) : (
                  <Badge tone="neutral">{m.role}</Badge>
                )}
                {can(ws.role, "staff.manage") && m.role !== "owner" && m.user_id !== ws.user.id && (
                  <details>
                    <summary className="inline-flex min-h-9 cursor-pointer items-center rounded-full px-3 text-sm text-danger hover:bg-danger-soft">Remove access…</summary>
                    <form action={revokeMember} className="mt-2 flex items-center gap-2">
                      <input type="hidden" name="id" value={m.id} />
                      <label htmlFor={`rv-${m.id}`} className="sr-only">Reason</label>
                      <input id={`rv-${m.id}`} name="reason" placeholder="Reason (logged)…" className="min-h-9 rounded-lg border border-line-strong px-2 text-sm" />
                      <button className={buttonClass({ variant: "danger", size: "sm" })}>Remove</button>
                    </form>
                  </details>
                )}
              </div>
            ))}
          </Card>
          {can(ws.role, "staff.manage") && (
            <div className="mt-6 grid gap-6 lg:grid-cols-2">
              <Card className="p-5">
                <h3 className="font-display text-[24px]">Invite someone</h3>
                <p className="mt-1 text-sm text-ink-muted">They sign in or register with this email, then accept from their account page. Barbers get a chair on the booking page.</p>
                <ActionForm action={inviteStaff} resetOnOk className="mt-4 grid gap-3 sm:grid-cols-[1fr_10rem]">
                  <Field label="Email" htmlFor="ie"><Input id="ie" name="email" type="email" required autoComplete="off" /></Field>
                  <Field label="Role" htmlFor="ir">
                    <Select id="ir" name="role" defaultValue="barber">
                      <option value="barber">Barber</option><option value="reception">Reception</option><option value="manager">Manager</option>
                    </Select>
                  </Field>
                  <div className="sm:col-span-2"><SubmitButton>Send invitation</SubmitButton></div>
                </ActionForm>
              </Card>
              <Card className="p-5">
                <h3 className="font-display text-[24px]">Pending invitations</h3>
                {invites.length === 0 ? (
                  <p className="mt-2 text-sm text-ink-muted">None.</p>
                ) : (
                  <ul className="mt-3 divide-y divide-line">
                    {invites.map((i) => (
                      <li key={i.id} className="flex items-center gap-3 py-2.5">
                        <div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{i.email}</p><p className="text-[12px] text-ink-muted">{i.role}</p></div>
                        <ActionForm action={revokeInvitation}><input type="hidden" name="id" value={i.id} /><SubmitButton size="sm" variant="ghost">Withdraw</SubmitButton></ActionForm>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
            </div>
          )}
        </>
      )}
    </>
  );
}
