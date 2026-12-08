import "server-only";
import bcrypt from "bcryptjs";
import { db, get, id, nowIso, run } from "./db";
import { addDays, todayInZone, zonedToUtc } from "./time";
import { MARKET } from "./market";

/**
 * Demo data for one focused pilot city, Busan (blueprint §39: launch geographically concentrated).
 * All businesses and people are fictional; addresses are plausible streets, not real shops.
 */
export const DEMO_PASSWORD = "demo1234";
export const DEMO_ACCOUNTS = [
  { email: "customer@demo.test", name: "Rafi Ahmed", label: "Customer" },
  { email: "owner@demo.test", name: "Seo-yeon Choi", label: "Shop owner (Copper & Sage)" },
  { email: "barber@demo.test", name: "Do-hyun Kim", label: "Barber (Copper & Sage)" },
  { email: "desk@demo.test", name: "Ha-eun Jung", label: "Reception (Copper & Sage)" },
  { email: "sol@demo.test", name: "Sol Park", label: "Independent barber" },
  { email: "admin@demo.test", name: "Platform Admin", label: "Platform admin (trust & support)" },
];

const TZ = MARKET.timezone;
const CUR = MARKET.currency; // KRW has no minor unit: amounts are whole won

type ShopSeed = {
  slug: string;
  name: string;
  kind: "shop" | "independent";
  tagline: string;
  description: string;
  area: string;
  address: string;
  lat: number;
  lng: number;
  languages: string;
  accessibility: string;
  verified: boolean;
  plan: "free" | "studio" | "pro" | "independent";
  hours: [number, number];
  closedWeekday?: number;
  staff: { name: string; title: string; languages: string; specialties: string; bio: string; email?: string }[];
  services: { name: string; canonical: string; category: string; duration: number; model: "fixed" | "from" | "range" | "quote" | "free"; min?: number; max?: number; description: string }[];
};

