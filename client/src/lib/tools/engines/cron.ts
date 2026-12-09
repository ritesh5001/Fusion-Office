/**
 * Standard 5-field cron (minute hour day-of-month month day-of-week), as used
 * by crontab, Kubernetes CronJobs and GitHub Actions: lists, ranges, steps,
 * month and day names, and the @daily-style shortcuts. Explains a schedule in
 * English and lists the next run times. Pure (tests in tests/calcEngines.test.mts).
 */

export interface CronField {
  /** Every allowed value, sorted. */
  values: number[];
  /** True when the field is "*" (no restriction). */
  any: boolean;
  raw: string;
}

export interface Cron {
  minute: CronField;
  hour: CronField;
  dom: CronField;
  month: CronField;
  dow: CronField;
  source: string;
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const DAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
export const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
export const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export const MACROS: Record<string, string> = {
  "@yearly": "0 0 1 1 *",
  "@annually": "0 0 1 1 *",
  "@monthly": "0 0 1 * *",
  "@weekly": "0 0 * * 0",
  "@daily": "0 0 * * *",
  "@midnight": "0 0 * * *",
  "@hourly": "0 * * * *",
};

const SPECS: { name: string; min: number; max: number; names?: string[] }[] = [
  { name: "minute", min: 0, max: 59 },
  { name: "hour", min: 0, max: 23 },
  { name: "day of month", min: 1, max: 31 },
  { name: "month", min: 1, max: 12, names: MONTHS },
  { name: "day of week", min: 0, max: 7, names: DAYS },
];

export class CronError extends Error {}

function parseField(raw: string, i: number): CronField {
  const spec = SPECS[i];
  const word = (s: string) => {
    const lower = s.toLowerCase();
    const at = spec.names?.indexOf(lower) ?? -1;
    if (at >= 0) return at + (i === 3 ? 1 : 0);
    if (!/^\d+$/.test(s)) throw new CronError(`“${s}” isn't a valid ${spec.name}`);
    return Number(s);
  };
  const set = new Set<number>();
  for (const part of raw.split(",")) {
    if (!part) throw new CronError(`Empty item in the ${spec.name} field`);
    const [range, stepText] = part.split("/");
    const step = stepText === undefined ? 1 : Number(stepText);
    if (!Number.isInteger(step) || step < 1) throw new CronError(`Step “/${stepText}” in the ${spec.name} field must be a whole number of 1 or more`);
    let lo: number;
    let hi: number;
    if (range === "*" || range === "?") [lo, hi] = [spec.min, i === 4 ? 6 : spec.max];
    else if (range.includes("-")) {
      const [a, b] = range.split("-");
      [lo, hi] = [word(a), word(b)];
      if (lo > hi) throw new CronError(`Range ${range} in the ${spec.name} field goes backwards`);
    } else {
      lo = word(range);
      // "5/15" means from 5 to the end, every 15.
      hi = stepText !== undefined ? (i === 4 ? 6 : spec.max) : lo;
    }
    if (lo < spec.min || hi > spec.max) throw new CronError(`${spec.name[0].toUpperCase() + spec.name.slice(1)} must be ${spec.min}–${spec.max}${spec.names ? ` (or a name like ${spec.names[0].toUpperCase()})` : ""}`);
    for (let v = lo; v <= hi; v += step) set.add(i === 4 && v === 7 ? 0 : v);
  }
  return { values: [...set].sort((a, b) => a - b), any: raw === "*" || raw === "?", raw };
}

export function parseCron(source: string): Cron {
  const s = source.trim().replace(/\s+/g, " ");
  const expanded = MACROS[s.toLowerCase()] ?? s;
  if (s.toLowerCase() === "@reboot") throw new CronError("@reboot runs once when the machine starts; it has no schedule to show");
  const parts = expanded.split(" ");
  if (parts.length === 6) throw new CronError("That has 6 fields. Standard cron has 5 (no seconds); Quartz and some libraries add seconds first");
  if (parts.length !== 5) throw new CronError(`A cron expression has 5 fields (minute hour day month weekday); this has ${parts.length}`);
  const [minute, hour, dom, month, dow] = parts.map(parseField);
  return { minute, hour, dom, month, dow, source: s };
}

const pad = (n: number) => String(n).padStart(2, "0");
const ordinal = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? "th" : ["th", "st", "nd", "rd"][n % 10] ?? "th"}`;
const listWords = (xs: string[]) => (xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);

/** "every 15 minutes" style for a field that's a single step from its start. */
function stepOf(f: CronField): number | null {
  const m = /^(\*|\d+)\/(\d+)$/.exec(f.raw);
  return m ? Number(m[2]) : null;
}

function time12(h: number, m: number) {
  const ampm = h < 12 ? "AM" : "PM";
  return `${((h + 11) % 12) + 1}:${pad(m)} ${ampm}`;
}

/** Plain-English summary, e.g. "At 9:00 AM, Monday through Friday". */
export function describeCron(c: Cron): string {
  const parts: string[] = [];
  const minStep = stepOf(c.minute);
  const hourStep = stepOf(c.hour);

  if (c.minute.values.length === 1 && c.hour.values.length === 1) parts.push(`At ${time12(c.hour.values[0], c.minute.values[0])}`);
  else if (c.minute.values.length === 1 && c.hour.values.length <= 6 && !c.hour.any && !hourStep) parts.push(`At ${listWords(c.hour.values.map((h) => time12(h, c.minute.values[0])))}`);
  else {
    if (c.minute.any) parts.push("Every minute");
    else if (minStep && /^\*\//.test(c.minute.raw)) parts.push(`Every ${minStep} minutes`);
    else if (c.minute.values.length === 1) parts.push(c.minute.values[0] === 0 ? "At the start of the hour" : `At ${c.minute.values[0]} minutes past the hour`);
    else parts.push(`At minutes ${listWords(c.minute.values.map(String))}`);
    if (!c.hour.any) {
      if (hourStep && /^\*\//.test(c.hour.raw)) parts.push(`every ${hourStep} hours`);
      else if (/^\d+-\d+$/.test(c.hour.raw)) parts.push(`from ${time12(c.hour.values[0], 0)} to ${time12(c.hour.values[c.hour.values.length - 1], 59)}`);
      else parts.push(`during the hour${c.hour.values.length > 1 ? "s" : ""} starting ${listWords(c.hour.values.map((h) => time12(h, 0)))}`);
    }
  }

  const isRange = (raw: string) => /^(\d|[a-z]{3})-(\d|[a-z]{3})$/i.test(raw);
  const dayText = (vals: number[], raw: string) => (isRange(raw) ? `${DAY_NAMES[vals[0]]} through ${DAY_NAMES[vals[vals.length - 1]]}` : `on ${listWords(vals.map((d) => DAY_NAMES[d]))}`);
  if (!c.dom.any && !c.dow.any) parts.push(`on day ${listWords(c.dom.values.map(String))} of the month, or ${dayText(c.dow.values, c.dow.raw).replace(/^(?!on )/, "on ")}`);
  else if (!c.dom.any) parts.push(stepOf(c.dom) && /^\*\//.test(c.dom.raw) ? `every ${stepOf(c.dom)} days` : `on the ${listWords(c.dom.values.map(ordinal))} of the month`);
  else if (!c.dow.any) parts.push(dayText(c.dow.values, c.dow.raw));

  if (!c.month.any) parts.push(`in ${listWords(c.month.values.map((m) => MONTH_NAMES[m - 1]))}`);
  return parts.join(", ");
}

/**
 * The next `count` run times after `from` (exclusive), in the device's time
 * zone (where the schedule is being read). Day matching follows Vixie cron: if both day fields are restricted,
 * a day matches either one.
 */
export function nextRuns(c: Cron, from: Date, count = 10): Date[] {
  const out: Date[] = [];
  const d = new Date(from.getTime());
  d.setSeconds(0, 0);
  d.setMinutes(d.getMinutes() + 1);
  const dayOk = (x: Date) => {
    const domOk = c.dom.values.includes(x.getDate());
    const dowOk = c.dow.values.includes(x.getDay());
    if (!c.dom.any && !c.dow.any) return domOk || dowOk;
    return domOk && dowOk;
  };
  // Walk forward a field at a time; a year cap stops impossible dates (31 Feb).
  const limit = from.getTime() + 5 * 366 * 86_400_000;
  while (out.length < count && d.getTime() < limit) {
    if (!c.month.values.includes(d.getMonth() + 1)) {
      d.setMonth(d.getMonth() + 1, 1);
      d.setHours(0, 0, 0, 0);
      continue;
    }
    if (!dayOk(d)) {
      d.setDate(d.getDate() + 1);
      d.setHours(0, 0, 0, 0);
      continue;
    }
    if (!c.hour.values.includes(d.getHours())) {
      d.setHours(d.getHours() + 1, 0, 0, 0);
      continue;
    }
    if (!c.minute.values.includes(d.getMinutes())) {
      d.setMinutes(d.getMinutes() + 1, 0, 0);
      continue;
    }
    out.push(new Date(d.getTime()));
    d.setMinutes(d.getMinutes() + 1, 0, 0);
  }
  return out;
}

/** Builds a field from the builder's choices. */
export function buildField(mode: "every" | "step" | "list" | "range", o: { step?: number; start?: number; list?: number[]; from?: number; to?: number }): string {
  if (mode === "every") return "*";
  if (mode === "step") return `${o.start ? o.start : "*"}/${Math.max(1, o.step ?? 1)}`;
  if (mode === "range") return `${o.from ?? 0}-${o.to ?? 0}`;
  return o.list?.length ? [...new Set(o.list)].sort((a, b) => a - b).join(",") : "*";
}
