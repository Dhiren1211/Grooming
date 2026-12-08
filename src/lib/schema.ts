/**
 * Schema v1. Money is stored in integer minor units with an explicit currency
 * (V3 §15.2). Timestamps are ISO-8601 UTC; each location carries its own
 * IANA timezone (V3 §15.3).
 */
export const SCHEMA_SQL = /* sql */ `
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  name TEXT NOT NULL,
  locale TEXT NOT NULL DEFAULT 'en',
  preferred_language TEXT NOT NULL DEFAULT 'en',
  is_platform_admin INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  deleted_at TEXT
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  active_org_id TEXT,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS organizations (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('shop','independent')),
  tagline TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  verified INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1,
  plan TEXT NOT NULL DEFAULT 'free' CHECK (plan IN ('free','studio','pro','independent')),
  onboarding TEXT NOT NULL DEFAULT 'seed' CHECK (onboarding IN ('seed','ai','manual')),
  accepts_messages INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS locations (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organizations(id),
  name TEXT NOT NULL,
  address TEXT NOT NULL,
  area TEXT NOT NULL,
  city TEXT NOT NULL,
  country TEXT NOT NULL,
  lat REAL NOT NULL,
  lng REAL NOT NULL,
  timezone TEXT NOT NULL,
  currency TEXT NOT NULL,
  languages TEXT NOT NULL DEFAULT 'en',
  accessibility TEXT NOT NULL DEFAULT '',
  cancel_notice_hours INTEGER NOT NULL DEFAULT 4,
  policy_text TEXT NOT NULL DEFAULT '',
  walkins INTEGER NOT NULL DEFAULT 1,
  buffer_min INTEGER NOT NULL DEFAULT 5,
  active INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS location_hours (
  location_id TEXT NOT NULL REFERENCES locations(id),
  weekday INTEGER NOT NULL CHECK (weekday BETWEEN 0 AND 6),
  open_min INTEGER NOT NULL,
  close_min INTEGER NOT NULL,
  PRIMARY KEY (location_id, weekday)
);

CREATE TABLE IF NOT EXISTS memberships (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  org_id TEXT NOT NULL REFERENCES organizations(id),
  role TEXT NOT NULL CHECK (role IN ('owner','manager','reception','barber')),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','revoked')),
  created_at TEXT NOT NULL,
  UNIQUE (user_id, org_id)
);

CREATE TABLE IF NOT EXISTS staff (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organizations(id),
  location_id TEXT NOT NULL REFERENCES locations(id),
  user_id TEXT REFERENCES users(id),
  display_name TEXT NOT NULL,
  title TEXT NOT NULL DEFAULT 'Barber',
  bio TEXT NOT NULL DEFAULT '',
  languages TEXT NOT NULL DEFAULT 'en',
  specialties TEXT NOT NULL DEFAULT '',
  -- Barber autonomy (V3 §3.5): the performing barber decides requests unless
  -- they have explicitly delegated that decision to a manager.
  delegate_decisions INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS services (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organizations(id),
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  canonical TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  duration_min INTEGER NOT NULL,
  price_model TEXT NOT NULL CHECK (price_model IN ('fixed','from','range','quote','free')),
  price_min INTEGER,
  price_max INTEGER,
  currency TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 1,
  version INTEGER NOT NULL DEFAULT 1,
  verified_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS staff_services (
  staff_id TEXT NOT NULL REFERENCES staff(id),
  service_id TEXT NOT NULL REFERENCES services(id),
  PRIMARY KEY (staff_id, service_id)
);

CREATE TABLE IF NOT EXISTS consultations (
  id TEXT PRIMARY KEY,
  customer_user_id TEXT REFERENCES users(id),
  created_by_user_id TEXT REFERENCES users(id),
  context TEXT NOT NULL DEFAULT 'online' CHECK (context IN ('online','walkin')),
  purpose TEXT NOT NULL,
  desired_impression TEXT NOT NULL DEFAULT '',
  current_length TEXT NOT NULL DEFAULT '',
  desired_length TEXT NOT NULL DEFAULT '',
  maintenance TEXT NOT NULL DEFAULT '',
  styling_minutes INTEGER,
  beard TEXT NOT NULL DEFAULT '',
  rules_text TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  budget_minor INTEGER,
  photo_media_id TEXT,
  consent_photo INTEGER NOT NULL DEFAULT 0,
  result_json TEXT,
  ai_source TEXT,
  shared_org_id TEXT REFERENCES organizations(id),
  shared_at TEXT,
  retention TEXT NOT NULL DEFAULT 'standard' CHECK (retention IN ('standard','ephemeral')),
  created_at TEXT NOT NULL,
  deleted_at TEXT
);

CREATE TABLE IF NOT EXISTS media (
  id TEXT PRIMARY KEY,
  owner_user_id TEXT REFERENCES users(id),
  storage_path TEXT NOT NULL,
  mime TEXT NOT NULL,
  bytes INTEGER NOT NULL,
  purpose TEXT NOT NULL,
  retention TEXT NOT NULL DEFAULT 'standard',
  created_at TEXT NOT NULL,
  deleted_at TEXT
);

CREATE TABLE IF NOT EXISTS appointments (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organizations(id),
  location_id TEXT NOT NULL REFERENCES locations(id),
  customer_user_id TEXT REFERENCES users(id),
  guest_label TEXT,
  staff_id TEXT NOT NULL REFERENCES staff(id),
  service_id TEXT NOT NULL REFERENCES services(id),
  start_at TEXT NOT NULL,
  end_at TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pending','confirmed','reschedule_requested','declined','cancelled','checked_in','in_service','completed','no_show','expired')),
  source TEXT NOT NULL DEFAULT 'platform' CHECK (source IN ('platform','walkin','manual')),
  price_snapshot TEXT NOT NULL,
  quote_minor INTEGER,
  payment_state TEXT NOT NULL DEFAULT 'pay_at_shop',
  consultation_id TEXT REFERENCES consultations(id),
  customer_note TEXT NOT NULL DEFAULT '',
  status_reason TEXT,
  idempotency_key TEXT UNIQUE,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_appt_staff_time ON appointments(staff_id, start_at);
CREATE INDEX IF NOT EXISTS idx_appt_customer ON appointments(customer_user_id);

CREATE TABLE IF NOT EXISTS external_blocks (
  id TEXT PRIMARY KEY,
  location_id TEXT NOT NULL REFERENCES locations(id),
  staff_id TEXT NOT NULL REFERENCES staff(id),
  start_at TEXT NOT NULL,
  end_at TEXT NOT NULL,
  source_label TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  recorded_by TEXT NOT NULL REFERENCES users(id),
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS queue_tickets (
  id TEXT PRIMARY KEY,
  location_id TEXT NOT NULL REFERENCES locations(id),
  code TEXT NOT NULL,
  customer_user_id TEXT REFERENCES users(id),
  guest_label TEXT NOT NULL DEFAULT '',
  service_id TEXT NOT NULL REFERENCES services(id),
  staff_id TEXT REFERENCES staff(id),
  status TEXT NOT NULL CHECK (status IN ('waiting','called','in_service','paused','completed','cancelled','no_show')),
  est_duration_min INTEGER NOT NULL,
  quote_minor INTEGER,
  consultation_id TEXT REFERENCES consultations(id),
  impact_ack TEXT,
  created_by TEXT NOT NULL REFERENCES users(id),
  created_at TEXT NOT NULL,
  called_at TEXT,
  started_at TEXT,
  finished_at TEXT,
  status_reason TEXT
);
CREATE INDEX IF NOT EXISTS idx_queue_loc ON queue_tickets(location_id, status);

CREATE TABLE IF NOT EXISTS integrations (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organizations(id),
  provider TEXT NOT NULL,
  tier TEXT NOT NULL CHECK (tier IN ('A','B','C','D','E')),
  status TEXT NOT NULL,
  last_reconciled_at TEXT,
  note TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS reviews (
  id TEXT PRIMARY KEY,
  appointment_id TEXT NOT NULL UNIQUE REFERENCES appointments(id),
  org_id TEXT NOT NULL REFERENCES organizations(id),
  user_id TEXT NOT NULL REFERENCES users(id),
  rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  body TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('published','reported','removed')),
  reply TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS consent_records (
  id TEXT PRIMARY KEY,
  user_id TEXT REFERENCES users(id),
  subject_ref TEXT,
  purpose TEXT NOT NULL,
  granted INTEGER NOT NULL,
  policy_version TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  kind TEXT NOT NULL,
  body TEXT NOT NULL,
  href TEXT,
  dedupe_key TEXT NOT NULL UNIQUE,
  read_at TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS audit_events (
  id TEXT PRIMARY KEY,
  actor_user_id TEXT,
  org_id TEXT,
  action TEXT NOT NULL,
  resource_type TEXT NOT NULL,
  resource_id TEXT NOT NULL,
  reason TEXT,
  data TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_audit_org ON audit_events(org_id, created_at);

-- V4 §17 unified inbox: one conversation per customer and shop, website channel in the pilot.
CREATE TABLE IF NOT EXISTS conversations (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organizations(id),
  customer_user_id TEXT NOT NULL REFERENCES users(id),
  channel TEXT NOT NULL DEFAULT 'web',
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','closed')),
  assigned_staff_id TEXT REFERENCES staff(id),
  appointment_id TEXT REFERENCES appointments(id),
  shop_unread INTEGER NOT NULL DEFAULT 0,
  customer_unread INTEGER NOT NULL DEFAULT 0,
  last_message_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  UNIQUE (org_id, customer_user_id, channel)
);
CREATE TABLE IF NOT EXISTS messages (
  id TEXT PRIMARY KEY,
  conversation_id TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  sender_user_id TEXT REFERENCES users(id),
  side TEXT NOT NULL CHECK (side IN ('customer','shop')),
  body TEXT NOT NULL,
  lang TEXT,
  translation TEXT,
  translation_lang TEXT,
  ai_drafted INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_msg_conv ON messages(conversation_id, created_at);

-- V4 §19: payment state is independent from booking state; never card numbers.
CREATE TABLE IF NOT EXISTS payments (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organizations(id),
  appointment_id TEXT REFERENCES appointments(id),
  ticket_id TEXT REFERENCES queue_tickets(id),
  label TEXT NOT NULL DEFAULT '',
  amount_minor INTEGER NOT NULL,
  currency TEXT NOT NULL,
  method TEXT NOT NULL,
  state TEXT NOT NULL CHECK (state IN ('pending','paid','failed','refund_pending','refunded','disputed','reconciled')),
  note TEXT NOT NULL DEFAULT '',
  idempotency_key TEXT UNIQUE,
  recorded_by TEXT NOT NULL REFERENCES users(id),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_pay_org ON payments(org_id, created_at);

-- V4 §6 CRM: the shop's own consented notes about a customer (account or walk-in label).
CREATE TABLE IF NOT EXISTS customer_profiles (
  org_id TEXT NOT NULL REFERENCES organizations(id),
  customer_key TEXT NOT NULL,
  display_name TEXT NOT NULL,
  preferences TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  marketing_consent INTEGER NOT NULL DEFAULT 0,
  consent_at TEXT,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (org_id, customer_key)
);

-- V4 §20/§21: consent-based campaigns with a frequency cap.
CREATE TABLE IF NOT EXISTS campaigns (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organizations(id),
  name TEXT NOT NULL,
  body TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','sent')),
  ai_drafted INTEGER NOT NULL DEFAULT 0,
  sent_count INTEGER NOT NULL DEFAULT 0,
  created_by TEXT NOT NULL REFERENCES users(id),
  created_at TEXT NOT NULL,
  sent_at TEXT
);

-- V4 §10/§21: portfolio media with rights and consent, moderated.
CREATE TABLE IF NOT EXISTS portfolio_items (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organizations(id),
  staff_id TEXT REFERENCES staff(id),
  media_id TEXT NOT NULL REFERENCES media(id),
  caption TEXT NOT NULL DEFAULT '',
  tags TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('published','hidden','removed')),
  created_by TEXT NOT NULL REFERENCES users(id),
  created_at TEXT NOT NULL
);

-- V4 §21 optional inventory with reorder alerts.
CREATE TABLE IF NOT EXISTS inventory_items (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organizations(id),
  name TEXT NOT NULL,
  supplier TEXT NOT NULL DEFAULT '',
  unit TEXT NOT NULL DEFAULT 'pcs',
  stock INTEGER NOT NULL DEFAULT 0,
  reorder_level INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL
);

-- V4 §4: staff invitations; accepted by signing in with the invited email.
CREATE TABLE IF NOT EXISTS invitations (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organizations(id),
  email TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('manager','reception','barber')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','accepted','revoked')),
  created_by TEXT NOT NULL REFERENCES users(id),
  created_at TEXT NOT NULL
);

-- V4 §9/§30/§38: support cases and trust reports, case-scoped.
CREATE TABLE IF NOT EXISTS support_cases (
  id TEXT PRIMARY KEY,
  org_id TEXT REFERENCES organizations(id),
  user_id TEXT REFERENCES users(id),
  kind TEXT NOT NULL CHECK (kind IN ('booking','billing','integration','privacy','report_review','report_profile','other')),
  subject TEXT NOT NULL,
  body TEXT NOT NULL DEFAULT '',
  resource_ref TEXT,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','in_progress','resolved')),
  resolution TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

-- V4 §15 waitlist: an offer has an expiry; booking it still goes through the normal checks.
CREATE TABLE IF NOT EXISTS waitlist (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organizations(id),
  customer_user_id TEXT NOT NULL REFERENCES users(id),
  service_id TEXT NOT NULL REFERENCES services(id),
  day TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'waiting' CHECK (status IN ('waiting','offered','booked','expired','cancelled')),
  offered_until TEXT,
  created_at TEXT NOT NULL
);
-- Per-barber weekly working hours. No rows for a barber = they work the shop's hours.
-- Rows exist but none for a weekday = that barber is off that day.
CREATE TABLE IF NOT EXISTS staff_hours (
  staff_id TEXT NOT NULL REFERENCES staff(id),
  weekday INTEGER NOT NULL CHECK (weekday BETWEEN 0 AND 6),
  start_min INTEGER NOT NULL,
  end_min INTEGER NOT NULL,
  PRIMARY KEY (staff_id, weekday)
);

-- Internal notes on a booking. Staff only; never shown to the customer.
CREATE TABLE IF NOT EXISTS appointment_notes (
  id TEXT PRIMARY KEY,
  appointment_id TEXT NOT NULL REFERENCES appointments(id),
  author_user_id TEXT NOT NULL REFERENCES users(id),
  body TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_appt_notes ON appointment_notes(appointment_id);
`;