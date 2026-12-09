"use client";

/** Everyday calculators: health, age, travel, bills, running and screens. */
import * as D from "@/lib/tools/engines/date";
import { money } from "@/lib/tools/engines/finance";
import { fmt, simplifyRatio } from "@/lib/tools/engines/math";
import { calc, calcWidget, curPrefix, type Computed } from "./calcKit";
import { cn } from "@/lib/cn";

const BMI_BANDS = {
  who: [
    [18.5, "Underweight"],
    [25, "Healthy weight"],
    [30, "Overweight"],
    [Infinity, "Obese"],
  ],
  asian: [
    [18.5, "Underweight"],
    [23, "Healthy weight"],
    [25, "Overweight"],
    [Infinity, "Obese"],
  ],
} as const;

function BmiScale({ bmi, cutoffs }: { bmi: number; cutoffs: readonly (readonly [number, string])[] }) {
  const lo = 14;
  const hi = 40;
  const pos = (x: number) => `${((Math.min(hi, Math.max(lo, x)) - lo) / (hi - lo)) * 100}%`;
  const colours = ["bg-sky-400", "bg-emerald-400", "bg-amber-400", "bg-rose-400"];
  let from = lo;
  return (
    <div className="pt-2" aria-hidden="true">
      <div className="relative flex h-2.5 overflow-hidden rounded-full">
        {cutoffs.map(([to], i) => {
          const w = ((Math.min(hi, to) - from) / (hi - lo)) * 100;
          from = Math.min(hi, to);
          return <span key={i} className={cn("h-full", colours[i])} style={{ width: `${w}%` }} />;
        })}
      </div>
      <div className="relative h-4">
        <span className="absolute top-0 -ml-1.5 h-0 w-0 border-x-[6px] border-b-[8px] border-x-transparent border-b-fg" style={{ left: pos(bmi) }} />
      </div>
    </div>
  );
}

const bmi = calc({
  defaults: { units: "metric", cm: 170, kg: 68, ft: 5, inch: 7, lb: 150, scale: "asian" },
  fields: [
    { type: "choice", k: "units", label: "Units", options: [{ value: "metric", label: "cm and kg" }, { value: "imperial", label: "ft, in and lb" }] },
    { k: "cm", label: "Height", suffix: "cm", min: 0, slider: { min: 100, max: 220, step: 1 }, show: (s) => s.units === "metric" },
    { k: "kg", label: "Weight", suffix: "kg", min: 0, slider: { min: 20, max: 200, step: 0.5 }, show: (s) => s.units === "metric", decimals: 1 },
    { type: "row", show: (s) => s.units === "imperial", fields: [{ k: "ft", label: "Height", suffix: "ft", min: 0, decimals: 0 }, { k: "inch", label: "and", suffix: "in", min: 0, decimals: 1 }] },
    { k: "lb", label: "Weight", suffix: "lb", min: 0, slider: { min: 40, max: 440, step: 1 }, show: (s) => s.units === "imperial", decimals: 1 },
    { type: "choice", k: "scale", label: "Categories", options: [{ value: "asian", label: "Asian Indian" }, { value: "who", label: "WHO (international)" }] },
  ],
  compute: (s): Computed => {
    const m = s.units === "metric" ? s.cm / 100 : (s.ft * 12 + s.inch) * 0.0254;
    const kg = s.units === "metric" ? s.kg : s.lb * 0.45359237;
    if (!(m > 0.5) || !(kg > 0)) return { error: "Enter your height and weight." };
    const v = kg / (m * m);
    const bands = BMI_BANDS[s.scale === "who" ? "who" : "asian"];
    const cat = bands.find(([to]) => v < to)![1];
    const top = bands[1][0];
    const w = (x: number) => (s.units === "metric" ? `${fmt(x, 1)} kg` : `${fmt(x / 0.45359237, 0)} lb`);
    return {
      main: { label: "Your BMI", value: fmt(v, 1), hint: cat },
      extra: <BmiScale bmi={v} cutoffs={bands} />,
      cards: [
        { label: "Healthy weight for your height", value: `${w(18.5 * m * m)} – ${w((top - 0.1) * m * m)}` },
        { label: cat === "Healthy weight" ? "You're in the healthy range" : v < 18.5 ? "To reach the healthy range" : "To reach the healthy range", value: cat === "Healthy weight" ? "—" : v < 18.5 ? `gain ${w(18.5 * m * m - kg)}` : `lose ${w(kg - (top - 0.1) * m * m)}` },
      ],
      rows: bands.map(([to], i) => [i === 0 ? `Below ${to}` : `${bands[i - 1][0]}${Number.isFinite(to) ? ` – ${fmt(to - 0.1, 1)}` : " and above"}`, bands[i][1]]),
      formula: <p>BMI = weight (kg) ÷ height (m)² = {fmt(kg, 1)} ÷ {fmt(m, 2)}² = {fmt(v, 1)}</p>,
      note: (
        <>
          <p>Asian Indian cut-offs (healthy below 23, obese from 25) come from Indian consensus guidelines, because South Asians tend to carry more body fat and diabetes risk at a lower BMI. The WHO categories are used internationally.</p>
          <p>BMI doesn&apos;t tell muscle from fat and isn&apos;t meant for children, pregnancy or athletes. Waist size and a doctor&apos;s check give a better picture.</p>
        </>
      ),
    };
  },
});

