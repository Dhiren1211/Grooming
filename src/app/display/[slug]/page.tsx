import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { get } from "@/lib/db";
import { activeTickets, waitEstimate } from "@/lib/queue";
import { formatTime } from "@/lib/time";

export const metadata: Metadata = { title: "Queue", robots: { index: false } };

/** Public queue board: ticket codes only — never names or consultation details (V4 §18). */
export default async function DisplayPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const loc = get<{ id: string; name: string; timezone: string; walkins: number }>(
    `SELECT l.id, o.name, l.timezone, l.walkins FROM organizations o JOIN locations l ON l.org_id = o.id AND l.active = 1 WHERE o.slug = ?`,
    slug,
  );
  if (!loc) notFound();
  const tickets = activeTickets(loc.id);
  const serving = tickets.filter((t) => t.status === "in_service" || t.status === "called");
  const waiting = tickets.filter((t) => t.status === "waiting");

  return (
    <div className="page">
      <meta httpEquiv="refresh" content="30" />
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="font-display text-4xl font-medium tracking-tight">{loc.name}</h1>
        <p className="text-ink-muted">Updated {formatTime(new Date().toISOString(), loc.timezone)} · refreshes every 30 seconds</p>
      </div>
      <div className="mt-10 grid gap-6 lg:grid-cols-2">
        <section aria-labelledby="now" className="rounded-[2rem] bg-action p-8 text-ivory">
          <h2 id="now" className="text-[15px] font-medium text-action-soft">Now serving</h2>
          {serving.length === 0 ? (
            <p className="mt-6 text-2xl text-ivory/80">Chairs are free — come in.</p>
          ) : (
            <ul className="mt-6 flex flex-wrap gap-4">
              {serving.map((t) => (
                <li key={t.id} className="rounded-2xl bg-ivory/10 px-6 py-4">
                  <span className="tabular font-display text-6xl">{t.code}</span>
                  <span className="mt-1 block text-sm text-ivory/80">{t.status === "called" ? "Please come to the chair" : t.staff_name ? `With ${t.staff_name}` : "In the chair"}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section aria-labelledby="next" className="rounded-[2rem] border border-line bg-paper p-8">
          <h2 id="next" className="text-[15px] font-medium text-action">Waiting</h2>
          {waiting.length === 0 ? (
            <p className="mt-6 text-2xl text-ink-muted">No one waiting.</p>
          ) : (
            <ol className="mt-6 flex flex-col divide-y divide-line">
              {waiting.map((t) => {
                const w = waitEstimate(t, tickets);
                return (
                  <li key={t.id} className="flex items-center justify-between py-3">
                    <span className="tabular font-display text-4xl">{t.code}</span>
                    <span className="tabular text-lg text-ink-muted">about {w.lowMin}–{w.highMin} min</span>
                  </li>
                );
              })}
            </ol>
          )}
          <p className="mt-6 text-sm text-ink-muted">Wait times are estimates and can change.</p>
        </section>
      </div>
    </div>
  );
}
