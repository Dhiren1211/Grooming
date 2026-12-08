/**
 * Timezone helpers built on Intl only. Each location has an IANA timezone;
 * all stored timestamps are UTC (V3 §15.3).
 */

function partsInZone(date: Date, timeZone: string) {
  const fmt = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    weekday: "short",
  });
  const p: Record<string, string> = {};
  for (const part of fmt.formatToParts(date)) p[part.type] = part.value;
  const weekdayIdx = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(p.weekday);
  return {
    year: Number(p.year),
    month: Number(p.month),
    day: Number(p.day),
    hour: Number(p.hour),
    minute: Number(p.minute),
    second: Number(p.second),
    weekday: weekdayIdx,
  };
}

/** Offset (ms) of `timeZone` from UTC at the given instant. */
function offsetMs(date: Date, timeZone: string): number {
  const p = partsInZone(date, timeZone);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return asUtc - Math.floor(date.getTime() / 1000) * 1000;
}

/**
 * Converts a wall-clock time in `timeZone` to a UTC Date. Two passes handle
 * DST transitions; a non-existent local time resolves forward.
 */
export function zonedToUtc(dateYmd: string, minutesFromMidnight: number, timeZone: string): Date {
  const [y, m, d] = dateYmd.split("-").map(Number);
  const guess = Date.UTC(y, m - 1, d, 0, minutesFromMidnight);
  const a = guess - offsetMs(new Date(guess), timeZone);
  const b = guess - offsetMs(new Date(a), timeZone);
  const wallMatches = (ts: number) => {
    const p = partsInZone(new Date(ts), timeZone);
    return p.day === d && p.hour * 60 + p.minute === minutesFromMidnight % 1440;
  };
  if (wallMatches(b)) return new Date(b);
  if (wallMatches(a)) return new Date(a);
  // Wall time skipped by a DST jump: resolve forward to the later instant.
  return new Date(Math.max(a, b));
}

/** Today's date (YYYY-MM-DD) in the given timezone. */
export function todayInZone(timeZone: string, from = new Date()): string {
  const p = partsInZone(from, timeZone);
  return `${p.year}-${String(p.month).padStart(2, "0")}-${String(p.day).padStart(2, "0")}`;
}

export function weekdayOf(dateYmd: string): number {
  const [y, m, d] = dateYmd.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

export function addDays(dateYmd: string, days: number): string {
  const [y, m, d] = dateYmd.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

export function minutesInZone(date: Date, timeZone: string): number {
  const p = partsInZone(date, timeZone);
  return p.hour * 60 + p.minute;
}

export function isValidYmd(s: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`));
}

export function formatTime(iso: string, timeZone: string, locale = "en"): string {
  return new Intl.DateTimeFormat(locale, { timeZone, hour: "numeric", minute: "2-digit" }).format(new Date(iso));
}

export function formatDate(iso: string, timeZone: string, locale = "en"): string {
  return new Intl.DateTimeFormat(locale, {
    timeZone,
    weekday: "short",
    day: "numeric",
    month: "short",
  }).format(new Date(iso));
}

export function formatDateTime(iso: string, timeZone: string, locale = "en"): string {
  return new Intl.DateTimeFormat(locale, {
    timeZone,
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  }).format(new Date(iso));
}

export function formatYmd(dateYmd: string, locale = "en"): string {
  return new Intl.DateTimeFormat(locale, { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(
    new Date(`${dateYmd}T12:00:00Z`),
  );
}

export function minutesToLabel(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export function relativeMinutes(fromIso: string, to = new Date()): number {
  return Math.round((to.getTime() - new Date(fromIso).getTime()) / 60000);
}
