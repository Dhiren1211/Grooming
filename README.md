# Tonsor — grooming marketplace & shop studio (MVP)

Working implementation of the **Global Grooming Ecosystem Master Blueprint V4.0** (with V3 decisions on brand, purpose-based
consultation and price intelligence), scoped to the blueprint's **Phase 1 MVP + Phase 2 operations** for a pilot market
(the demo data is a sample set of shops). The product name, "Tonsor", lives in `src/lib/brand.ts`.

## Run it

```bash
npm install
npm run dev            # http://localhost:3000
```

The SQLite database is created and seeded with fictional demo data on first request (`data/grooming.db`).
`npm run db:reset` wipes it (and private uploads) so it re-seeds.

Demo accounts (password `demo1234`, shown on the sign-in page in development):

| Email                  | Role                                                                 |
| ---------------------- | -------------------------------------------------------------------- |
| `customer@demo.test` | Customer                                                             |
| `owner@demo.test`    | Owner, Copper & Sage Barbers                                         |
| `hakim@demo.test`    | Barber at Copper & Sage (has an account → decides his own requests) |
| `desk@demo.test`     | Reception at Copper & Sage                                           |
| `sol@demo.test`      | Independent barber (owns their own workspace)                        |

### Optional: AI consultations

Copy `.env.example` to `.env.local` and set `ANTHROPIC_API_KEY`. Without it, consultations use the built-in rule-based
style guide (free, offline). With it, suggestions come from Claude (`claude-opus-5-5`, low effort, structured output,
server-side refusal fallback). Only the customer's **text answers** are sent — never photos.

## Tests

```bash
npm test                         # unit/integration: booking integrity, autonomy, pricing, queue, time zones
npm run build && npx next start -p 3100
npx playwright test              # end-to-end journeys + mobile overflow (needs the server on :3100)
```

## What's built (blueprint → implementation)

| Blueprint                                                                                                                                                   | Where                                                              |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| Discovery: search, filters in URL, distance (straight-line, labelled), language, walk-ins, open now; no fabricated results; no paid placement               | `src/app/search`, `src/lib/queries.ts`                         |
| Profiles: services, team, hours (shop timezone), policies, accessibility, verified badge, honest empty portfolio                                            | `src/app/shops/[slug]`                                           |
| **Three prices never mixed** — local estimate (median, ≥3 shops, freshness, confidence, or "not enough data"), published price, confirmed quote     | `src/lib/pricing.ts`, `src/lib/money.ts`, `/how-prices-work` |
| Purpose-based consultation, structured barber instruction, caveats, no sensitive inference, prompt-injection-safe input                                     | `src/lib/consultation.ts`, `src/app/consult`                   |
| Photo privacy: private storage outside `/public`, magic-byte validation, authorised route, explicit share, withdraw, delete, staff views audited          | `src/lib/media.ts`, `src/app/api/media/[id]`                   |
| Booking: availability with hours/buffers/blocks, **transactional double-booking guard**, idempotency keys, price snapshot, pending expiry             | `src/lib/booking.ts`                                             |
| **Barber autonomy**: only the performing barber accepts/declines unless they delegate (or have no account)                                            | `transitionAppointment`                                          |
| **Walk-in protection**: impact check against booked appointments, never moves them, explicit acknowledged + logged override, ephemeral walk-in photos | `src/lib/queue.ts`, `src/app/studio/queue`                     |
| Queue: states, wait as a range, public display with ticket codes only                                                                                       | `src/app/display/[slug]`                                         |
| Integrations: honest tier A–E status; Tier D manual reconciliation via calendar blocks                                                                     | `src/app/studio/integrations`, `/studio/calendar`              |
| RBAC (owner / manager / reception / barber), tenant checks in every action, audit log                                                                       | `src/lib/permissions.ts`, `src/app/actions/studio.ts`          |
| Privacy rights: consent records, JSON export, account deletion with pseudonymisation                                                                        | `src/app/me/privacy`, `src/app/api/me/export`                  |
| Brand: V3 palette (contrast-checked), restrained glass, Fraunces + Figtree, reduced motion, keyboard focus, 44px targets                                    | `src/app/globals.css`, `src/components/ui.tsx`                 |

## Deliberately deferred (per the roadmap)

- **AI image previews** (Phase 3) — UI states clearly that visual previews aren't enabled.
- **Unified inbox & translation** (Phase 3).
- **Online payments** — pay at shop only; payment state is stored separately from booking state ready for a PSP adapter.
- **Calendar/provider sync** Tiers A–C — need provider approval/OAuth; nothing is claimed as available.
- Staff email invitations, multi-location management UI, reviews moderation queue, notifications by email/SMS (in-app only).

## Architecture notes

- Next.js 16 App Router, server components + server actions; every action re-checks auth and tenant scope.
- Modular monolith (`src/lib/*` domains). Database: Node's built-in `node:sqlite` (no native build step). SQL is portable;
  for production move to PostgreSQL (the blueprint's choice) and replace `BEGIN IMMEDIATE` with row locks / an exclusion
  constraint on `(staff_id, tstzrange)`.
- Money is integer minor units + currency; timestamps are UTC with per-location IANA timezones (DST-safe conversion).
- Production checklist before a pilot: real object storage with signed URLs, managed auth with MFA for staff, rate limiting at
  the edge, backups/restore test, legal review of privacy/terms per country (see blueprint §28).
