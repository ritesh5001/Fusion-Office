"use client";

/**
 * Dates, times, time zones, timestamps and cron. Anything that depends on
 * "now" or on the reader's time zone waits until the page has loaded, so the
 * static HTML never holds the build time.
 */
import { useState } from "react";
import * as D from "@/lib/tools/engines/date";
import { buildField, CronError, DAY_NAMES, describeCron, MONTH_NAMES, nextRuns, parseCron } from "@/lib/tools/engines/cron";
import type { ToolDef } from "@/lib/tools/registry";
import { Select } from "../controls";
import { CalcShell, NumberInput } from "../shells/CalcShell";
import { useHashState } from "../shells/hashState";
import { CopyButton, DataTable, KeyValues, Panel } from "../shells/parts";
import { cn } from "@/lib/cn";
import { calc, calcWidget, DateField, ResultView, TextBox, useNow, type Computed } from "./calcKit";

// ── Shared helpers ───────────────────────────────────────────────────────

const localZone = () => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
};
const zoneOf = (z: string) => (z === "local" ? localZone() : z);

/** Time-zone picker: popular cities first; every IANA zone once the page has loaded. */
function ZoneSelect({ label, value, onChange, hint }: { label: string; value: string; onChange: (v: string) => void; hint?: string }) {
  const mounted = useNow() !== null;
  const cities = D.CITY_ZONES.map((c) => ({ value: c.zone, label: c.zone === "UTC" ? "UTC" : `${c.city} (${c.zone})`, group: "Popular" }));
  const rest = mounted ? D.allZones().filter((z) => !D.CITY_ZONES.some((c) => c.zone === z)).map((z) => ({ value: z, label: z.replace(/_/g, " "), group: "All time zones" })) : [];
  return <Select label={label} hint={hint} value={value} onChange={onChange} options={[{ value: "local", label: "My time zone", group: "Popular" }, ...cities, ...rest]} />;
}

/** "2026-12-09T15:30:00+05:30" for an instant shown in a zone. */
function isoInZone(t: number, zone: string, ms = false) {
  const off = D.zoneOffset(t, zone);
  const wall = new Date(t + off * 60000).toISOString();
  const body = ms ? wall.slice(0, 23) : wall.slice(0, 19);
  if (off === 0) return `${body}Z`;
  const a = Math.abs(off);
  return `${body}${off < 0 ? "-" : "+"}${String(Math.floor(a / 60)).padStart(2, "0")}:${String(a % 60).padStart(2, "0")}`;
}

const MAX_T = 8.64e15;
const today = (now: number) => D.todayYmd(new Date(now));
/** A date field's value, or today when it's empty. */
function dateOr(text: string, now: number | null): D.Ymd | null | "wait" {
  if (!text.trim()) return now === null ? "wait" : today(now);
  return D.parseYmd(text);
}
const n0 = (n: number) => n.toLocaleString("en-IN");
const plural = (n: number, w: string) => `${n0(n)} ${w}${n === 1 ? "" : "s"}`;
const ymdLong = (v: D.Ymd) => D.longDate(v);

/** "9:30", "21:05:10", "9:30 pm", "9pm" → seconds since midnight. */
function parseClock(text: string): number | null {
  const m = /^\s*(\d{1,2})(?::(\d{2}))?(?::(\d{2}))?\s*([ap])?\.?\s*m?\.?\s*$/i.exec(text);
  if (!m) return null;
  let h = Number(m[1]);
  const mi = Number(m[2] ?? 0);
  const s = Number(m[3] ?? 0);
  if (mi > 59 || s > 59) return null;
  if (m[4]) {
    if (h < 1 || h > 12) return null;
    h = (h % 12) + (m[4].toLowerCase() === "p" ? 12 : 0);
  } else if (h > 24 || (h === 24 && (mi || s))) return null;
  if (m[2] === undefined && !m[4]) return null;
  return h * 3600 + mi * 60 + s;
}
function clock12(sec: number, seconds: boolean) {
  const day = 86400;
  const s = ((Math.round(sec) % day) + day) % day;
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = s % 60;
  const p = (n: number) => String(n).padStart(2, "0");
  const t24 = `${p(h)}:${p(m)}${seconds ? `:${p(ss)}` : ""}`;
  const t12 = `${((h + 11) % 12) + 1}:${p(m)}${seconds ? `:${p(ss)}` : ""} ${h < 12 ? "AM" : "PM"}`;
  return { t24, t12 };
}

/** Lines like "+1h 30m", "-45m", "2:20:00" → seconds each (null for unreadable lines). */
function durationLines(text: string) {
  return text
    .split(/\n/)
    .map((raw) => raw.trim())
    .filter(Boolean)
    .map((raw) => {
      const neg = /^[-−]/.test(raw);
      const body = raw.replace(/^[+\-−]\s*/, "");
      const sec = D.parseDuration(body);
      return { raw, sec: sec === null ? null : neg ? -sec : sec };
    });
}

// ── Timestamps ───────────────────────────────────────────────────────────

