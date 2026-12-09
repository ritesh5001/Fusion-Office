/**
 * Dates and times for the calculators: differences, working days, ISO weeks,
 * durations, time zones and Unix timestamps. Calendar dates are handled as
 * plain Y-M-D in UTC so a daylight-saving change can never shift a day.
 * Pure functions (tests in tests/calcEngines.test.mts).
 */

export interface Ymd {
  y: number;
  m: number;
  d: number;
}

const DAY = 86_400_000;

/** "2026-12-09" → {y, m, d}; null if it isn't a real date. */
export function parseYmd(s: string): Ymd | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s.trim());
  if (!m) return null;
  const v = { y: +m[1], m: +m[2], d: +m[3] };
  const t = new Date(Date.UTC(v.y, v.m - 1, v.d));
  return t.getUTCFullYear() === v.y && t.getUTCMonth() === v.m - 1 && t.getUTCDate() === v.d ? v : null;
}

export const toUtc = (v: Ymd) => Date.UTC(v.y, v.m - 1, v.d);
export const fromUtc = (t: number): Ymd => {
  const d = new Date(t);
  return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate() };
};
export const ymdString = (v: Ymd) => `${String(v.y).padStart(4, "0")}-${String(v.m).padStart(2, "0")}-${String(v.d).padStart(2, "0")}`;
/** Today in the device's time zone, as Y-M-D. */
export function todayYmd(now = new Date()): Ymd {
  return { y: now.getFullYear(), m: now.getMonth() + 1, d: now.getDate() };
}
/** 0 = Sunday … 6 = Saturday. */
export const weekday = (v: Ymd) => new Date(toUtc(v)).getUTCDay();
export const daysInMonth = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();