const ACTIVITY = [
  { value: 1.2, label: "Little or no exercise" },
  { value: 1.375, label: "Light: 1–3 days a week" },
  { value: 1.55, label: "Moderate: 3–5 days a week" },
  { value: 1.725, label: "Hard: 6–7 days a week" },
  { value: 1.9, label: "Very hard, or a physical job" },
];

const calories = calc({
  defaults: { sex: "female", age: 30, cm: 162, kg: 60, activity: 1.375 },
  fields: [
    { type: "choice", k: "sex", label: "Sex", options: [{ value: "female", label: "Female" }, { value: "male", label: "Male" }] },
    { k: "age", label: "Age", suffix: "years", min: 0, decimals: 0, slider: { min: 15, max: 90, step: 1 } },
    { type: "row", fields: [{ k: "cm", label: "Height", suffix: "cm", min: 0, decimals: 0 }, { k: "kg", label: "Weight", suffix: "kg", min: 0, decimals: 1 }] },
    { type: "choice", k: "activity", label: "Activity", select: true, options: ACTIVITY },
  ],
  compute: (s): Computed => {
    if (!(s.age > 0 && s.cm > 0 && s.kg > 0)) return { error: "Enter your age, height and weight." };
    const bmr = 10 * s.kg + 6.25 * s.cm - 5 * s.age + (s.sex === "male" ? 5 : -161);
    const tdee = bmr * s.activity;
    const floor = s.sex === "male" ? 1500 : 1200;
    const goal = (delta: number) => Math.max(floor, Math.round((tdee + delta) / 10) * 10);
    return {
      main: { label: "Calories to keep your weight", value: `${fmt(Math.round(tdee / 10) * 10, 0)} kcal`, hint: "a day" },
      cards: [
        { label: "Lose 0.25 kg a week", value: `${fmt(goal(-275), 0)} kcal` },
        { label: "Lose 0.5 kg a week", value: `${fmt(goal(-550), 0)} kcal` },
        { label: "Gain 0.25 kg a week", value: `${fmt(goal(275), 0)} kcal` },
        { label: "Resting (BMR)", value: `${fmt(Math.round(bmr), 0)} kcal`, hint: "what your body burns at rest" },
      ],
      formula: <p>BMR (Mifflin–St Jeor) = 10 × kg + 6.25 × cm − 5 × age {s.sex === "male" ? "+ 5" : "− 161"} = {fmt(bmr, 0)}; × {s.activity} for activity</p>,
      note: <p>A kilogram of body fat is about 7,700 kcal, so 550 kcal a day less is about 0.5 kg a week. Targets don&apos;t go below {floor} kcal; eating less than that should be supervised. This is an estimate: people differ by 10% or more.</p>,
    };
  },
});