const timestamp = calc({
  defaults: { text: "1767225600", zone: "local" },
  fields: [
    { type: "text", k: "text", label: "Timestamp or date", mono: true, placeholder: "1767225600, 2026-01-01T00:00:00Z or now", hint: () => "Unix seconds, milliseconds, microseconds or nanoseconds (told apart by size), or any ISO 8601 / RFC 2822 date." },
    { type: "custom", render: (s, set) => <ZoneSelect label="Show in" value={String(s.zone)} onChange={(zone) => set({ zone })} /> },
  ],
  presets: [
    { label: "Now", value: { text: "now" } },
    { label: "Seconds", value: { text: "1767225600" } },
    { label: "Milliseconds", value: { text: "1767225600000" } },
    { label: "ISO 8601", value: { text: "2026-12-09T10:30:00+05:30" } },
    { label: "RFC 2822", value: { text: "Wed, 09 Dec 2026 05:00:00 GMT" } },
  ],
  compute: (s, ctx): Computed => {
    if (ctx.now === null) return { error: "Reading your clock…" };
    const p = D.parseInstant(s.text, ctx.now);
    if (!p) return { error: "Enter a Unix timestamp (like 1767225600) or a date (like 2026-01-01T09:00:00Z)." };
    if (!Number.isFinite(p.t) || Math.abs(p.t) > MAX_T) return { error: "That's outside the range a date can hold (about ±275,000 years)." };
    const zone = zoneOf(s.zone);
    const t = p.t;
    const off = D.zoneOffset(t, zone);
    const iso = new Date(t).toISOString();
    return {
      main: { label: `Read as ${p.read}`, value: D.formatInZone(t, zone, { second: "2-digit" }), hint: `${D.zoneLabel(zone)} · ${D.offsetLabel(off)} · ${D.relativeTime(t, ctx.now)}`, copy: D.formatInZone(t, zone, { second: "2-digit" }) },
      cards: [
        { label: "Unix seconds", value: n0(Math.floor(t / 1000)), copy: String(Math.floor(t / 1000)) },
        { label: "Unix milliseconds", value: n0(Math.round(t)), copy: String(Math.round(t)) },
      ],
      extra: (
        <KeyValues
          mono
          rows={[
            ["ISO 8601 (UTC)", <Copyable key="a" text={iso} />],
            [`ISO 8601 (${D.zoneLabel(zone)})`, <Copyable key="b" text={isoInZone(t, zone)} />],
            ["RFC 2822", <Copyable key="c" text={new Date(t).toUTCString()} />],
            ["UTC", <Copyable key="d" text={D.formatInZone(t, "UTC", { second: "2-digit" })} />],
          ]}
        />
      ),
      note: <p>Unix time counts seconds since 1 January 1970 00:00 UTC and ignores leap seconds. A 10-digit number is seconds; 13 digits is milliseconds (what JavaScript&apos;s Date.now() returns).</p>,
    };
  },
});

function Copyable({ text }: { text: string }) {
  return (
    <span className="inline-flex items-center gap-2">
      <span className="break-all">{text}</span>
      <CopyButton text={text} />
    </span>
  );
}

function UnixTimestamp() {
  const now = useNow(1000);
  const [s, set, reset] = useHashState({ date: "", time: "09:00", zone: "local", unit: "s" });
  let made: { t: number; err?: undefined } | { err: string; t?: undefined } = { err: "Pick a date." };
  if (now !== null) {
    const v = dateOr(s.date, now);
    const c = parseClock(s.time || "00:00");
    if (v === "wait") made = { err: "…" };
    else if (!v) made = { err: "That isn't a real date." };
    else if (c === null) made = { err: "Enter a time like 09:00 or 21:30:15." };
    else {
      const z = zoneOf(s.zone);
      const t = D.wallTimeToInstant(v, Math.floor(c / 3600), Math.floor((c % 3600) / 60), z) + (c % 60) * 1000;
      made = { t };
    }
  }
  const sec = now === null ? null : Math.floor(now / 1000);
  return (
    <CalcShell
      onReset={reset}
      inputs={
        <>
          <p className="text-[13px] font-medium text-fg">Date and time to Unix timestamp</p>
          <DateField label="Date (empty for today)" value={s.date} onChange={(date) => set({ date })} />
          <TextBox label="Time" value={s.time} onChange={(time) => set({ time })} mono placeholder="09:00 or 9:30 pm" />
          <ZoneSelect label="Time zone" value={s.zone} onChange={(zone) => set({ zone })} />
        </>
      }
      results={
        <div className="space-y-4">
          <div className="rounded-xl border border-accent/30 bg-accent/[0.06] px-4 py-3">
            <p className="text-[12.5px] font-medium text-fg-muted">Current Unix time (live)</p>
            <div className="mt-0.5 flex items-center justify-between gap-3">
              <p className="font-mono text-[30px] font-bold tabular-nums tracking-[-0.02em] text-fg" aria-live="off">
                {sec === null ? "··········" : sec}
              </p>
              <CopyButton text={() => String(Math.floor(Date.now() / 1000))} />
            </div>
            <p className="mt-1 font-mono text-[12.5px] text-fg-muted">{now === null ? " " : `${now} ms · ${new Date(now).toISOString()}`}</p>
          </div>
          {made.err !== undefined ? (
            <p className="text-[14px] text-fg-muted">{made.err}</p>
          ) : (
            <KeyValues
              mono
              rows={[
                ["Unix seconds", <Copyable key="s" text={String(Math.floor(made.t / 1000))} />],
                ["Milliseconds", <Copyable key="m" text={String(made.t)} />],
                ["ISO 8601 (UTC)", <Copyable key="i" text={new Date(made.t).toISOString()} />],
              ]}
            />
          )}
        </div>
      }
    >
      <Panel title="Handy timestamps">
        {now === null ? (
          <div className="h-24 animate-pulse rounded-lg bg-sunken motion-reduce:animate-none" />
        ) : (
          <DataTable
            rows={[
              ["Start of today (your time)", D.wallTimeToInstant(today(now), 0, 0, localZone())],
              ["Start of today (UTC)", D.toUtc(D.fromUtc(now))],
              ["1 hour from now", now + 3_600_000],
              ["24 hours from now", now + 86_400_000],
              ["7 days from now", now + 7 * 86_400_000],
              ["30 days from now", now + 30 * 86_400_000],
              ["1 January 1970 (the epoch)", 0],
              ["Year 2038 limit (32-bit)", 2_147_483_647_000],
            ] as [string, number][]}
            columns={[
              { label: "Moment", value: (r) => r[0] },
              { label: "Unix seconds", value: (r) => Math.floor(r[1] / 1000), align: "right" },
              { label: "Milliseconds", value: (r) => r[1], align: "right" },
            ]}
          />
        )}
      </Panel>
    </CalcShell>
  );
}

