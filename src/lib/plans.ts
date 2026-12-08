/**
 * Shop plans (V4 §34 business model). Customers never pay to search, book or use the consultation.
 * Prices are in whole won; billing is switched off during the Busan pilot.
 */
export type PlanId = "free" | "studio" | "pro" | "independent";

export const PLANS: {
  id: PlanId;
  name: string;
  price: number;
  priceLabel: string;
  short: string;
  forWho: string;
  features: string[];
  aiCredits: number;
  seats: string;
  highlight?: boolean;
}[] = [
  {
    id: "free",
    name: "Free",
    price: 0,
    priceLabel: "₩0",
    short: "Profile, booking, queue and inbox for one location.",
    forWho: "Getting started",
    seats: "Up to 2 staff",
    aiCredits: 50,
    features: ["Verified profile and map listing", "Online booking with clear prices", "Walk-in queue and TV display", "Inbox with translation", "QR codes and website embed"],
  },
  {
    id: "independent",
    name: "Independent",
    price: 9900,
    priceLabel: "₩9,900/mo",
    short: "Everything a one-chair barber needs.",
    forWho: "One barber, one chair",
    seats: "1 barber",
    aiCredits: 300,
    features: ["Everything in Free", "Portfolio on your profile", "Customer notes and history", "Payments ledger and CSV export", "Waitlist offers"],
  },
  {
    id: "studio",
    name: "Studio",
    price: 29000,
    priceLabel: "₩29,000/mo",
    short: "Team tools, CRM, payments and analytics.",
    forWho: "Shops with a team",
    seats: "Up to 8 staff",
    aiCredits: 1000,
    highlight: true,
    features: ["Everything in Independent", "Roles and staff invitations", "Analytics and revenue by barber", "Consent-based campaigns", "Reviews with public replies", "Inventory and reorder alerts"],
  },
  {
    id: "pro",
    name: "Pro",
    price: 59000,
    priceLabel: "₩59,000/mo",
    short: "Higher AI limits, priority support, calendar sync.",
    forWho: "Busy or multi-chair shops",
    seats: "Unlimited staff",
    aiCredits: 4000,
    features: ["Everything in Studio", "Calendar sync connections", "Self check-in kiosk", "Priority support (same day)", "Early access to online payments"],
  },
];

/** What one AI credit buys, so owners can predict usage. */
export const AI_CREDIT_USES = [
  { what: "Translate a message", credits: 1 },
  { what: "Draft an inbox reply", credits: 2 },
  { what: "Summarize the day", credits: 2 },
  { what: "Draft a campaign", credits: 3 },
  { what: "Set up a profile with the assistant", credits: 0 },
];

/** Disclosed per-booking fee, charged to the shop only, after the pilot. Never added to the customer's price. */
export const BOOKING_FEE = { amount: 300, label: "₩300 per completed online booking (shop pays, after the pilot)" };