const SHOPS: ShopSeed[] = [
  {
    slug: "copper-and-sage",
    name: "Copper & Sage Barbers",
    kind: "shop",
    tagline: "Unhurried cuts, clear prices, walk-ins welcome",
    description:
      "A four-chair barbershop two streets from Seomyeon station. We talk through what you want before the clippers come out, and we’ll tell you honestly if a style won’t suit your hair today. English and Korean spoken.",
    area: "Seomyeon",
    address: "2F, Seojeon-ro 10beon-gil, Busanjin-gu, Busan",
    lat: 35.1569,
    lng: 129.0611,
    languages: "ko,en,bn",
    accessibility: "Lift to 2F, step-free inside",
    verified: true,
    plan: "studio",
    hours: [600, 1260],
    staff: [
      { name: "Do-hyun Kim", title: "Senior barber", languages: "ko,en", specialties: "Fades, tapers, beard shaping", bio: "Twelve years behind the chair. Precise fades and patient consultations.", email: "barber@demo.test" },
      { name: "Ji-ho Lee", title: "Barber", languages: "ko,en", specialties: "Scissor cuts, two-block, textured crops", bio: "Prefers scissors to clippers and loves a textured crop." },
      { name: "Min-jun Park", title: "Barber", languages: "ko,en,ja", specialties: "Classic cuts, hot towel shaves", bio: "Classic barbering and the best hot towel shave in Seomyeon." },
    ],
    services: [
      { name: "Classic haircut", canonical: "classic_cut", category: "Haircut", duration: 30, model: "fixed", min: 25000, description: "Consultation, cut, wash and style. Excludes colour." },
      { name: "Two-block cut", canonical: "two_block", category: "Haircut", duration: 40, model: "fixed", min: 28000, description: "Short sides, longer top, styled down or swept." },
      { name: "Skin fade", canonical: "skin_fade", category: "Fade", duration: 45, model: "fixed", min: 32000, description: "Skin to any length, blended. Includes neckline and style." },
      { name: "Low taper", canonical: "low_taper", category: "Fade", duration: 40, model: "fixed", min: 30000, description: "Subtle taper around the ears and neckline." },
      { name: "Textured crop", canonical: "textured_crop", category: "Haircut", duration: 40, model: "fixed", min: 30000, description: "Point-cut texture on top with a short fringe." },
      { name: "Beard trim & shape", canonical: "beard_trim", category: "Beard", duration: 20, model: "fixed", min: 15000, description: "Line-up, shape and length. Hot towel finish." },
      { name: "Haircut + beard", canonical: "cut_and_beard", category: "Combo", duration: 60, model: "fixed", min: 38000, description: "Any haircut plus beard trim and shape." },
      { name: "Hot towel shave", canonical: "hot_towel_shave", category: "Shave", duration: 30, model: "fixed", min: 25000, description: "Traditional straight-razor shave." },
      { name: "Down perm", canonical: "down_perm", category: "Perm", duration: 50, model: "from", min: 35000, description: "Flattens the sides so they sit close. Price varies with length." },
      { name: "Colour & toning", canonical: "colour", category: "Colour", duration: 75, model: "quote", description: "Quoted after consultation — depends on length and result." },
    ],
  },
  {
    slug: "haeundae-fade-club",
    name: "Haeundae Fade Club",
    kind: "shop",
    tagline: "Fades done properly, a block from the beach",
    description: "Fade specialists near Haeundae beach. Sharp lines, smooth blends, quick walk-ins on weekdays.",
    area: "Haeundae",
    address: "Gunam-ro 24beon-gil, Haeundae-gu, Busan",
    lat: 35.1627,
    lng: 129.1622,
    languages: "ko,en,ru",
    accessibility: "One step at entrance",
    verified: true,
    plan: "free",
    hours: [630, 1290],
    staff: [
      { name: "Tae-yang Kang", title: "Owner barber", languages: "ko,en", specialties: "Skin fades, designs", bio: "Running the club since 2016." },
      { name: "Yu-na Han", title: "Barber", languages: "ko,en,ru", specialties: "Tapers, kids cuts", bio: "Calm hands for first haircuts." },
    ],
    services: [
      { name: "Haircut", canonical: "classic_cut", category: "Haircut", duration: 25, model: "fixed", min: 20000, description: "Cut and quick style." },
      { name: "Skin fade", canonical: "skin_fade", category: "Fade", duration: 40, model: "fixed", min: 28000, description: "Skin fade with blend." },
      { name: "Low taper", canonical: "low_taper", category: "Fade", duration: 35, model: "fixed", min: 26000, description: "Taper at the ears and nape." },
      { name: "Kids haircut (under 12)", canonical: "kids_cut", category: "Haircut", duration: 20, model: "fixed", min: 15000, description: "Patient cuts for kids." },
      { name: "Beard trim", canonical: "beard_trim", category: "Beard", duration: 15, model: "fixed", min: 12000, description: "Shape and line-up." },
    ],
  },
  {
    slug: "the-parting-line",
    name: "The Parting Line",
    kind: "shop",
    tagline: "Scissor work with a view of the bridge",
    description: "A calm studio in Gwangalli focused on scissor cuts, perms and longer styles.",
    area: "Gwangalli",
    address: "3F, Gwanganhaebyeon-ro, Suyeong-gu, Busan",
    lat: 35.1539,
    lng: 129.1191,
    languages: "ko,en,ja,zh",
    accessibility: "Lift access, step-free",
    verified: true,
    plan: "pro",
    hours: [660, 1200],
    closedWeekday: 1,
    staff: [
      { name: "Jae-won Yoon", title: "Stylist", languages: "ko,en,ja", specialties: "Two-block cuts, layered styles, perms", bio: "Specialises in longer, layered cuts and soft perms." },
      { name: "Ga-eun Lim", title: "Senior stylist", languages: "ko,en,zh", specialties: "Scissor cuts, colour", bio: "Colour and scissor specialist." },
    ],
    services: [
      { name: "Signature scissor cut", canonical: "scissor_cut", category: "Haircut", duration: 50, model: "fixed", min: 45000, description: "Full scissor cut with consultation and wash." },
      { name: "Two-block cut", canonical: "two_block", category: "Haircut", duration: 45, model: "fixed", min: 35000, description: "Soft two-block, styled to your parting." },
      { name: "Textured crop", canonical: "textured_crop", category: "Haircut", duration: 45, model: "fixed", min: 38000, description: "Textured top, soft sides." },
      { name: "Regent perm", canonical: "perm", category: "Perm", duration: 90, model: "range", min: 70000, max: 110000, description: "Final price confirmed after consultation." },
      { name: "Colour", canonical: "colour", category: "Colour", duration: 90, model: "range", min: 80000, max: 180000, description: "Final price confirmed after consultation." },
    ],
  },
  {
    slug: "sol-park-barbering",
    name: "Sol Park Barbering",
    kind: "independent",
    tagline: "Independent barber · by appointment in Centum City",
    description: "One chair, one barber. Appointments only so you never wait.",
    area: "Centum City",
    address: "Studio 4, Centum jungang-ro, Haeundae-gu, Busan",
    lat: 35.1702,
    lng: 129.1305,
    languages: "ko,en",
    accessibility: "Step-free",
    verified: true,
    plan: "independent",
    hours: [720, 1200],
    closedWeekday: 1,
    staff: [{ name: "Sol Park", title: "Independent barber", languages: "ko,en", specialties: "Two-block, textured crops, scissor work", bio: "Ten years in Seoul and Busan.", email: "sol@demo.test" }],
    services: [
      { name: "Haircut", canonical: "classic_cut", category: "Haircut", duration: 45, model: "fixed", min: 35000, description: "Consultation, cut and style." },
      { name: "Textured crop", canonical: "textured_crop", category: "Haircut", duration: 45, model: "fixed", min: 35000, description: "Textured top, tailored sides." },
      { name: "Free 10-minute consultation", canonical: "consultation", category: "Consultation", duration: 10, model: "free", description: "Talk it through before you commit." },
    ],
  },
  {
    slug: "nampo-shave-room",
    name: "Nampo Shave Room",
    kind: "shop",
    tagline: "Hot towels and straight razors near the fish market",
    description: "Traditional shaves and gentlemen’s cuts in Nampo-dong since 1998.",
    area: "Nampo",
    address: "Gwangbok-ro, Jung-gu, Busan",
    lat: 35.0991,
    lng: 129.0322,
    languages: "ko,en,ja",
    accessibility: "Two steps at entrance",
    verified: true,
    plan: "free",
    hours: [600, 1140],
    staff: [{ name: "Sung-min Oh", title: "Master barber", languages: "ko,ja", specialties: "Straight-razor shaves, classic cuts", bio: "Twenty-five years of shaves." }],
    services: [
      { name: "Gentleman’s cut", canonical: "classic_cut", category: "Haircut", duration: 35, model: "fixed", min: 22000, description: "Classic cut with hot towel." },
      { name: "Hot towel shave", canonical: "hot_towel_shave", category: "Shave", duration: 35, model: "fixed", min: 25000, description: "Straight razor, two hot towels." },
      { name: "Beard trim", canonical: "beard_trim", category: "Beard", duration: 20, model: "fixed", min: 13000, description: "Shape and tidy." },
    ],
  },
  {
    slug: "dongnae-classic",
    name: "Dongnae Classic Barber",
    kind: "shop",
    tagline: "Neighbourhood cuts by the hot springs",
    description: "Friendly, quick cuts for the whole family in Oncheon-dong.",
    area: "Dongnae",
    address: "Oncheonjang-ro, Dongnae-gu, Busan",
    lat: 35.2063,
    lng: 129.0795,
    languages: "ko",
    accessibility: "Step-free",
    verified: false,
    plan: "free",
    hours: [570, 1230],
    staff: [
      { name: "Hyun-woo Seo", title: "Barber", languages: "ko", specialties: "Classic cuts, kids cuts", bio: "Family cuts for twenty years." },
      { name: "Eun-ji Baek", title: "Barber", languages: "ko,en", specialties: "Down perms, two-block", bio: "Perms and soft styles." },
    ],
    services: [
      { name: "Haircut", canonical: "classic_cut", category: "Haircut", duration: 25, model: "fixed", min: 16000, description: "Cut and style." },
      { name: "Two-block cut", canonical: "two_block", category: "Haircut", duration: 35, model: "fixed", min: 20000, description: "Short sides, longer top." },
      { name: "Down perm", canonical: "down_perm", category: "Perm", duration: 45, model: "fixed", min: 25000, description: "Sides sit flat for weeks." },
      { name: "Kids haircut (under 12)", canonical: "kids_cut", category: "Haircut", duration: 20, model: "fixed", min: 12000, description: "Patient cuts for kids." },
    ],
  },
  {
    slug: "campus-cuts",
    name: "Campus Cuts",
    kind: "shop",
    tagline: "Student prices near Busan National University",
    description: "Fast, affordable cuts by the university. Student ID gets you the price on the menu, nothing hidden.",
    area: "Busan Univ.",
    address: "Busandaehak-ro 63beon-gil, Geumjeong-gu, Busan",
    lat: 35.2302,
    lng: 129.0868,
    languages: "ko,en,vi,zh",
    accessibility: "Step-free",
    verified: true,
    plan: "free",
    hours: [660, 1320],
    staff: [
      { name: "Joon-seo Ahn", title: "Barber", languages: "ko,en", specialties: "Two-block, crops", bio: "Clean two-blocks in twenty minutes." },
      { name: "Linh Tran", title: "Barber", languages: "vi,ko,en", specialties: "Fades, tapers", bio: "Fades and tapers for the campus crowd." },
    ],
    services: [
      { name: "Haircut", canonical: "classic_cut", category: "Haircut", duration: 20, model: "fixed", min: 13000, description: "Quick cut and style." },
      { name: "Two-block cut", canonical: "two_block", category: "Haircut", duration: 30, model: "fixed", min: 15000, description: "Short sides, longer top." },
      { name: "Skin fade", canonical: "skin_fade", category: "Fade", duration: 35, model: "fixed", min: 18000, description: "Skin fade, any height." },
      { name: "Low taper", canonical: "low_taper", category: "Fade", duration: 30, model: "fixed", min: 16000, description: "Low taper with line-up." },
    ],
  },
];