const isoFormatter = calc({
  defaults: { text: "2026-12-09T10:30:00+05:30", zone: "local" },
  fields: [
    { type: "text", k: "text", label: "Date and time", mono: true, placeholder: "2026-12-09 10:30, a Unix timestamp or now" },
    { type: "custom", render: (s, set) => <ZoneSelect label="Write it for" value={String(s.zone)} onChange={(zone) => set({ zone })} /> },
  ],
  presets: [
    { label: "Now", value: { text: "now" } },
    { label: "Unix seconds", value: { text: "1767225600" } },
    { label: "Date only", value: { text: "2026-12-09" } },
  ],
  compute: (s, ctx): Computed => {
    if (ctx.now === null) return { error: "Reading your clock…" };
    const p = D.parseInstant(s.text, ctx.now);
    if (!p || Math.abs(p.t) > MAX_T) return { error: "Enter a date like 2026-12-09T10:30:00+05:30, 2026-12-09 or a Unix timestamp." };
    const t = p.t;
    const zone = zoneOf(s.zone);
    const off = D.zoneOffset(t, zone);
    const wall = D.fromUtc(t + off * 60000);
    const wk = D.isoWeek(wall);
    const doy = D.dayOfYear(wall);
    const rows: [string, string][] = [
      ["ISO 8601, UTC", new Date(t).toISOString()],
      ["ISO 8601, with offset", isoInZone(t, zone)],
      ["ISO 8601, with milliseconds", isoInZone(t, zone, true)],
      ["Date only", D.ymdString(wall)],
      ["Basic format", isoInZone(t, zone).replace(/[-:]/g, "")],
      ["Week date", `${wk.year}-W${String(wk.week).padStart(2, "0")}-${wk.weekday}`],
      ["Ordinal date", `${wall.y}-${String(doy).padStart(3, "0")}`],
      ["RFC 2822 / HTTP date", new Date(t).toUTCString()],
      ["RFC 3339", isoInZone(t, zone).replace("T", " ")],
      ["Unix seconds", String(Math.floor(t / 1000))],
      ["Unix milliseconds", String(Math.round(t))],
      ["Readable", D.formatInZone(t, zone, { second: "2-digit", weekday: "long", month: "long" })],
    ];
    return {
      main: { label: `ISO 8601 for ${D.zoneLabel(zone)}`, value: <span className="break-all font-mono text-[22px]">{isoInZone(t, zone)}</span>, copy: isoInZone(t, zone), hint: `Read as ${p.read}` },
      below: (
        <Panel title="Every format">
          <DataTable rows={rows} columns={[{ label: "Format", value: (r) => r[0] }, { label: "Value", value: (r) => r[1], render: (r) => <Copyable text={r[1]} /> }]} initialRows={20} />
        </Panel>
      ),
      note: <p>ISO 8601 writes the biggest unit first (year-month-day, then time), so it sorts correctly as text. The offset (+05:30) says how far the local clock is from UTC; &ldquo;Z&rdquo; means UTC itself.</p>,
    };
  },
});

const relative = calc({
  defaults: { when: "2026-12-25T09:00", ref: "" },
  fields: [
    { type: "date", k: "when", label: "Date and time", time: true },
    { type: "date", k: "ref", label: "Compared with (empty for now)", time: true },
  ],
  compute: (s, ctx): Computed => {
    if (ctx.now === null) return { error: "Reading your clock…" };
    const t = Date.parse(s.when);
    if (Number.isNaN(t)) return { error: "Pick a date and time." };
    const base = s.ref ? Date.parse(s.ref) : ctx.now;
    if (Number.isNaN(base)) return { error: "The comparison date isn't valid." };
    const diff = (t - base) / 1000;
    const exact = D.formatDuration(Math.abs(Math.round(diff / 60) * 60));
    const styles = (["long", "short", "narrow"] as const).map((style) => new Intl.RelativeTimeFormat("en", { numeric: "always", style }));
    const rel = D.relativeTime(t, base);
    const unitFor = (a: number): [number, Intl.RelativeTimeFormatUnit] => (a < 60 ? [1, "second"] : a < 3600 ? [60, "minute"] : a < 86400 ? [3600, "hour"] : a < 604800 ? [86400, "day"] : a < 2629746 ? [604800, "week"] : a < 31556952 ? [2629746, "month"] : [31556952, "year"]);
    const [size, unit] = unitFor(Math.abs(diff));
    return {
      main: { label: diff >= 0 ? "That's" : "That was", value: rel, copy: rel },
      cards: [
        { label: "Exact gap", value: exact },
        { label: "In seconds", value: n0(Math.round(diff)) },
      ],
      rows: [
        ["Long", styles[0].format(Math.round(diff / size), unit)],
        ["Short", styles[1].format(Math.round(diff / size), unit)],
        ["Narrow", styles[2].format(Math.round(diff / size), unit)],
        ["Days", n0(Math.round((diff / 86400) * 10) / 10)],
      ],
      note: <p>Rounded to the nearest whole unit, the way apps show &ldquo;posted 3 days ago&rdquo;. In JavaScript: new Intl.RelativeTimeFormat(&quot;en&quot;, {"{ numeric: \"auto\" }"}).format(-3, &quot;day&quot;).</p>,
    };
  },
});

// ── Cron ─────────────────────────────────────────────────────────────────

function runsList(expr: string, now: number | null, count = 10) {
  if (now === null) return <div className="h-24 animate-pulse rounded-lg bg-sunken motion-reduce:animate-none" />;
  const c = parseCron(expr);
  const runs = nextRuns(c, new Date(now), count);
  if (!runs.length) return <p className="text-[14px] text-fg-muted">This schedule never runs (for example, 30 February).</p>;
  const f = new Intl.DateTimeFormat("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  return (
    <ol className="space-y-1.5 text-[13.5px] tabular-nums">
      {runs.map((d, i) => (
        <li key={d.getTime()} className="flex justify-between gap-3 rounded-md bg-sunken px-3 py-1.5">
          <span className="text-fg">
            <span className="mr-2 text-fg-subtle">{i + 1}.</span>
            {f.format(d)}
          </span>
          <span className="text-fg-muted">{D.relativeTime(d.getTime(), now)}</span>
        </li>
      ))}
    </ol>
  );
}

