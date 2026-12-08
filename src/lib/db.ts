import "server-only";
import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";
import { SCHEMA_SQL } from "./schema";
import { seedIfEmpty } from "./seed";

/**
 * Single SQLite connection for the modular monolith (blueprint §25).
 * SQL is kept portable so the schema can move to PostgreSQL for production.
 */
const DATA_DIR = path.join(process.cwd(), "data");
const DB_PATH = process.env.DATABASE_PATH ?? path.join(DATA_DIR, "tonsor-pilot-busan.db");

type GlobalWithDb = typeof globalThis & { __tonsorDbV4?: DatabaseSync };

function open(): DatabaseSync {
  fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
  const db = new DatabaseSync(DB_PATH);
  db.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;");
  db.exec(SCHEMA_SQL);
  migrate(db);
  return db;
}

/** Additive column migrations for databases created before a column existed. */
function migrate(db: DatabaseSync) {
  const cols = (table: string) => new Set((db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]).map((c) => c.name));
  const appt = cols("appointments");
  if (!appt.has("guest_phone")) db.exec("ALTER TABLE appointments ADD COLUMN guest_phone TEXT");
  if (!appt.has("reschedule_count")) db.exec("ALTER TABLE appointments ADD COLUMN reschedule_count INTEGER NOT NULL DEFAULT 0");
}

export function db(): DatabaseSync {
  const g = globalThis as GlobalWithDb;
  if (!g.__tonsorDbV4) {
    g.__tonsorDbV4 = open();
    // seed ↔ db is a cycle, but both sides only use each other at call time.
    seedIfEmpty();
  }
  return g.__tonsorDbV4;
}

type Param = string | number | bigint | null | Uint8Array;

export function all<T>(sql: string, ...params: Param[]): T[] {
  return db().prepare(sql).all(...params) as T[];
}

export function get<T>(sql: string, ...params: Param[]): T | undefined {
  return db().prepare(sql).get(...params) as T | undefined;
}

export function run(sql: string, ...params: Param[]) {
  return db().prepare(sql).run(...params);
}

/**
 * Runs fn inside BEGIN IMMEDIATE so the write lock is taken before any read.
 * Availability checks and inserts inside fn are therefore atomic with respect
 * to other writers — this is the double-booking guard (blueprint §14).
 */
export function tx<T>(fn: () => T): T {
  const d = db();
  d.exec("BEGIN IMMEDIATE");
  try {
    const result = fn();
    d.exec("COMMIT");
    return result;
  } catch (err) {
    d.exec("ROLLBACK");
    throw err;
  }
}

export function id(prefix: string): string {
  return `${prefix}_${crypto.randomUUID().replace(/-/g, "").slice(0, 20)}`;
}

export function nowIso(): string {
  return new Date().toISOString();
}