const ageCalc = calc({
  defaults: { birth: "1995-08-15", on: "" },
  fields: [
    { type: "date", k: "birth", label: "Date of birth" },
    { type: "date", k: "on", label: "Age on (leave empty for today)" },
  ],
  compute: (s, ctx): Computed => {
    const birth = D.parseYmd(s.birth);
    if (!birth) return { error: "Enter a date of birth." };
    if (!s.on && ctx.now === null) return { error: "Working out today's date…" };
    const on = s.on ? D.parseYmd(s.on) : D.todayYmd(new Date(ctx.now!));
    if (!on) return { error: "Enter a valid date." };
    if (D.toUtc(on) < D.toUtc(birth)) return { error: "The date of birth is after that date." };
    const a = D.age(birth, on);
    const days = a.totalDays;
    return {
      main: { label: "Age", value: `${a.years} years`, hint: `${a.months} month${a.months === 1 ? "" : "s"} and ${a.days} day${a.days === 1 ? "" : "s"}` },
      cards: [
        { label: "Next birthday", value: a.daysToNext === 0 ? "Today!" : `In ${a.daysToNext} days`, hint: `${D.longDate(a.next)} · turning ${a.turning}` },
        { label: "Born on a", value: D.longDate(birth).split(",")[0] },
        { label: "In months", value: fmt(a.totalMonths, 0) },
        { label: "In weeks", value: fmt(Math.floor(days / 7), 0) },
        { label: "In days", value: fmt(days, 0) },
        { label: "In hours (approx.)", value: fmt(days * 24, 0) },
      ],
      note: <p>People born on 29 February have their birthday on 28 February in other years here, which is how most official records count it.</p>,
    };
  },
});

const fuel = calc({
  defaults: { cur: "INR", distance: 350, unit: "kmpl", economy: 15, price: 103, roundTrip: false, people: 1 },
  fields: [
    { type: "currency", k: "cur" },
    { type: "choice", k: "unit", label: "Fuel economy in", options: [{ value: "kmpl", label: "km/L" }, { value: "l100", label: "L/100 km" }, { value: "mpg", label: "mpg (US)" }] },
    { k: "distance", label: (s) => `Distance (${s.unit === "mpg" ? "miles" : "km"})`, min: 0, decimals: 1, slider: false },
    { k: "economy", label: (s) => `Fuel economy (${s.unit === "kmpl" ? "km/L" : s.unit === "l100" ? "L/100 km" : "mpg"})`, min: 0, decimals: 2, slider: false },
    { k: "price", label: (s) => `Fuel price per ${s.unit === "mpg" ? "gallon" : "litre"}`, prefix: curPrefix, min: 0, decimals: 2, slider: false },
    { type: "toggle", k: "roundTrip", label: "Return trip (double the distance)" },
    { k: "people", label: "Split between", suffix: "people", min: 1, decimals: 0, slider: { min: 1, max: 8, step: 1 } },
  ],
  compute: (s): Computed => {
    const dist = s.distance * (s.roundTrip ? 2 : 1);
    const fuelUsed = s.unit === "kmpl" ? dist / s.economy : s.unit === "l100" ? (dist * s.economy) / 100 : dist / s.economy;
    if (!Number.isFinite(fuelUsed) || !(s.economy > 0)) return { error: "Enter the fuel economy." };
    const cost = fuelUsed * s.price;
    const $ = (n: number) => money(n, s.cur, 2);
    const vol = s.unit === "mpg" ? "gal" : "L";
    return {
      main: { label: "Fuel cost", value: $(cost), hint: s.people > 1 ? `${$(cost / Math.max(1, Math.round(s.people)))} each` : undefined },
      cards: [
        { label: "Fuel needed", value: `${fmt(fuelUsed, 2)} ${vol}` },
        { label: `Cost per ${s.unit === "mpg" ? "mile" : "km"}`, value: $(cost / (dist || 1)) },
      ],
      formula: <p>fuel = distance {s.unit === "l100" ? "× L/100 km ÷ 100" : `÷ ${s.unit === "kmpl" ? "km/L" : "mpg"}`}; cost = fuel × price = {fmt(fuelUsed, 2)} × {$(s.price)}</p>,
    };
  },
});

