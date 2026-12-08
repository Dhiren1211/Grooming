import type { Metadata } from "next";
import { MARKET } from "@/lib/market";
import { Card, Notice, PageHeader, buttonClass } from "@/components/ui";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { requireUser } from "@/lib/auth";
import { all } from "@/lib/db";
import { formatDateTime } from "@/lib/time";
import { deleteAccount } from "@/app/actions/privacy";
import { setMarketingConsent } from "@/app/actions/customer";

export const metadata: Metadata = { title: "Privacy controls" };

export default async function PrivacyControls() {
  const user = await requireUser("/me/privacy");
  const consents = all<{ purpose: string; granted: number; created_at: string }>(
    `SELECT purpose, granted, created_at FROM consent_records WHERE user_id = ? ORDER BY created_at DESC LIMIT 20`,
    user.id,
  );
  // Every shop you've visited or that holds a profile for you, with its own messaging consent.
  const shops = all<{ id: string; name: string; consent: number | null }>(
    `SELECT o.id, o.name, (SELECT marketing_consent FROM customer_profiles cp WHERE cp.org_id = o.id AND cp.customer_key = ?) AS consent
     FROM organizations o WHERE o.id IN (SELECT org_id FROM appointments WHERE customer_user_id = ? UNION SELECT org_id FROM customer_profiles WHERE customer_key = ?) ORDER BY o.name`,
    user.id, user.id, user.id,
  );
  return (
    <div className="page page-3xl">
      <PageHeader eyebrow="Privacy" title="Your data" description="Download everything we hold about you, or delete your account." />

      <Card className="p-6">
        <h2 className="font-sans text-[17px] font-semibold tracking-normal">Download your data</h2>
        <p className="mt-1 text-sm text-ink-muted">A JSON file with your profile, bookings, consultations, reviews and consent history. Photos are listed by reference.</p>
        <a href="/api/me/export" className={`${buttonClass({ variant: "secondary" })} mt-4`} download>Download JSON</a>
      </Card>

      {shops.length > 0 && (
        <Card className="mt-6 p-6">
          <h2 className="font-sans text-[17px] font-semibold tracking-normal">Messages from shops</h2>
          <p className="mt-1 text-sm text-ink-muted">Shops can only send news to customers who opted in, at most every two weeks. Change it any time.</p>
          <ul className="mt-3 divide-y divide-line text-sm">
            {shops.map((s) => (
              <li key={s.id} className="flex items-center justify-between gap-4 py-2.5">
                <span>{s.name}</span>
                <form action={setMarketingConsent} className="flex items-center gap-3">
                  <input type="hidden" name="org" value={s.id} />
                  <input type="hidden" name="on" value={s.consent ? "0" : "1"} />
                  <span className={s.consent ? "text-ok" : "text-ink-muted"}>{s.consent ? "Opted in" : "Not opted in"}</span>
                  <button className={buttonClass({ variant: "secondary", size: "sm" })}>{s.consent ? "Opt out" : "Opt in"}</button>
                </form>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card className="mt-6 p-6">
        <h2 className="font-sans text-[17px] font-semibold tracking-normal">Consent history</h2>
        {consents.length === 0 ? (
          <p className="mt-1 text-sm text-ink-muted">No consent records.</p>
        ) : (
          <ul className="mt-3 divide-y divide-line text-sm">
            {consents.map((c, i) => (
              <li key={i} className="flex justify-between gap-4 py-2">
                <span>{c.purpose.replace(/_/g, " ")}</span>
                <span className="text-ink-muted">{c.granted ? "Granted" : "Withdrawn"} · {formatDateTime(c.created_at, MARKET.timezone)}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card className="mt-6 border-danger/30 p-6">
        <h2 className="font-sans text-[17px] font-semibold tracking-normal text-danger">Delete account</h2>
        <p className="mt-1 text-sm text-ink-muted">
          Cancels your upcoming bookings, deletes your consultations and photos, and removes your profile. Records the shop needs for
          completed visits (date, service) are kept without your name, as the law requires.
        </p>
        <ActionForm action={deleteAccount} className="mt-4 flex flex-col gap-3">
          <label className="flex cursor-pointer gap-3 text-sm">
            <input type="checkbox" name="confirm" className="mt-0.5 size-4 accent-danger" />
            <span>I understand this can’t be undone.</span>
          </label>
          <div><SubmitButton variant="danger" pendingLabel="Deleting…">Delete my account</SubmitButton></div>
        </ActionForm>
        <div className="mt-4"><Notice>Shop owners: transfer or close your workspace before deleting your account.</Notice></div>
      </Card>
    </div>
  );
}