const cronHelper = calc({
  defaults: { expr: "0 9 * * 1-5" },
  fields: [{ type: "text", k: "expr", label: "Cron expression", mono: true, placeholder: "*/15 * * * *", hint: () => "Five fields: minute, hour, day of month, month, day of week. @daily-style shortcuts work too." }],
  presets: [
    { label: "Every 15 min", value: { expr: "*/15 * * * *" } },
    { label: "Weekdays 9 AM", value: { expr: "0 9 * * 1-5" } },
    { label: "Midnight daily", value: { expr: "@daily" } },
    { label: "1st of month", value: { expr: "0 0 1 * *" } },
    { label: "Sundays 2:30", value: { expr: "30 2 * * SUN" } },
    { label: "Quarterly", value: { expr: "0 6 1 1,4,7,10 *" } },
  ],
  presetLabel: "Common schedules",
  compute: (s, ctx): Computed => {
    if (!s.expr.trim()) return { error: "Enter a cron expression, like 0 9 * * 1-5." };
    let c;
    try {
      c = parseCron(s.expr);
    } catch (e) {
      return { error: e instanceof CronError ? `${e.message}.` : "That isn't a valid cron expression." };
    }
    const names = ["Minute", "Hour", "Day of month", "Month", "Day of week"];
    const fields = [c.minute, c.hour, c.dom, c.month, c.dow];
    const show = (i: number) => {
      const f = fields[i];
      if (f.any) return "any";
      if (i === 3) return f.values.map((m) => MONTH_NAMES[m - 1].slice(0, 3)).join(", ");
      if (i === 4) return f.values.map((d) => DAY_NAMES[d].slice(0, 3)).join(", ");
      return f.values.length > 12 ? `${f.values.slice(0, 12).join(", ")} … (${f.values.length} values)` : f.values.join(", ");
    };
    return {
      main: { label: "Runs", value: <span className="text-[20px] leading-snug">{describeCron(c)}</span> },
      extra: <KeyValues rows={names.map((n, i) => [`${n} · ${fields[i].raw}`, show(i)])} />,
      below: <Panel title="Next 10 runs (your time zone)">{runsList(s.expr, ctx.now)}</Panel>,
      note: (
        <p>
          When both day fields are set (not *), standard cron runs on days that match <em>either</em> one. Servers usually run cron in UTC; GitHub Actions always does, so convert the hour if you&apos;re elsewhere.
        </p>
      ),
    };
  },
});

type Mode = "every" | "step" | "list" | "range";
const PARTS = [
  { k: "mi", name: "Minute", min: 0, max: 59, step: 15 },
  { k: "h", name: "Hour", min: 0, max: 23, step: 2 },
  { k: "dm", name: "Day of month", min: 1, max: 31, step: 2 },
  { k: "mo", name: "Month", min: 1, max: 12, step: 3 },
  { k: "dw", name: "Day of week", min: 0, max: 6, step: 2 },
] as const;
const BUILDER_DEFAULTS = {
  miMode: "list", miStep: 15, miList: "0", miFrom: 0, miTo: 30,
  hMode: "list", hStep: 2, hList: "9", hFrom: 9, hTo: 17,
  dmMode: "every", dmStep: 2, dmList: "1", dmFrom: 1, dmTo: 15,
  moMode: "every", moStep: 3, moList: "1", moFrom: 1, moTo: 6,
  dwMode: "range", dwStep: 2, dwList: "1", dwFrom: 1, dwTo: 5,
};
type BuilderState = typeof BUILDER_DEFAULTS;

function ChipPicker({ labels, offset, value, onChange }: { labels: string[]; offset: number; value: number[]; onChange: (v: number[]) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {labels.map((l, i) => {
        const v = i + offset;
        const on = value.includes(v);
        return (
          <button key={l} type="button" aria-pressed={on} onClick={() => onChange(on ? value.filter((x) => x !== v) : [...value, v])} className={cn("rounded-md px-2 py-1 text-[12.5px] ring-1", on ? "bg-brand-500/15 text-brand-300 ring-brand-500" : "bg-sunken text-fg ring-line-strong")}>
            {l}
          </button>
        );
      })}
    </div>
  );
}

const listNums = (text: string) => text.split(/[\s,]+/).filter(Boolean).map(Number).filter((n) => Number.isInteger(n));

function CronBuilder() {
  const [s, set, reset] = useHashState(BUILDER_DEFAULTS);
  const now = useNow();
  const g = (k: string) => (s as Record<string, string | number>)[k];
  const fieldOf = (p: (typeof PARTS)[number]) => buildField(g(`${p.k}Mode`) as Mode, { step: Number(g(`${p.k}Step`)), list: listNums(String(g(`${p.k}List`))), from: Number(g(`${p.k}From`)), to: Number(g(`${p.k}To`)) });
  const expr = PARTS.map(fieldOf).join(" ");
  let error: string | null = null;
  let text = "";
  try {
    text = describeCron(parseCron(expr));
  } catch (e) {
    error = e instanceof CronError ? `${e.message}.` : "Those choices don't make a valid schedule.";
  }
  const preset = (p: Partial<BuilderState>) => set({ ...BUILDER_DEFAULTS, ...p });
  return (
    <CalcShell
      onReset={reset}
      inputs={
        <>
          <div className="flex flex-wrap gap-1.5">
            {[
              ["Every 5 min", { miMode: "step", miStep: 5, hMode: "every", dwMode: "every" }],
              ["Hourly", { hMode: "every", dwMode: "every" }],
              ["Daily 9 AM", { dwMode: "every" }],
              ["Weekdays 9 AM", {}],
              ["Mondays 8 AM", { hList: "8", dwMode: "list", dwList: "1" }],
              ["Monthly", { hList: "0", dmMode: "list", dmList: "1", dwMode: "every" }],
            ].map(([label, p]) => (
              <button key={label as string} type="button" onClick={() => preset(p as Partial<BuilderState>)} className="btn btn-ghost btn-sm">
                {label as string}
              </button>
            ))}
          </div>
          {PARTS.map((p) => {
            const mode = g(`${p.k}Mode`) as Mode;
            const patch = (key: string, v: string | number) => set({ [`${p.k}${key}`]: v } as Partial<BuilderState>);
            return (
              <fieldset key={p.k} className="space-y-2 rounded-lg border border-line p-3">
                <Select
                  label={p.name}
                  value={mode}
                  onChange={(v) => patch("Mode", v)}
                  options={[
                    { value: "every", label: `Every ${p.name.toLowerCase()}` },
                    { value: "step", label: `Every N ${p.k === "dw" ? "days" : p.name.toLowerCase() + "s"}` },
                    { value: "list", label: "Specific values" },
                    { value: "range", label: "A range" },
                  ]}
                />
                {mode === "step" && <NumberInput label="Every" value={Number(g(`${p.k}Step`))} onChange={(v) => patch("Step", Math.max(1, Math.round(v)))} min={1} decimals={0} slider={false} />}
                {mode === "list" && (p.k === "dw" || p.k === "mo") && (
                  <ChipPicker
                    labels={p.k === "dw" ? DAY_NAMES.map((d) => d.slice(0, 3)) : MONTH_NAMES.map((m) => m.slice(0, 3))}
                    offset={p.min}
                    value={listNums(String(g(`${p.k}List`)))}
                    onChange={(v) => patch("List", v.sort((a, b) => a - b).join(","))}
                  />
                )}
                {mode === "list" && p.k !== "dw" && p.k !== "mo" && <TextBox label={`Values (${p.min}–${p.max}, comma separated)`} value={String(g(`${p.k}List`))} onChange={(v) => patch("List", v)} mono />}
                {mode === "range" && (
                  <div className="grid grid-cols-2 gap-3">
                    {(["From", "To"] as const).map((x) =>
                      p.k === "dw" ? (
                        <Select key={x} label={x} value={String(g(`${p.k}${x}`))} onChange={(v) => patch(x, Number(v))} options={DAY_NAMES.map((d, i) => ({ value: String(i), label: d }))} />
                      ) : (
                        <NumberInput key={x} label={x} value={Number(g(`${p.k}${x}`))} onChange={(v) => patch(x, Math.round(v))} min={p.min} decimals={0} slider={false} />
                      ),
                    )}
                  </div>
                )}
              </fieldset>
            );
          })}
        </>
      }
      results={
        <div className="space-y-4">
          <div className="rounded-xl border border-accent/30 bg-accent/[0.06] px-4 py-3">
            <p className="text-[12.5px] font-medium text-fg-muted">Cron expression</p>
            <div className="mt-1 flex items-center justify-between gap-3">
              <code className="break-all font-mono text-[26px] font-bold text-fg">{expr}</code>
              <CopyButton text={expr} />
            </div>
          </div>
          {error ? <p className="text-[14px] text-fg-muted">{error}</p> : <p className="text-[16px] leading-snug text-fg">{text}</p>}
          <div className="grid grid-cols-5 gap-1 text-center font-mono text-[11.5px] text-fg-muted">
            {PARTS.map((p, i) => (
              <div key={p.k} className="rounded bg-sunken px-1 py-1.5">
                <div className="truncate text-[13px] text-fg">{expr.split(" ")[i]}</div>
                <div className="truncate font-sans">{p.name}</div>
              </div>
            ))}
          </div>
        </div>
      }
    >
      {!error && <Panel title="Next 10 runs (your time zone)">{runsList(expr, now)}</Panel>}
    </CalcShell>
  );
}