export function seedIfEmpty() {
  const has = get<{ n: number }>(`SELECT COUNT(*) AS n FROM users`);
  if (has && has.n > 0) return;
  const d = db();
  d.exec("BEGIN IMMEDIATE");
  try {
    seed();
    d.exec("COMMIT");
  } catch (e) {
    d.exec("ROLLBACK");
    throw e;
  }
}

function seed() {
  const now = nowIso();
  const hash = bcrypt.hashSync(DEMO_PASSWORD, 10);
  const users = new Map<string, string>();
  for (const a of DEMO_ACCOUNTS) {
    const uid = id("usr");
    users.set(a.email, uid);
    run(
      `INSERT INTO users (id, email, password_hash, name, preferred_language, is_platform_admin, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      uid,
      a.email,
      hash,
      a.name,
      a.email.startsWith("customer") ? "bn" : a.email === "admin@demo.test" ? "en" : "ko",
      a.email === "admin@demo.test" ? 1 : 0,
      now,
    );
  }
  // A few more customers so the CRM and reviews have real history.
  const regulars = [
    { email: "minseo@demo.test", name: "Min-seo Yoo" },
    { email: "daniel@demo.test", name: "Daniel Novak" },
    { email: "kenji@demo.test", name: "Kenji Sato" },
  ];
  for (const r of regulars) {
    const uid = id("usr");
    users.set(r.email, uid);
    run(`INSERT INTO users (id, email, password_hash, name, preferred_language, created_at) VALUES (?, ?, ?, ?, 'en', ?)`, uid, r.email, hash, r.name, now);
  }

  const verifiedAt = new Date(Date.now() - 12 * 864e5).toISOString();
  type Made = { orgId: string; locId: string; staff: string[]; services: Record<string, string>; seed: ShopSeed };
  const made: Made[] = [];

  for (const s of SHOPS) {
    const orgId = id("org");
    run(
      `INSERT INTO organizations (id, slug, name, kind, tagline, description, verified, plan, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      orgId,
      s.slug,
      s.name,
      s.kind,
      s.tagline,
      s.description,
      s.verified ? 1 : 0,
      s.plan,
      now,
    );
    const locId = id("loc");
    run(
      `INSERT INTO locations (id, org_id, name, address, area, city, country, lat, lng, timezone, currency, languages, accessibility,
         cancel_notice_hours, policy_text, walkins, buffer_min)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 5)`,
      locId,
      orgId,
      s.name,
      s.address,
      s.area,
      MARKET.city,
      MARKET.country,
      s.lat,
      s.lng,
      TZ,
      CUR,
      s.languages,
      s.accessibility,
      s.kind === "independent" ? 12 : 4,
      s.kind === "independent"
        ? "Appointments only. Cancel at least 12 hours ahead. Pay at the studio (card, Kakao Pay or cash)."
        : "Cancel at least 4 hours ahead. Pay at the shop (card, Kakao Pay, Naver Pay or cash). Late arrivals over 15 minutes may need to rebook.",
      s.kind === "independent" ? 0 : 1,
    );
    for (let wd = 0; wd < 7; wd++) {
      if (wd === s.closedWeekday) continue;
      run(`INSERT INTO location_hours (location_id, weekday, open_min, close_min) VALUES (?, ?, ?, ?)`, locId, wd, s.hours[0], s.hours[1]);
    }

    const svcIds: Record<string, string> = {};
    for (const sv of s.services) {
      const sid = id("svc");
      svcIds[sv.canonical] = sid;
      run(
        `INSERT INTO services (id, org_id, name, category, canonical, description, duration_min, price_model, price_min, price_max, currency, verified_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        sid,
        orgId,
        sv.name,
        sv.category,
        sv.canonical,
        sv.description,
        sv.duration,
        sv.model,
        sv.min ?? null,
        sv.max ?? null,
        CUR,
        verifiedAt,
        now,
      );
    }

    const staffIds: string[] = [];
    for (const st of s.staff) {
      const stId = id("stf");
      staffIds.push(stId);
      const uid = st.email ? users.get(st.email)! : null;
      run(
        `INSERT INTO staff (id, org_id, location_id, user_id, display_name, title, bio, languages, specialties) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        stId,
        orgId,
        locId,
        uid,
        st.name,
        st.title,
        st.bio,
        st.languages,
        st.specialties,
      );
      for (const sid of Object.values(svcIds)) run(`INSERT INTO staff_services (staff_id, service_id) VALUES (?, ?)`, stId, sid);
      if (uid) {
        run(`INSERT INTO memberships (id, user_id, org_id, role, created_at) VALUES (?, ?, ?, ?, ?)`, id("mem"), uid, orgId, s.kind === "independent" ? "owner" : "barber", now);
      }
    }
    run(
      `INSERT INTO integrations (id, org_id, provider, tier, status, last_reconciled_at, note) VALUES (?, ?, 'Manual reconciliation', 'D', 'active', ?, ?)`,
      id("int"),
      orgId,
      now,
      "Staff record bookings from other platforms as blocks.",
    );
    made.push({ orgId, locId, staff: staffIds, services: svcIds, seed: s });
  }

  const cs = made[0];
  const owner = users.get("owner@demo.test")!;
  run(`INSERT INTO memberships (id, user_id, org_id, role, created_at) VALUES (?, ?, ?, 'owner', ?)`, id("mem"), owner, cs.orgId, now);
  run(`INSERT INTO memberships (id, user_id, org_id, role, created_at) VALUES (?, ?, ?, 'reception', ?)`, id("mem"), users.get("desk@demo.test")!, cs.orgId, now);
  run(`INSERT INTO integrations (id, org_id, provider, tier, status, note) VALUES (?, ?, 'Google Calendar', 'B', 'available', ?)`, id("int"), cs.orgId, "Authorized calendar sync: read busy times for each barber. Connect when the shop is ready.");
  run(`INSERT INTO integrations (id, org_id, provider, tier, status, note) VALUES (?, ?, 'Naver Booking export', 'C', 'available', ?)`, id("int"), cs.orgId, "Import a permitted CSV export; rows are checked before they become blocks.");

  const svcOf = (canonical: string) => cs.seed.services.find((x) => x.canonical === canonical)!;
  const snapshot = (canonical: string) => {
    const sv = svcOf(canonical);
    return JSON.stringify({ service_name: sv.name, price_model: sv.model, price_min: sv.min ?? 0, price_max: sv.max ?? null, currency: CUR, duration_min: sv.duration, service_version: 1 });
  };
  const insertAppt = (o: { staff: number; day: string; min: number; svc: string; status: string; customer?: string | null; guest?: string | null; source?: string }) => {
    const sv = svcOf(o.svc);
    const start = zonedToUtc(o.day, o.min, TZ);
    const aid = id("apt");
    run(
      `INSERT INTO appointments (id, org_id, location_id, customer_user_id, guest_label, staff_id, service_id, start_at, end_at, status, source, price_snapshot, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      aid,
      cs.orgId,
      cs.locId,
      o.customer ?? null,
      o.guest ?? null,
      cs.staff[o.staff],
      cs.services[o.svc],
      start.toISOString(),
      new Date(start.getTime() + sv.duration * 60000).toISOString(),
      o.status,
      o.source ?? (o.guest ? "manual" : "platform"),
      snapshot(o.svc),
      start.toISOString(),
      now,
    );
    return { aid, price: sv.min ?? 0, start };
  };

  // Past visits: completed with payments, a few cancellations and a no-show, so analytics and the CRM have history.
  const today = todayInZone(TZ);
  const customer = users.get("customer@demo.test")!;
  const history: { ago: number; staff: number; min: number; svc: string; who: string; status?: string; method?: string; review?: [number, string] }[] = [
    { ago: 41, staff: 0, min: 660, svc: "skin_fade", who: "customer@demo.test", method: "card", review: [5, "Do-hyun listened, showed me the guard numbers before starting and the fade is exactly what I asked for."] },
    { ago: 34, staff: 1, min: 780, svc: "two_block", who: "minseo@demo.test", method: "kakaopay", review: [5, "Calm, careful two-block. Prices on the menu matched what I paid."] },
    { ago: 27, staff: 2, min: 900, svc: "hot_towel_shave", who: "daniel@demo.test", method: "cash", review: [4, "Great shave. Had to wait ten minutes past my time but they told me why."] },
    { ago: 20, staff: 0, min: 1020, svc: "cut_and_beard", who: "kenji@demo.test", method: "card", review: [5, "Explained everything in English. Booking again."] },
    { ago: 14, staff: 0, min: 660, svc: "skin_fade", who: "customer@demo.test", method: "naverpay" },
    { ago: 13, staff: 1, min: 840, svc: "textured_crop", who: "minseo@demo.test", status: "cancelled" },
    { ago: 9, staff: 2, min: 720, svc: "classic_cut", who: "daniel@demo.test", method: "card" },
    { ago: 6, staff: 1, min: 960, svc: "down_perm", who: "kenji@demo.test", status: "no_show" },
    { ago: 4, staff: 0, min: 780, svc: "beard_trim", who: "daniel@demo.test", method: "cash" },
    { ago: 2, staff: 1, min: 690, svc: "two_block", who: "minseo@demo.test", method: "kakaopay" },
    { ago: 1, staff: 2, min: 1080, svc: "classic_cut", who: "kenji@demo.test", method: "card" },
  ];
  for (const h of history) {
    const day = addDays(today, -h.ago);
    const uid = users.get(h.who)!;
    const a = insertAppt({ staff: h.staff, day, min: h.min, svc: h.svc, status: h.status ?? "completed", customer: uid });
    if (h.method) {
      run(
        `INSERT INTO payments (id, org_id, appointment_id, label, amount_minor, currency, method, state, recorded_by, idempotency_key, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        id("pay"),
        cs.orgId,
        a.aid,
        svcOf(h.svc).name,
        a.price,
        CUR,
        h.method,
        h.ago > 7 ? "reconciled" : "paid",
        owner,
        `seed:${a.aid}`,
        a.start.toISOString(),
        a.start.toISOString(),
      );
    }
    if (h.review) {
      run(
        `INSERT INTO reviews (id, appointment_id, org_id, user_id, rating, body, reply, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        id("rev"),
        a.aid,
        cs.orgId,
        uid,
        h.review[0],
        h.review[1],
        h.review[0] === 4 ? "Thank you, and sorry for the wait. We now text when a chair runs late." : null,
        new Date(a.start.getTime() + 3 * 3600e3).toISOString(),
      );
    }
  }

  // Today and the next days, so the studio has something to show.
  const upcoming: { day: string; staff: number; min: number; svc: string; status: string; guest?: string; who?: string }[] = [
    { day: today, staff: 0, min: 840, svc: "skin_fade", status: "confirmed", guest: "Phone booking" },
    { day: today, staff: 0, min: 960, svc: "cut_and_beard", status: "pending", who: "customer@demo.test" },
    { day: today, staff: 1, min: 900, svc: "textured_crop", status: "confirmed", who: "minseo@demo.test" },
    { day: today, staff: 2, min: 1020, svc: "hot_towel_shave", status: "confirmed", guest: "Naver booking (manual)" },
    { day: addDays(today, 1), staff: 1, min: 720, svc: "two_block", status: "confirmed", who: "kenji@demo.test" },
    { day: addDays(today, 2), staff: 0, min: 780, svc: "low_taper", status: "pending", who: "daniel@demo.test" },
  ];
  for (const u of upcoming) {
    const start = zonedToUtc(u.day, u.min, TZ);
    if (start.getTime() < Date.now() + 15 * 60000) continue; // never seed into the past
    insertAppt({ staff: u.staff, day: u.day, min: u.min, svc: u.svc, status: u.status, customer: u.who ? users.get(u.who)! : null, guest: u.guest ?? null });
  }

  // CRM: the shop's own consented notes.
  const profiles: [string, string, string, string, number][] = [
    [customer, "Rafi Ahmed", "Mid skin fade, #2 on top sides blend; prefers English or Bangla", "Likes the neckline tapered, not squared.", 1],
    [users.get("minseo@demo.test")!, "Min-seo Yoo", "Two-block, sides at 6 mm", "Sensitive scalp: no hot towel.", 1],
    [users.get("daniel@demo.test")!, "Daniel Novak", "Classic cut, side part left", "", 0],
    [users.get("kenji@demo.test")!, "Kenji Sato", "Cut + beard; Japanese or English", "Missed the perm on the 6th — no-show, no fee charged.", 1],
  ];
  for (const [uid, name, prefs, notes, consent] of profiles) {
    run(
      `INSERT INTO customer_profiles (org_id, customer_key, display_name, preferences, notes, marketing_consent, consent_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      cs.orgId,
      uid,
      name,
      prefs,
      notes,
      consent,
      consent ? now : null,
      now,
    );
  }

  // Inbox: the blueprint's translation example — a customer writing in Bangla (V4 Appendix E).
  const conv = id("cnv");
  const t0 = Date.now() - 50 * 60000;
  run(
    `INSERT INTO conversations (id, org_id, customer_user_id, shop_unread, last_message_at, created_at) VALUES (?, ?, ?, 1, ?, ?)`,
    conv,
    cs.orgId,
    customer,
    new Date(t0 + 120000).toISOString(),
    new Date(t0).toISOString(),
  );
  run(
    `INSERT INTO messages (id, conversation_id, sender_user_id, side, body, lang, translation, translation_lang, created_at) VALUES (?, ?, ?, 'customer', ?, 'bn', ?, 'en', ?)`,
    id("msg"),
    conv,
    customer,
    "হ্যালো, আমি শনিবার বিকেলে একটি স্কিন ফেড করাতে চাই। ৩টার দিকে কি সময় আছে?",
    "Hello, I would like to get a skin fade on Saturday afternoon. Is there a time around 3?",
    new Date(t0 + 120000).toISOString(),
  );
  const conv2 = id("cnv");
  run(`INSERT INTO conversations (id, org_id, customer_user_id, status, last_message_at, created_at) VALUES (?, ?, ?, 'open', ?, ?)`, conv2, cs.orgId, users.get("kenji@demo.test")!, new Date(Date.now() - 26 * 3600e3).toISOString(), new Date(Date.now() - 27 * 3600e3).toISOString());
  run(`INSERT INTO messages (id, conversation_id, sender_user_id, side, body, lang, created_at) VALUES (?, ?, ?, 'customer', ?, 'en', ?)`, id("msg"), conv2, users.get("kenji@demo.test")!, "Sorry I missed the perm. Can I rebook for next week?", new Date(Date.now() - 27 * 3600e3).toISOString());
  run(`INSERT INTO messages (id, conversation_id, sender_user_id, side, body, lang, created_at) VALUES (?, ?, ?, 'shop', ?, 'en', ?)`, id("msg"), conv2, owner, "No problem, Kenji. Ji-ho has Tuesday 16:00 or Thursday 11:00 free — pick one on the booking page and we’ll confirm.", new Date(Date.now() - 26 * 3600e3).toISOString());

  // Inventory with one item under its reorder level.
  for (const [name, supplier, unit, stock, reorder] of [
    ["Matte clay 85g", "Seomyeon Beauty Supply", "jars", 4, 6],
    ["Neck strips", "Seomyeon Beauty Supply", "rolls", 18, 5],
    ["Clipper blade oil", "Barber Depot Busan", "bottles", 3, 2],
    ["Shave cream 500ml", "Barber Depot Busan", "tubs", 2, 3],
  ] as [string, string, string, number, number][]) {
    run(`INSERT INTO inventory_items (id, org_id, name, supplier, unit, stock, reorder_level, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`, id("inv"), cs.orgId, name, supplier, unit, stock, reorder, now);
  }

  run(
    `INSERT INTO campaigns (id, org_id, name, body, status, sent_count, created_by, created_at, sent_at) VALUES (?, ?, ?, ?, 'sent', 3, ?, ?, ?)`,
    id("cmp"),
    cs.orgId,
    "Chuseok hours",
    "We’re open on Chuseok eve until 18:00 and closed on the day itself. Book ahead — times go fast.",
    owner,
    new Date(Date.now() - 20 * 864e5).toISOString(),
    new Date(Date.now() - 20 * 864e5).toISOString(),
  );
  run(`INSERT INTO invitations (id, org_id, email, role, created_by, created_at) VALUES (?, ?, 'new.barber@demo.test', 'barber', ?, ?)`, id("inv"), cs.orgId, owner, now);
  run(
    `INSERT INTO support_cases (id, org_id, user_id, kind, subject, body, status, created_at, updated_at) VALUES (?, ?, ?, 'integration', ?, ?, 'open', ?, ?)`,
    id("sup"),
    cs.orgId,
    owner,
    "Naver bookings export",
    "Can we import our Naver Booking export instead of typing blocks by hand?",
    now,
    now,
  );
  // An unverified shop waits in the admin's verification queue.
  run(
    `INSERT INTO support_cases (id, org_id, user_id, kind, subject, body, status, created_at, updated_at) VALUES (?, ?, NULL, 'report_profile', ?, ?, 'open', ?, ?)`,
    id("sup"),
    made[5].orgId,
    "Verification requested",
    "Dongnae Classic Barber asked for the verified badge. Check the business registration before approving.",
    now,
    now,
  );
}