const electricity = calc({
  defaults: { cur: "INR", watts: 1500, hours: 8, days: 30, count: 1, rate: 8 },
  fields: [
    { type: "currency", k: "cur" },
    { k: "watts", label: "Power", suffix: "watts", min: 0, decimals: 0, slider: { min: 5, max: 3000, step: 5 } },
    { type: "row", fields: [{ k: "hours", label: "Hours a day", min: 0, decimals: 2 }, { k: "days", label: "Days a month", min: 0, decimals: 0 }] },
    { k: "count", label: "How many of these", min: 1, decimals: 0, slider: false },
    { k: "rate", label: "Price per unit (kWh)", prefix: curPrefix, min: 0, decimals: 2, slider: false },
  ],
  presets: [
    { label: "1.5-ton AC", value: { watts: 1500, hours: 8 } },
    { label: "Ceiling fan", value: { watts: 75, hours: 12 } },
    { label: "LED bulb", value: { watts: 9, hours: 6 } },
    { label: "Refrigerator", value: { watts: 150, hours: 24 } },
    { label: "Geyser", value: { watts: 2000, hours: 1 } },
  ],
  compute: (s): Computed => {
    const kwhDay = (s.watts * s.hours * Math.max(1, s.count)) / 1000;
    const $ = (n: number) => money(n, s.cur, 2);
    return {
      main: { label: "Cost a month", value: $(kwhDay * s.days * s.rate), hint: `${fmt(kwhDay * s.days, 1)} units (kWh)` },
      cards: [
        { label: "Cost a day", value: $(kwhDay * s.rate), hint: `${fmt(kwhDay, 2)} kWh` },
        { label: "Cost a year", value: $(kwhDay * s.days * 12 * s.rate) },
      ],
      formula: <p>units = watts × hours ÷ 1,000 = {fmt(s.watts)} × {fmt(s.hours)} ÷ 1,000 = {fmt(kwhDay / Math.max(1, s.count), 2)} kWh a day each</p>,
      note: <p>One unit on an electricity bill is one kilowatt-hour. Appliances with a thermostat (fridge, AC, geyser) don&apos;t draw full power all the time, so real use is often lower. Indian tariffs are usually slab-based, so the price of the last units you use matters most.</p>,
    };
  },
});

const RACES = [
  { name: "5K", km: 5 },
  { name: "10K", km: 10 },
  { name: "Half marathon", km: 21.0975 },
  { name: "Marathon", km: 42.195 },
];

const hms = (sec: number) => {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = Math.round(sec % 60);
  return h ? `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}` : `${m}:${String(s).padStart(2, "0")}`;
};

const pace = calc({
  defaults: { distance: 10, unit: "km", time: "55:00" },
  fields: [
    { type: "row", fields: [{ k: "distance", label: "Distance", min: 0, decimals: 3 }, { type: "choice", k: "unit", label: "In", options: [{ value: "km", label: "km" }, { value: "mi", label: "miles" }] }] },
    { type: "text", k: "time", label: "Time", placeholder: "h:mm:ss or mm:ss", mono: true },
  ],
  presets: RACES.map((r) => ({ label: r.name, value: { distance: r.km, unit: "km" } })),
  compute: (s): Computed => {
    const sec = D.parseDuration(s.time);
    const km = s.unit === "km" ? s.distance : s.distance * 1.609344;
    if (!sec || sec <= 0) return { error: "Enter your time, like 55:00 or 1:52:30." };
    if (!(km > 0)) return { error: "Enter the distance." };
    const perKm = sec / km;
    return {
      main: { label: "Pace", value: `${hms(perKm)} /km`, hint: `${hms(perKm * 1.609344)} per mile` },
      cards: [
        { label: "Speed", value: `${fmt(km / (sec / 3600), 2)} km/h`, hint: `${fmt(km / 1.609344 / (sec / 3600), 2)} mph` },
        { label: "400 m lap", value: hms(perKm * 0.4) },
      ],
      rows: RACES.map((r) => [`${r.name} (predicted)`, hms(sec * (r.km / km) ** 1.06)]),
      note: <p>Race times are predicted with Riegel&apos;s formula, T₂ = T₁ × (D₂ ÷ D₁)^1.06. Predictions over much longer distances assume you&apos;ve trained for them.</p>,
    };
  },
});