// ── Time arithmetic ──────────────────────────────────────────────────────

const timeCalc = calc({
  defaults: { mode: "add", start: "09:00", ops: "+ 2h 30m\n+ 45m\n- 15m", end: "17:30" },
  fields: [
    { type: "choice", k: "mode", label: "Work out", options: [{ value: "add", label: "Add / subtract time" }, { value: "between", label: "Time between two times" }] },
    { type: "text", k: "start", label: "Start time", mono: true, placeholder: "09:00 or 9:30 pm" },
    { type: "text", k: "ops", label: "Add or subtract (one a line)", rows: 4, mono: true, show: (s) => s.mode === "add", hint: () => "Like + 1h 30m, - 45m, + 2:15 or + 90 min." },
    { type: "text", k: "end", label: "End time", mono: true, show: (s) => s.mode === "between" },
  ],
  presets: [
    { label: "Shift + break", value: { mode: "add", start: "09:00", ops: "+ 8h\n+ 30m" } },
    { label: "Night shift", value: { mode: "between", start: "22:00", end: "06:30" } },
    { label: "Cooking", value: { mode: "add", start: "6:15 pm", ops: "+ 1h 20m" } },
  ],
  compute: (s): Computed => {
    const start = parseClock(s.start);
    if (start === null) return { error: "Enter the start time like 09:00, 21:30 or 9:30 pm." };
    const hasSec = /:\d{2}:\d{2}/.test(s.start + s.end);
    if (s.mode === "between") {
      const end = parseClock(s.end);
      if (end === null) return { error: "Enter the end time like 17:30 or 5:30 pm." };
      let gap = end - start;
      const overnight = gap < 0;
      if (overnight) gap += 86400;
      return {
        main: { label: overnight ? "Time between (past midnight)" : "Time between", value: D.formatDuration(gap), copy: D.clockDuration(gap) },
        cards: [
          { label: "In hours", value: `${Number.parseFloat((gap / 3600).toFixed(4))} h` },
          { label: "In minutes", value: n0(Math.round(gap / 60)) },
        ],
        rows: [
          ["As a clock", D.clockDuration(gap)],
          ["From", `${clock12(start, hasSec).t24} (${clock12(start, hasSec).t12})`],
          ["To", `${clock12(end, hasSec).t24} (${clock12(end, hasSec).t12})${overnight ? ", next day" : ""}`],
        ],
      };
    }
    const lines = durationLines(s.ops);
    const bad = lines.find((l) => l.sec === null);
    if (bad) return { error: `“${bad.raw}” isn't a duration. Try + 1h 30m, - 45m or + 2:15.` };
    const total = lines.reduce((a, l) => a + (l.sec ?? 0), 0);
    const end = start + total;
    const days = Math.floor(end / 86400);
    const c = clock12(end, hasSec || lines.some((l) => (l.sec ?? 0) % 60 !== 0));
    return {
      main: { label: days === 0 ? "Ends at" : days > 0 ? `Ends at (${plural(days, "day")} later)` : `Ends at (${plural(-days, "day")} earlier)`, value: c.t24, hint: c.t12, copy: c.t24 },
      cards: [
        { label: "Total change", value: (total < 0 ? "− " : "+ ") + D.formatDuration(Math.abs(total)) },
        { label: "In hours", value: `${Number.parseFloat((total / 3600).toFixed(4))} h` },
      ],
      rows: lines.map((l) => [l.raw, (l.sec! < 0 ? "− " : "+ ") + D.formatDuration(Math.abs(l.sec!))]),
    };
  },
});

