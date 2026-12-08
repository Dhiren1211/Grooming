# Tonsor: barbershop booking and shop management for Busan

Tonsor is a grooming marketplace for a pilot in **Busan, South Korea** (prices in KRW, times in Asia/Seoul). It has two sides:

- **Customers** find barbers on a map, get haircut suggestions from a photo, book a time and manage their bookings.
- **Shops** run the day from the Studio: calendar, bookings, walk-in queue, team schedules, inbox, payments, marketing and analytics.

It is built on Next.js 16 (App Router), React 19, Tailwind 4 and SQLite (`node:sqlite`). The repo is self-contained: no external database or services are needed to run it.

## Quick start

Requires **Node.js 22.5 or newer**, for the built-in `node:sqlite` module.

```bash
npm install
npm run dev        # http://localhost:3000
```

On the first request the app creates `data/tonsor-pilot-busan.db` and fills it with fictional demo shops, staff, bookings and reviews. To start again from a clean seed, run `npm run db:reset`. It deletes the database and any uploaded photos.

### Demo accounts

Every account uses the password `demo1234`. In development the accounts are also listed on the sign-in page.

| Email | Role |
| --- | --- |
| `customer@demo.test` | Customer |
| `owner@demo.test` | Owner of Copper & Sage Barbers (Seomyeon) |
| `barber@demo.test` | Barber at Copper & Sage |
| `desk@demo.test` | Reception at Copper & Sage |
| `sol@demo.test` | Independent barber with their own workspace |
| `admin@demo.test` | Platform admin (verification, moderation, support) |

### Optional keys

Copy `.env.example` to `.env.local`. Every key is optional, and each feature falls back to rules when its key is missing.

| Variable | Turns on |
| --- | --- |
| `ANTHROPIC_API_KEY` | AI haircut suggestions, inbox reply drafts and translation, campaign drafts, the "Summarize my day" button and the shop-setup assistant (model `claude-opus-5-5`) |
| `GOOGLE_API_KEY` | "See it on you" haircut previews. A photo is sent only with consent given for that preview. |
| `NEXT_PUBLIC_MAP_TILE_URL` | A map tile provider other than OpenStreetMap |

## Features

### For customers

- **Find a barber**: search and filters on a map of Busan. Clicking a pin opens the shop's profile card.
- **Haircut suggestions**: three short steps, then upload a photo or take one with the camera. The result is three style directions and a cut card for the barber.
- **Booking** in four steps: service, then barber (each card shows that barber's next free time), then a 14-day date strip showing how many times are open each day, then a time.
- **Managing a booking**: the confirmation page offers add to calendar (an .ics file or Google Calendar), directions in Kakao Map, messaging the shop, changing the time, and cancelling.
- **Messages** with shops in the customer's own language, plus a waitlist, reviews of completed visits and privacy controls (data export, account deletion, marketing consent per shop).

### For shops (Studio)

- **Calendar**: day view per barber or week view. Shows stats, hatches hours a barber doesn't work, lets staff click an empty slot to book it, and records outside or phone bookings as blocks.
- **Bookings**: tabs with counts, search and a barber filter. Each booking has its own page with status actions, rescheduling, team notes, payment and full history.
- **Desk bookings** for phone or walk-up customers, confirmed straight away.
- **Team schedule**: weekly hours per barber and time off. Online booking follows these.
- **Walk-in queue** with an impact check against booked appointments, a TV display and a self check-in kiosk.
- **Inbox** with translation beside the original and AI drafts that staff approve before sending.
- **Customers, reviews, payments** (ledger, refunds, CSV export), **analytics**, **marketing** (consent-based, at most one campaign every 14 days), **portfolio**, **inventory**, **waitlist**, **QR codes and website embed**, **settings and plans**, **support** and an **activity log**.
- **Roles**: owner, manager, reception and barber. Only the barber doing the cut accepts or declines a request, unless they delegate that to a manager.

### Onboarding

New shops sign up at `/for-shops/start` and choose between an AI assistant that drafts the profile from a short description and setting everything up manually. Plans are listed at `/pricing`.

## Project layout

```
src/
  app/            routes: customer pages, /studio, /admin, /kiosk, /embed, /api
  app/actions/    server actions (each re-checks sign-in, permission and tenant)
  components/     UI kit (ui.tsx), map, photo capture, forms
  lib/
    booking.ts    availability, double-booking guard, reschedule, desk bookings, reminders
    queue.ts      walk-in queue and impact checks
    permissions.ts role and permission matrix
    ai.ts         every AI call, with a rules fallback when no key is set
    market.ts     city, currency, timezone, areas, payment methods
    schema.ts     SQLite schema; seed.ts holds the demo data
tests/            Vitest unit tests and Playwright end-to-end tests
```

## Scripts

```bash
npm run dev         # development server
npm run build       # production build
npm start           # serve the production build
npm test            # unit and integration tests (Vitest)
npm run typecheck   # TypeScript
npm run lint        # ESLint
npx playwright test # end-to-end tests (start the app first; see playwright.config.ts)
```

## How it works

- **Money** is stored as integer minor units plus a currency code. KRW has no decimal places.
- **Times** are stored in UTC and shown in the location's IANA timezone, with DST-safe conversion.
- **Booking integrity**: each availability check and its insert run together in one `BEGIN IMMEDIATE` transaction, so a slot can't be double-booked. Retried submits are deduplicated with idempotency keys, and the price is snapshotted when the booking is made.
- **Three kinds of price are kept separate**: the local estimate (a median, shown only when there are 3 or more comparable shops), the shop's published price and the barber's confirmed quote.
- **Photos** are kept in private storage outside `/public`, checked against their file signature, and served only through authorised routes.
- **Security**: every server action re-checks authentication, permission and tenant. Sensitive actions are written to an audit log.

### Before a real launch

Move to PostgreSQL and enforce booking overlaps with row locks or an exclusion constraint. Beyond that, a real launch needs:

- object storage with signed URLs
- managed auth with MFA for staff
- rate limiting
- email or SMS notifications (reminders are in-app only today)
- an online payment provider (customers currently pay at the shop)
- tested backups
- a legal review of the privacy policy and terms for Korea