const resolution = calc({
  defaults: { w: 2560, h: 1440, diagonal: 27 },
  fields: [
    { type: "row", fields: [{ k: "w", label: "Width", suffix: "px", min: 0, decimals: 0 }, { k: "h", label: "Height", suffix: "px", min: 0, decimals: 0 }] },
    { k: "diagonal", label: "Screen size (diagonal)", suffix: "inches", min: 0, decimals: 1, slider: { min: 4, max: 85, step: 0.1 } },
  ],
  presets: [
    { label: "1080p 24″", value: { w: 1920, h: 1080, diagonal: 24 } },
    { label: "1440p 27″", value: { w: 2560, h: 1440, diagonal: 27 } },
    { label: "4K 27″", value: { w: 3840, h: 2160, diagonal: 27 } },
    { label: "Phone 6.1″", value: { w: 1179, h: 2556, diagonal: 6.1 } },
  ],
  compute: (s): Computed => {
    if (!(s.w > 0 && s.h > 0)) return { error: "Enter the width and height in pixels." };
    const r = simplifyRatio([s.w, s.h]);
    const diagPx = Math.hypot(s.w, s.h);
    const ppi = s.diagonal > 0 ? diagPx / s.diagonal : NaN;
    const inW = s.diagonal > 0 ? (s.diagonal * s.w) / diagPx : NaN;
    const inH = s.diagonal > 0 ? (s.diagonal * s.h) / diagPx : NaN;
    return {
      main: { label: "Pixel density", value: Number.isFinite(ppi) ? `${fmt(ppi, 1)} PPI` : "—", hint: Number.isFinite(ppi) ? `dot pitch ${fmt(25.4 / ppi, 4)} mm` : "enter the screen size" },
      cards: [
        { label: "Aspect ratio", value: r ? `${r[0]}:${r[1]}` : "—", hint: `${fmt(s.w / s.h, 3)}:1` },
        { label: "Megapixels", value: fmt((s.w * s.h) / 1e6, 2), hint: `${fmt(s.w * s.h, 0)} pixels` },
        { label: "Physical size", value: Number.isFinite(inW) ? `${fmt(inW * 2.54, 1)} × ${fmt(inH * 2.54, 1)} cm` : "—", hint: Number.isFinite(inW) ? `${fmt(inW, 1)} × ${fmt(inH, 1)} in` : undefined },
      ],
      formula: <p>PPI = √(width² + height²) ÷ diagonal = {fmt(diagPx, 1)} ÷ {fmt(s.diagonal)}</p>,
    };
  },
});

const aspect = calc({
  defaults: { w: 1920, h: 1080, newW: 1280, newH: 0 },
  fields: [
    { type: "row", fields: [{ k: "w", label: "Width", min: 0, decimals: 2 }, { k: "h", label: "Height", min: 0, decimals: 2 }] },
    { type: "row", fields: [{ k: "newW", label: "New width", min: 0, decimals: 2 }, { k: "newH", label: "or new height", min: 0, decimals: 2 }] },
  ],
  presets: [
    { label: "16:9", value: { w: 16, h: 9, newW: 1280, newH: 0 } },
    { label: "4:3", value: { w: 4, h: 3, newW: 1024, newH: 0 } },
    { label: "1:1", value: { w: 1, h: 1, newW: 1080, newH: 0 } },
    { label: "9:16 (stories)", value: { w: 9, h: 16, newW: 1080, newH: 0 } },
    { label: "21:9", value: { w: 21, h: 9, newW: 2560, newH: 0 } },
  ],
  compute: (s): Computed => {
    if (!(s.w > 0 && s.h > 0)) return { error: "Enter a width and a height." };
    const r = simplifyRatio([s.w, s.h]);
    const scaled = s.newW > 0 ? { w: s.newW, h: (s.newW * s.h) / s.w } : s.newH > 0 ? { w: (s.newH * s.w) / s.h, h: s.newH } : null;
    return {
      main: { label: "Aspect ratio", value: r ? `${r[0]}:${r[1]}` : "—", hint: `${fmt(s.w / s.h, 4)}:1`, copy: r ? `${r[0]}:${r[1]}` : undefined },
      cards: scaled ? [{ label: "Scaled size", value: `${fmt(scaled.w, 2)} × ${fmt(scaled.h, 2)}`, hint: Number.isInteger(scaled.w) && Number.isInteger(scaled.h) ? "exact" : `rounded: ${Math.round(scaled.w)} × ${Math.round(scaled.h)}` }] : [],
      rows: [
        ["CSS", `aspect-ratio: ${r ? `${r[0]} / ${r[1]}` : `${s.w} / ${s.h}`};`],
        ["Padding trick", `padding-top: ${fmt((s.h / s.w) * 100, 4)}%;`],
      ],
    };
  },
});