const durationCalc = calc({
  defaults: { text: "1h 30m\n2:20:00\n45 min\n- 10m" },
  fields: [{ type: "text", k: "text", label: "Durations (one a line)", rows: 7, mono: true, hint: () => "Mix formats: 1h 30m, 2:20:00, 45:10 (min:sec), 90 min, 1.5h, 2 days, PT1H30M. Start a line with - to subtract." }],
  presets: [
    { label: "Video clips", value: { text: "4:32\n12:05\n7:48\n1:02:10" } },
    { label: "Timesheet", value: { text: "7h 45m\n8h 10m\n6h 55m\n8h\n7h 30m" } },
    { label: "ISO 8601", value: { text: "PT1H30M\nP1DT2H\nPT45S" } },
  ],
  compute: (s): Computed => {
    const lines = durationLines(s.text);
    if (!lines.length) return { error: "Enter some durations, one a line." };
    const bad = lines.find((l) => l.sec === null);
    if (bad) return { error: `“${bad.raw}” isn't a duration I can read. Try 1h 30m, 2:20:00 or PT1H30M.` };
    const total = lines.reduce((a, l) => a + (l.sec ?? 0), 0);
    const avg = total / lines.length;
    return {
      main: { label: `Total of ${plural(lines.length, "duration")}`, value: D.formatDuration(total), copy: D.clockDuration(total) },
      cards: [
        { label: "As a clock (h:mm:ss)", value: D.clockDuration(total), copy: D.clockDuration(total) },
        { label: "ISO 8601", value: D.isoDuration(total), copy: D.isoDuration(total) },
      ],
      rows: [
        ["Total hours", `${Number.parseFloat((total / 3600).toFixed(4))}`],
        ["Total minutes", `${Number.parseFloat((total / 60).toFixed(2))}`],
        ["Total seconds", n0(Math.round(total))],
        ["Average", D.formatDuration(avg)],
      ],
      below: (
        <Panel title="Each line">
          <DataTable rows={lines} columns={[{ label: "You wrote", value: (l) => l.raw }, { label: "Read as", value: (l) => D.formatDuration(l.sec!) }, { label: "Seconds", value: (l) => l.sec!, align: "right" }]} initialRows={20} />
        </Panel>
      ),
    };
  },
});

// ── Calendar dates ───────────────────────────────────────────────────────

const dateDifference = calc({
  defaults: { from: "2026-01-01", to: "", inclusive: false },
  fields: [
    { type: "row", fields: [{ type: "date", k: "from", label: "Start date" }, { type: "date", k: "to", label: "End date (empty for today)" }] },
    { type: "toggle", k: "inclusive", label: "Count the end date too", hint: "Adds one day, as for a stay or a project that includes both days." },
  ],
  compute: (s, ctx): Computed => {
    const a = dateOr(s.from, ctx.now);
    const b = dateOr(s.to, ctx.now);
    if (a === "wait" || b === "wait") return { error: "Working out today's date…" };
    if (!a || !b) return { error: "Pick two dates." };
    const end = s.inclusive ? D.addDays(D.toUtc(a) <= D.toUtc(b) ? b : a, 1) : D.toUtc(a) <= D.toUtc(b) ? b : a;
    const start = D.toUtc(a) <= D.toUtc(b) ? a : b;
    const d = D.dateDiff(start, end);
    const wd = D.workingDays(start, end, { weekend: "sat-sun", holidays: new Set(), national: false, inclusive: false });
    const ymd = [d.years && plural(d.years, "year"), d.months && plural(d.months, "month"), plural(d.days, "day")].filter(Boolean).join(", ");
    return {
      main: { label: D.toUtc(a) > D.toUtc(b) ? "Between (the start is after the end)" : "Between the dates", value: plural(d.totalDays, "day"), hint: ymd },
      cards: [
        { label: "Weeks", value: `${plural(d.weeks, "week")}${d.weekDays ? `, ${plural(d.weekDays, "day")}` : ""}` },
        { label: "Weekdays (Mon–Fri)", value: wd ? n0(wd.work) : "—" },
      ],
      rows: [
        ["Years, months, days", ymd],
        ["Total months", `${n0(d.totalMonths)} (and ${plural(d.days, "day")})`],
        ["Hours", n0(d.totalDays * 24)],
        ["Minutes", n0(d.totalDays * 1440)],
        ["From", ymdLong(start)],
        ["To", ymdLong(s.inclusive ? D.addDays(end, -1) : end)],
      ],
      note: <p>Months are counted on the calendar, so 31 January to 28 February is one month. Hours assume 24-hour days; a daylight-saving change makes one day 23 or 25 hours.</p>,
    };
  },
});

const WEEKENDS = [
  { value: "sat-sun", label: "Sat + Sun" },
  { value: "sun", label: "Sunday only" },
  { value: "fri-sat", label: "Fri + Sat" },
  { value: "none", label: "None" },
];

const workingDaysCalc = calc({
  defaults: { from: "2026-12-01", to: "2026-12-31", weekend: "sat-sun", national: false, holidays: "2026-12-25", inclusive: true },
  fields: [
    { type: "row", fields: [{ type: "date", k: "from", label: "Start date" }, { type: "date", k: "to", label: "End date" }] },
    { type: "choice", k: "weekend", label: "Weekend", options: WEEKENDS },
    { type: "text", k: "holidays", label: "Holidays to skip", rows: 3, mono: true, placeholder: "2026-12-25, 2027-01-01", hint: () => "YYYY-MM-DD dates, separated by commas or new lines." },
    { type: "toggle", k: "national", label: "Skip India's national holidays", hint: "26 January, 15 August and 2 October, every year." },
    { type: "toggle", k: "inclusive", label: "Count the start date", hint: "On: Monday to Friday is 5 days." },
  ],
  compute: (s): Computed => {
    const a = D.parseYmd(s.from);
    const b = D.parseYmd(s.to);
    if (!a || !b) return { error: "Pick a start and an end date." };
    const h = D.parseHolidays(s.holidays);
    if (h.bad.length) return { error: `“${h.bad[0]}” isn't a date. Write holidays as YYYY-MM-DD.` };
    const r = D.workingDays(a, b, { weekend: s.weekend as D.Weekend, holidays: h.dates, national: s.national, inclusive: s.inclusive });
    if (!r) return { error: "That range is too long (over 200 years)." };
    return {
      main: { label: "Working days", value: n0(r.work), hint: `${plural(r.calendarDays, "calendar day")} counted` },
      cards: [
        { label: "Weekend days", value: n0(r.weekendDays) },
        { label: "Holidays on working days", value: n0(r.holidays.length) },
      ],
      rows: [
        ["Hours at 8 a day", n0(r.work * 8)],
        ["Working weeks (5 days)", Number.parseFloat((r.work / 5).toFixed(2)).toString()],
        ...(r.holidays.length ? [["Holidays skipped", r.holidays.slice(0, 8).map((x) => ymdLong(D.parseYmd(x)!)).join("; ") + (r.holidays.length > 8 ? "…" : "")] as [string, string]] : []),
      ],
      note: <p>A holiday that falls on a weekend isn&apos;t counted twice. For state or company holidays, list them in the box above.</p>,
    };
  },
});