const LONG = new Intl.DateTimeFormat("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
/** "Wednesday, 9 December 2026". */
export const longDate = (v: Ymd) => LONG.format(new Date(toUtc(v)));

/** Calendar difference as years, months and days (counting from the earlier date), plus totals. */
export function dateDiff(a: Ymd, b: Ymd) {
  const [from, to] = toUtc(a) <= toUtc(b) ? [a, b] : [b, a];
  const sign = toUtc(a) <= toUtc(b) ? 1 : -1;
  // Whole months first (31 Jan + 1 month is the end of February), then the days left over.
  let totalMonths = (to.y - from.y) * 12 + (to.m - from.m);
  if (to.d < from.d) totalMonths -= 1;
  let anchor = addMonths(from, totalMonths);
  if (toUtc(anchor) > toUtc(to)) anchor = addMonths(from, --totalMonths);
  const days = Math.round((toUtc(to) - toUtc(anchor)) / DAY);
  const totalDays = Math.round((toUtc(to) - toUtc(from)) / DAY);
  return { years: Math.floor(totalMonths / 12), months: totalMonths % 12, days, totalDays, weeks: Math.floor(totalDays / 7), weekDays: totalDays % 7, totalMonths, sign };
}

export function addDays(v: Ymd, n: number): Ymd {
  return fromUtc(toUtc(v) + n * DAY);
}

/** Adds months, keeping the day where it can (31 Jan + 1 month = 28 or 29 Feb). */
export function addMonths(v: Ymd, n: number): Ymd {
  const total = v.y * 12 + (v.m - 1) + n;
  const y = Math.floor(total / 12);
  const m = (total % 12) + 1;
  return { y, m, d: Math.min(v.d, daysInMonth(y, m)) };
}

export type Weekend = "sat-sun" | "sun" | "fri-sat" | "none";
export const WEEKEND_DAYS: Record<Weekend, number[]> = { "sat-sun": [0, 6], sun: [0], "fri-sat": [5, 6], none: [] };

/** India's three national holidays, the same date every year. */
export const INDIA_NATIONAL_HOLIDAYS = [
  { m: 1, d: 26, name: "Republic Day" },
  { m: 8, d: 15, name: "Independence Day" },
  { m: 10, d: 2, name: "Gandhi Jayanti" },
];

/** Holiday dates in a list ("2026-03-04, 2026-10-20" or one a line); invalid entries are returned separately. */
export function parseHolidays(text: string): { dates: Set<string>; bad: string[] } {
  const dates = new Set<string>();
  const bad: string[] = [];
  for (const tok of text.split(/[\s,;]+/)) {
    if (!tok) continue;
    const v = parseYmd(tok);
    if (v) dates.add(ymdString(v));
    else bad.push(tok);
  }
  return { dates, bad };
}

function isHoliday(v: Ymd, holidays: Set<string>, national: boolean) {
  return holidays.has(ymdString(v)) || (national && INDIA_NATIONAL_HOLIDAYS.some((h) => h.m === v.m && h.d === v.d));
}

/**
 * Working days from `a` to `b`. `inclusive` counts both ends (a project that
 * starts Monday and ends Friday is 5 days). Weekend and holiday days skipped.
 */
export function workingDays(a: Ymd, b: Ymd, o: { weekend: Weekend; holidays: Set<string>; national: boolean; inclusive: boolean }) {
  let [from, to] = toUtc(a) <= toUtc(b) ? [a, b] : [b, a];
  if (!o.inclusive) from = addDays(from, 1);
  const off = WEEKEND_DAYS[o.weekend];
  let work = 0;
  let weekendDays = 0;
  const holidaysHit: string[] = [];
  const span = Math.round((toUtc(to) - toUtc(from)) / DAY) + 1;
  if (span > 366 * 200) return null;
  for (let i = 0; i < span; i++) {
    const day = addDays(from, i);
    if (off.includes(weekday(day))) weekendDays++;
    else if (isHoliday(day, o.holidays, o.national)) holidaysHit.push(ymdString(day));
    else work++;
  }
  return { work, weekendDays, holidays: holidaysHit, calendarDays: Math.max(0, span) };
}

/** The date `n` working days after (or before, if negative) `v`. */
export function addWorkingDays(v: Ymd, n: number, o: { weekend: Weekend; holidays: Set<string>; national: boolean }): Ymd {
  const off = WEEKEND_DAYS[o.weekend];
  if (off.length === 7) return v;
  const step = n < 0 ? -1 : 1;
  let left = Math.abs(n);
  let day = v;
  let guard = 0;
  while (left > 0 && guard++ < 366 * 200) {
    day = addDays(day, step);
    if (!off.includes(weekday(day)) && !isHoliday(day, o.holidays, o.national)) left--;
  }
  return day;
}

/** ISO 8601 week: weeks start Monday and week 1 holds the year's first Thursday. */
export function isoWeek(v: Ymd): { year: number; week: number; weekday: number } {
  const t = new Date(toUtc(v));
  const wd = (t.getUTCDay() + 6) % 7; // Monday = 0
  t.setUTCDate(t.getUTCDate() - wd + 3); // Thursday of this week
  const year = t.getUTCFullYear();
  // Week 1's Thursday falls on 1–7 January, so whole weeks since 1 January count the rest.
  const week = 1 + Math.floor((t.getTime() - Date.UTC(year, 0, 1)) / DAY / 7);
  return { year, week, weekday: wd + 1 };
}

/** Monday and Sunday of an ISO week. */
export function isoWeekRange(year: number, week: number): [Ymd, Ymd] {
  const jan4 = { y: year, m: 1, d: 4 };
  const monday = addDays(jan4, -((weekday(jan4) + 6) % 7) + (week - 1) * 7);
  return [monday, addDays(monday, 6)];
}

export const isoWeeksInYear = (y: number) => isoWeek({ y, m: 12, d: 28 }).week;

export function dayOfYear(v: Ymd) {
  return Math.round((toUtc(v) - Date.UTC(v.y, 0, 1)) / DAY) + 1;
}

export const isLeap = (y: number) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;

/** Age on `on`, and the next birthday (29 Feb birthdays fall on 28 Feb in common years). */
export function age(birth: Ymd, on: Ymd) {
  const d = dateDiff(birth, on);
  let next = { y: on.y, m: birth.m, d: Math.min(birth.d, daysInMonth(on.y, birth.m)) };
  if (toUtc(next) <= toUtc(on)) next = { y: on.y + 1, m: birth.m, d: Math.min(birth.d, daysInMonth(on.y + 1, birth.m)) };
  const daysToNext = Math.round((toUtc(next) - toUtc(on)) / DAY);
  return { ...d, next, daysToNext, turning: next.y - birth.y, bornOn: weekday(birth) };
}

// ── Durations ────────────────────────────────────────────────────────────

/**
 * Seconds in a duration written as "1h 30m", "2:20:00", "45:10", "90 min",
 * "1.5h", "2 days 3 hours" or ISO 8601 ("PT1H30M", "P1DT2H"). Null if unreadable.
 */
export function parseDuration(text: string): number | null {
  const t = text.trim().toLowerCase();
  if (!t) return null;
  let m = /^(-)?p(?:(\d+(?:\.\d+)?)w)?(?:(\d+(?:\.\d+)?)d)?(?:t(?:(\d+(?:\.\d+)?)h)?(?:(\d+(?:\.\d+)?)m)?(?:(\d+(?:\.\d+)?)s)?)?$/.exec(t);
  if (m && t !== "p" && t !== "pt") {
    const [, neg, w = 0, d = 0, h = 0, mi = 0, s = 0] = m;
    const v = +w * 604800 + +d * 86400 + +h * 3600 + +mi * 60 + +s;
    return neg ? -v : v;
  }
  m = /^(-)?(\d+):(\d{1,2})(?::(\d{1,2}(?:\.\d+)?))?$/.exec(t);
  if (m) {
    const [, neg, a, b, c] = m;
    const v = c != null ? +a * 3600 + +b * 60 + +c : +a * 60 + +b;
    return neg ? -v : v;
  }
  const unit: Record<string, number> = { w: 604800, wk: 604800, week: 604800, weeks: 604800, d: 86400, day: 86400, days: 86400, h: 3600, hr: 3600, hrs: 3600, hour: 3600, hours: 3600, m: 60, min: 60, mins: 60, minute: 60, minutes: 60, s: 1, sec: 1, secs: 1, second: 1, seconds: 1, ms: 0.001 };
  const re = /(-?\d+(?:\.\d+)?)\s*([a-z]+)/g;
  let total = 0;
  let consumed = "";
  for (const x of t.matchAll(re)) {
    const u = unit[x[2]];
    if (u == null) return null;
    total += +x[1] * u;
    consumed += x[0];
  }
  if (consumed.replace(/\s/g, "") !== t.replace(/[\s,]|and/g, "")) {
    // Plain number: minutes.
    return /^-?\d+(\.\d+)?$/.test(t) ? +t * 60 : null;
  }
  return total;
}

/** 5400 → "1h 30m"; with seconds when present. */
export function formatDuration(sec: number): string {
  const neg = sec < 0;
  let s = Math.round(Math.abs(sec));
  const d = Math.floor(s / 86400);
  s -= d * 86400;
  const h = Math.floor(s / 3600);
  s -= h * 3600;
  const m = Math.floor(s / 60);
  s -= m * 60;
  const parts = [d && `${d}d`, h && `${h}h`, m && `${m}m`, s && `${s}s`].filter(Boolean);
  return (neg ? "−" : "") + (parts.join(" ") || "0s");
}

/** 5400 → "01:30:00" (hours can go past 24). */
export function clockDuration(sec: number): string {
  const neg = sec < 0;
  let s = Math.round(Math.abs(sec));
  const h = Math.floor(s / 3600);
  s -= h * 3600;
  const m = Math.floor(s / 60);
  s -= m * 60;
  const p = (n: number) => String(n).padStart(2, "0");
  return `${neg ? "−" : ""}${p(h)}:${p(m)}:${p(s)}`;
}

/** 5400 → "PT1H30M". */
export function isoDuration(sec: number): string {
  const neg = sec < 0;
  let s = Math.abs(sec);
  const d = Math.floor(s / 86400);
  s -= d * 86400;
  const h = Math.floor(s / 3600);
  s -= h * 3600;
  const m = Math.floor(s / 60);
  s = Math.round((s - m * 60) * 1000) / 1000;
  const time = [h && `${h}H`, m && `${m}M`, s && `${s}S`].filter(Boolean).join("");
  const out = `P${d ? `${d}D` : ""}${time ? `T${time}` : ""}`;
  return (neg ? "-" : "") + (out === "P" ? "PT0S" : out);
}

// ── Instants, time zones and timestamps ──────────────────────────────────

/** Offset of `zone` from UTC at instant `t`, in minutes (IST = +330). */
export function zoneOffset(t: number, zone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: zone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" }).formatToParts(new Date(t));
  const get = (k: string) => Number(parts.find((p) => p.type === k)?.value);
  const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour") % 24, get("minute"), get("second"));
  return Math.round((asUtc - Math.floor(t / 1000) * 1000) / 60000);
}

/**
 * The instant when the clocks in `zone` show the given wall time. Times that
 * don't exist (skipped by a daylight-saving jump) move forward; repeated
 * times take the first occurrence.
 */
export function wallTimeToInstant(v: Ymd, hour: number, minute: number, zone: string): number {
  const guess = Date.UTC(v.y, v.m - 1, v.d, hour, minute);
  const t1 = guess - zoneOffset(guess, zone) * 60000;
  const t2 = guess - zoneOffset(t1, zone) * 60000;
  const valid = [t1, t2].filter((t) => guess - zoneOffset(t, zone) * 60000 === t);
  // Repeated hour: the first one. Skipped hour: after the jump.
  return valid.length ? Math.min(...valid) : Math.max(t1, t2);
}

export function formatInZone(t: number, zone: string, o: Intl.DateTimeFormatOptions = {}): string {
  return new Intl.DateTimeFormat("en-IN", { timeZone: zone, weekday: "short", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23", ...o }).format(new Date(t));
}

export function offsetLabel(min: number): string {
  const sign = min < 0 ? "−" : "+";
  const a = Math.abs(min);
  return `UTC${sign}${String(Math.floor(a / 60)).padStart(2, "0")}:${String(a % 60).padStart(2, "0")}`;
}

/** Every IANA zone the browser knows, with a fallback list for old browsers. */
export function allZones(): string[] {
  const f = (Intl as unknown as { supportedValuesOf?: (k: string) => string[] }).supportedValuesOf;
  const list = f ? f("timeZone") : [];
  return list.length ? (list.includes("UTC") ? list : ["UTC", ...list]) : CITY_ZONES.map((c) => c.zone);
}

/** Cities people look up, with their zones. */
export const CITY_ZONES: { city: string; zone: string }[] = [
  { city: "New Delhi", zone: "Asia/Kolkata" },
  { city: "Dubai", zone: "Asia/Dubai" },
  { city: "London", zone: "Europe/London" },
  { city: "New York", zone: "America/New_York" },
  { city: "San Francisco", zone: "America/Los_Angeles" },
  { city: "Chicago", zone: "America/Chicago" },
  { city: "Toronto", zone: "America/Toronto" },
  { city: "Singapore", zone: "Asia/Singapore" },
  { city: "Tokyo", zone: "Asia/Tokyo" },
  { city: "Sydney", zone: "Australia/Sydney" },
  { city: "Berlin", zone: "Europe/Berlin" },
  { city: "Paris", zone: "Europe/Paris" },
  { city: "Hong Kong", zone: "Asia/Hong_Kong" },
  { city: "Shanghai", zone: "Asia/Shanghai" },
  { city: "Kathmandu", zone: "Asia/Kathmandu" },
  { city: "Dhaka", zone: "Asia/Dhaka" },
  { city: "Karachi", zone: "Asia/Karachi" },
  { city: "Riyadh", zone: "Asia/Riyadh" },
  { city: "Johannesburg", zone: "Africa/Johannesburg" },
  { city: "São Paulo", zone: "America/Sao_Paulo" },
  { city: "Auckland", zone: "Pacific/Auckland" },
  { city: "UTC", zone: "UTC" },
];

/** A label for a zone: the city if we know one ("New York"), else the zone's last part. */
export const zoneLabel = (zone: string) => CITY_ZONES.find((c) => c.zone === zone)?.city ?? zone.split("/").pop()!.replace(/_/g, " ");

/**
 * Reads a timestamp: Unix seconds, milliseconds, microseconds or nanoseconds
 * (told apart by size), an ISO 8601 / RFC 2822 date string, or "now".
 */
export function parseInstant(text: string, now = Date.now()): { t: number; read: string } | null {
  const s = text.trim();
  if (!s) return null;
  if (/^now$/i.test(s)) return { t: now, read: "now" };
  if (/^-?\d+(\.\d+)?$/.test(s)) {
    const n = Number(s);
    const a = Math.abs(n);
    if (a < 1e11) return { t: n * 1000, read: "Unix seconds" };
    if (a < 1e14) return { t: n, read: "Unix milliseconds" };
    if (a < 1e17) return { t: n / 1000, read: "Unix microseconds" };
    return { t: n / 1e6, read: "Unix nanoseconds" };
  }
  const t = Date.parse(s);
  if (Number.isNaN(t)) return null;
  return { t, read: /[zZ]|[+-]\d{2}:?\d{2}$/.test(s) || /GMT|UTC/.test(s) ? "date with time zone" : /T|\d:\d/.test(s) ? "local date and time" : "date (local midnight)" };
}

const RTF = typeof Intl !== "undefined" ? new Intl.RelativeTimeFormat("en", { numeric: "auto" }) : null;

/** "3 days ago", "in 2 hours", "yesterday". */
export function relativeTime(t: number, now = Date.now()): string {
  const diff = (t - now) / 1000;
  const a = Math.abs(diff);
  const units: [number, Intl.RelativeTimeFormatUnit][] = [
    [60, "second"],
    [3600, "minute"],
    [86400, "hour"],
    [604800, "day"],
    [2629746, "week"],
    [31556952, "month"],
    [Infinity, "year"],
  ];
  const size: Record<string, number> = { second: 1, minute: 60, hour: 3600, day: 86400, week: 604800, month: 2629746, year: 31556952 };
  for (const [limit, unit] of units) if (a < limit) return RTF!.format(Math.round(diff / size[unit]), unit);
  return "";
}