const dpi = calc({
  defaults: { mode: "print", w: 3000, h: 2000, dpi: 300, inW: 8, inH: 10 },
  fields: [
    { type: "choice", k: "mode", label: "Work out", options: [{ value: "print", label: "Print size from pixels" }, { value: "pixels", label: "Pixels for a print size" }] },
    { type: "row", show: (s) => s.mode === "print", fields: [{ k: "w", label: "Width", suffix: "px", min: 0, decimals: 0 }, { k: "h", label: "Height", suffix: "px", min: 0, decimals: 0 }] },
    { type: "row", show: (s) => s.mode === "pixels", fields: [{ k: "inW", label: "Print width", suffix: "in", min: 0, decimals: 2 }, { k: "inH", label: "Print height", suffix: "in", min: 0, decimals: 2 }] },
    { type: "choice", k: "dpi", label: "Resolution", options: [{ value: 72, label: "72" }, { value: 150, label: "150" }, { value: 300, label: "300" }, { value: 600, label: "600" }] },
  ],
  compute: (s): Computed => {
    if (s.mode === "print") {
      if (!(s.w > 0 && s.h > 0)) return { error: "Enter the image size in pixels." };
      const iw = s.w / s.dpi;
      const ih = s.h / s.dpi;
      return {
        main: { label: `Print size at ${s.dpi} DPI`, value: `${fmt(iw, 2)} × ${fmt(ih, 2)} in`, hint: `${fmt(iw * 2.54, 1)} × ${fmt(ih * 2.54, 1)} cm` },
        rows: [72, 150, 300].filter((d) => d !== s.dpi).map((d) => [`At ${d} DPI`, `${fmt(s.w / d, 2)} × ${fmt(s.h / d, 2)} in (${fmt((s.w / d) * 2.54, 1)} × ${fmt((s.h / d) * 2.54, 1)} cm)`]),
        note: <p>300 DPI is the usual target for photos and print you look at up close; 150 is fine for posters seen from a distance.</p>,
      };
    }
    if (!(s.inW > 0 && s.inH > 0)) return { error: "Enter the print size." };
    return {
      main: { label: `Pixels needed at ${s.dpi} DPI`, value: `${fmt(Math.ceil(s.inW * s.dpi), 0)} × ${fmt(Math.ceil(s.inH * s.dpi), 0)} px`, hint: `${fmt((s.inW * s.dpi * s.inH * s.dpi) / 1e6, 1)} megapixels` },
      rows: [["A4 (8.27 × 11.69 in) at this DPI", `${Math.ceil(8.27 * s.dpi)} × ${Math.ceil(11.69 * s.dpi)} px`], ["4 × 6 in photo", `${4 * s.dpi} × ${6 * s.dpi} px`]],
    };
  },
});

export default calcWidget({
  "bmi-calculator": bmi,
  "calorie-calculator": calories,
  "age-calculator": ageCalc,
  "fuel-cost-calculator": fuel,
  "electricity-cost-calculator": electricity,
  "pace-calculator": pace,
  "resolution-calculator": resolution,
  "aspect-ratio": aspect,
  "dpi-calculator": dpi,
});