const addDaysCalc = calc({
  defaults: { from: "", n: 30, unit: "days", dir: "add", weekend: "sat-sun", holidays: "" },
  fields: [
    { type: "date", k: "from", label: "Start date (empty for today)" },
    { type: "choice", k: "dir", label: "Direction", options: [{ value: "add", label: "Add (after)" }, { value: "sub", label: "Subtract (before)" }] },
    { type: "row", fields: [{ k: "n", label: "Amount", min: 0, decimals: 0, slider: false }, { type: "choice", k: "unit", label: "Unit", select: true, options: [{ value: "days", label: "Days" }, { value: "working", label: "Working days" }, { value: "weeks", label: "Weeks" }, { value: "months", label: "Months" }, { value: "years", label: "Years" }] }] },
    { type: "choice", k: "weekend", label: "Weekend", options: WEEKENDS.slice(0, 3), show: (s) => s.unit === "working" },
    { type: "text", k: "holidays", label: "Holidays to skip", mono: true, placeholder: "2026-12-25, 2027-01-01", show: (s) => s.unit === "working" },
  ],
  presets: [
    { label: "+30 days", value: { n: 30, unit: "days", dir: "add" } },
    { label: "+90 days", value: { n: 90, unit: "days", dir: "add" } },
    { label: "+10 working days", value: { n: 10, unit: "working", dir: "add" } },
    { label: "+6 months", value: { n: 6, unit: "months", dir: "add" } },
    { label: "−1 year", value: { n: 1, unit: "years", dir: "sub" } },
  ],
  compute: (s, ctx): Computed => {
    const v = dateOr(s.from, ctx.now);
    if (v === "wait") return { error: "Working out today's date…" };
    if (!v) return { error: "Pick a start date." };
    const n = Math.round(s.n) * (s.dir === "sub" ? -1 : 1);
    if (Math.abs(n) > 100000) return { error: "Keep it under 100,000." };
    const h = D.parseHolidays(s.holidays);
    if (s.unit === "working" && h.bad.length) return { error: `“${h.bad[0]}” isn't a date. Write holidays as YYYY-MM-DD.` };
    const out =
      s.unit === "days" ? D.addDays(v, n)
      : s.unit === "weeks" ? D.addDays(v, n * 7)
      : s.unit === "months" ? D.addMonths(v, n)
      : s.unit === "years" ? D.addMonths(v, n * 12)
      : D.addWorkingDays(v, n, { weekend: s.weekend as D.Weekend, holidays: h.dates, national: false });
    const span = Math.round((D.toUtc(out) - D.toUtc(v)) / 86_400_000);
    const wk = D.isoWeek(out);
    return {
      main: { label: `${Math.abs(n)} ${s.unit === "working" ? "working days" : s.unit} ${n < 0 ? "before" : "after"} ${D.ymdString(v)}`, value: ymdLong(out), copy: D.ymdString(out) },
      cards: [
        { label: "Calendar days apart", value: n0(Math.abs(span)) },
        { label: "ISO week", value: `Week ${wk.week}, ${wk.year}` },
      ],
      rows: [
        ["As YYYY-MM-DD", D.ymdString(out)],
        ["As DD/MM/YYYY", `${String(out.d).padStart(2, "0")}/${String(out.m).padStart(2, "0")}/${out.y}`],
        ["Day of the year", String(D.dayOfYear(out))],
      ],
      note: s.unit === "months" || s.unit === "years" ? <p>Adding months keeps the day of the month where it can; 31 January plus one month is the last day of February.</p> : undefined,
    };
  },
});

const weekNumber = calc({
  defaults: { date: "", year: 2027, week: 1 },
  fields: [
    { type: "date", k: "date", label: "Date (empty for today)" },
    { type: "row", fields: [{ k: "year", label: "Or look up a week: year", decimals: 0, slider: false }, { k: "week", label: "Week", min: 1, decimals: 0, slider: false }] },
  ],
  compute: (s, ctx): Computed => {
    const v = dateOr(s.date, ctx.now);
    if (v === "wait") return { error: "Working out today's date…" };
    if (!v) return { error: "Pick a date." };
    const w = D.isoWeek(v);
    const [mon, sun] = D.isoWeekRange(w.year, w.week);
    const weeks = D.isoWeeksInYear(w.year);
    const y = Math.round(s.year);
    const wk = Math.round(s.week);
    const maxW = y >= 1 && y <= 9999 ? D.isoWeeksInYear(y) : 0;
    const look = maxW && wk >= 1 && wk <= maxW ? D.isoWeekRange(y, wk) : null;
    const short = (x: D.Ymd) => new Intl.DateTimeFormat("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(D.toUtc(x)));
    return {
      main: { label: `ISO week for ${D.ymdString(v)}`, value: `Week ${w.week}`, hint: `${w.year}-W${String(w.week).padStart(2, "0")}-${w.weekday} · ${short(mon)} to ${short(sun)}`, copy: `${w.year}-W${String(w.week).padStart(2, "0")}` },
      cards: [
        { label: "Day of the year", value: `${D.dayOfYear(v)} of ${D.isLeap(v.y) ? 366 : 365}` },
        { label: `Weeks in ${w.year}`, value: String(weeks) },
      ],
      rows: [
        ["Weekday", DAY_NAMES[D.weekday(v)]],
        ["Quarter", `Q${Math.ceil(v.m / 3)}`],
        ["Leap year", D.isLeap(v.y) ? "Yes" : "No"],
        [`Week ${wk} of ${y}`, look ? `${short(look[0])} to ${short(look[1])}` : maxW ? `${y} has ${maxW} weeks` : "Enter a year from 1 to 9999"],
      ],
      note: <p>ISO 8601 weeks start on Monday, and week 1 is the week with the year&apos;s first Thursday. So 1 January can be in week 52 or 53 of the year before. US calendars that start weeks on Sunday can give a different number.</p>,
    };
  },
});

// ── Time zones ───────────────────────────────────────────────────────────

const DEFAULT_ZONES = "Asia/Kolkata, Europe/London, America/New_York, America/Los_Angeles, Asia/Singapore, Australia/Sydney";
const validZone = (z: string) => {
  try {
    new Intl.DateTimeFormat("en", { timeZone: z });
    return true;
  } catch {
    return false;
  }
};
const zoneList = (text: string) => text.split(/[\s,]+/).filter(Boolean);

function ZoneAdder({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [pick, setPick] = useState("Europe/Berlin");
  const list = zoneList(value);
  return (
    <div className="space-y-2">
      <div className="flex items-end gap-2">
        <div className="flex-1">
          <ZoneSelect label="Add a time zone" value={pick} onChange={setPick} />
        </div>
        <button type="button" className="btn btn-ghost btn-sm mb-0.5" onClick={() => !list.includes(pick) && onChange([...list, pick].join(", "))}>
          Add
        </button>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {list.map((z) => (
          <button key={z} type="button" onClick={() => onChange(list.filter((x) => x !== z).join(", "))} className="rounded-md bg-sunken px-2 py-1 text-[12.5px] text-fg ring-1 ring-line-strong hover:ring-brand-500" aria-label={`Remove ${D.zoneLabel(z)}`}>
            {z === "local" ? "My time zone" : D.zoneLabel(z)} <span aria-hidden="true">×</span>
          </button>
        ))}
      </div>
    </div>
  );
}

function ZoneTable({ t, zones, now, base }: { t: number; zones: string[]; now: number; base: string }) {
  const baseOff = D.zoneOffset(t, base);
  const baseDay = D.fromUtc(t + baseOff * 60000);
  return (
    <ul className="divide-y divide-line">
      {zones.map((z0) => {
        const z = zoneOf(z0);
        if (!validZone(z)) return null;
        const off = D.zoneOffset(t, z);
        const wall = D.fromUtc(t + off * 60000);
        const dayShift = Math.round((D.toUtc(wall) - D.toUtc(baseDay)) / 86_400_000);
        const hour = new Date(t + off * 60000).getUTCHours();
        const working = hour >= 9 && hour < 18;
        const diff = (off - baseOff) / 60;
        return (
          <li key={z0} className="flex items-center justify-between gap-3 py-2.5">
            <div className="min-w-0">
              <p className="truncate text-[14px] font-medium text-fg">{z0 === "local" ? `My time zone (${D.zoneLabel(z)})` : D.zoneLabel(z)}</p>
              <p className="text-[12px] text-fg-muted">
                {D.offsetLabel(off)}
                {diff ? ` · ${diff > 0 ? "+" : "−"}${Math.abs(diff)} h` : ""}
                {working ? " · working hours" : hour >= 22 || hour < 7 ? " · night" : ""}
              </p>
            </div>
            <div className="text-right">
              <p className="font-mono text-[20px] font-semibold tabular-nums text-fg">{D.formatInZone(t, z, { weekday: undefined, day: undefined, month: undefined, year: undefined, second: t === now ? "2-digit" : undefined })}</p>
              <p className="text-[12px] text-fg-muted">
                {D.formatInZone(t, z, { hour: undefined, minute: undefined, year: undefined })}
                {dayShift ? ` (${dayShift > 0 ? "+" : "−"}${Math.abs(dayShift)}d)` : ""}
              </p>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function TimezoneConverter() {
  const now = useNow();
  const [s, set, reset] = useHashState({ when: "2026-12-09T09:00", from: "local", zones: DEFAULT_ZONES });
  const v = D.parseYmd(s.when);
  const hm = /T(\d{2}):(\d{2})/.exec(s.when);
  let t: number | null = null;
  if (now !== null && v && hm) t = D.wallTimeToInstant(v, Number(hm[1]), Number(hm[2]), zoneOf(s.from));
  return (
    <CalcShell
      onReset={reset}
      inputs={
        <>
          <DateField label="Date and time" value={s.when} onChange={(when) => set({ when })} time />
          <ZoneSelect label="In this time zone" value={s.from} onChange={(from) => set({ from })} />
          <ZoneAdder value={s.zones} onChange={(zones) => set({ zones })} />
        </>
      }
      results={
        now === null ? (
          <p className="text-[14px] text-fg-muted">Reading your time zone…</p>
        ) : t === null ? (
          <p className="text-[14px] text-fg-muted">Pick a date and time.</p>
        ) : (
          <div className="space-y-3">
            <ResultView r={{ main: { label: `${D.zoneLabel(zoneOf(s.from))} time`, value: D.formatInZone(t, zoneOf(s.from)), hint: `${new Date(t).toISOString().replace(".000", "")} · ${D.relativeTime(t, now)}` } }} />
            <ZoneTable t={t} zones={zoneList(s.zones)} now={now} base={zoneOf(s.from)} />
          </div>
        )
      }
    >
      <Panel title="Good to know">
        <p className="text-[13px] leading-relaxed text-fg-muted">Daylight-saving changes are handled for every zone on the chosen date, so a call set for March can show a different gap than one set for January. Times skipped when clocks jump forward move to just after the jump.</p>
      </Panel>
    </CalcShell>
  );
}

function WorldClock() {
  const now = useNow(1000);
  const [s, set, reset] = useHashState({ zones: DEFAULT_ZONES, base: "local" });
  return (
    <CalcShell
      onReset={reset}
      inputs={
        <>
          <ZoneAdder value={s.zones} onChange={(zones) => set({ zones })} />
          <ZoneSelect label="Compare with" value={s.base} onChange={(base) => set({ base })} hint="Hour differences are shown against this zone." />
        </>
      }
      results={
        now === null ? (
          <div className="h-48 animate-pulse rounded-lg bg-sunken motion-reduce:animate-none" aria-busy="true" />
        ) : (
          <div className="space-y-2">
            <p className="text-[12.5px] text-fg-muted">
              Your clock: {D.formatInZone(now, localZone(), { second: "2-digit" })} ({D.zoneLabel(localZone())})
            </p>
            <ZoneTable t={now} zones={zoneList(s.zones)} now={now} base={zoneOf(s.base)} />
          </div>
        )
      }
    />
  );
}

export default calcWidget({
  "timestamp-converter": timestamp,
  "unix-timestamp": UnixTimestamp,
  "iso-8601-formatter": isoFormatter,
  "relative-time": relative,
  "cron-helper": cronHelper,
  "cron-builder": CronBuilder,
  "time-calculator": timeCalc,
  "duration-calculator": durationCalc,
  "date-difference": dateDifference,
  "working-days": workingDaysCalc,
  "add-days": addDaysCalc,
  "week-number": weekNumber,
  "timezone-converter": TimezoneConverter,
  "world-clock": WorldClock,
});
