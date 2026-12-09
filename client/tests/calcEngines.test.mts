// Engines behind the Phase 2 calculators and utilities.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as M from "../src/lib/tools/engines/math.ts";
import { evaluate, ExprError } from "../src/lib/tools/engines/expr.ts";
import * as F from "../src/lib/tools/engines/finance.ts";
import * as T from "../src/lib/tools/engines/tax.ts";
import * as D from "../src/lib/tools/engines/date.ts";
import { parseCron, describeCron, nextRuns, CronError } from "../src/lib/tools/engines/cron.ts";
import * as R from "../src/lib/tools/engines/random.ts";
import { WORDS } from "../src/lib/tools/engines/words.ts";
import { convert, quantity, QUANTITIES } from "../src/lib/tools/engines/units.ts";
import * as B from "../src/lib/tools/engines/barcode.ts";

const close = (a: number, b: number, eps = 1e-9) => assert.ok(Math.abs(a - b) <= eps * Math.max(1, Math.abs(b)), `${a} ≠ ${b}`);

// ── math ─────────────────────────────────────────────────────────────────

test("statistics match textbook values", () => {
  const s = M.stats([2, 4, 4, 4, 5, 5, 7, 9])!;
  assert.equal(s.mean, 5);
  assert.equal(s.median, 4.5);
  assert.deepEqual(s.modes, [4]);
  assert.equal(s.populationSd, 2);
  close(s.sampleSd, 2.138089935299395);
  assert.equal(s.range, 7);
  assert.deepEqual(M.stats([1, 2, 3])!.modes, []);
  assert.deepEqual(M.stats([1, 2, 3, 4, 100])!.outliers, [100]);
  close(M.stats([0.1, 0.2, 0.3])!.sum, 0.6, 1e-15);
});

test("percentiles follow Excel's inclusive and exclusive methods", () => {
  const xs = [15, 20, 35, 40, 50];
  assert.equal(M.percentile(xs, 40), 29);
  assert.equal(M.percentile(xs, 40, "nearest"), 20);
  assert.equal(M.percentile(xs, 50, "exclusive"), 35);
  assert.ok(Number.isNaN(M.percentile(xs, 5, "exclusive")));
  assert.equal(M.percentileRank([1, 2, 3, 4], 3), 62.5);
});

test("number lists parse leniently and report what was skipped", () => {
  assert.deepEqual(M.parseNumbers("1, 2;3\n4 five ₹6"), { values: [1, 2, 3, 4, 6], skipped: ["five"] });
  close(M.weightedAverage([[90, 3], [80, 1]]), 87.5);
});

test("primes, factors, gcd and lcm", () => {
  assert.equal(M.isPrime(2n), true);
  assert.equal(M.isPrime(1n), false);
  assert.equal(M.isPrime(561n), false); // Carmichael number
  assert.equal(M.isPrime(2305843009213693951n), true); // 2^61 − 1
  assert.deepEqual(M.factorize(360n), [[2n, 3], [3n, 2], [5n, 1]]);
  assert.deepEqual(M.factorize(600851475143n), [[71n, 1], [839n, 1], [1471n, 1], [6857n, 1]]);
  assert.deepEqual(M.factorize(1000000016000000063n), [[1000000007n, 1], [1000000009n, 1]]);
  assert.equal(M.nextPrime(13n), 17n);
  assert.equal(M.prevPrime(13n), 11n);
  assert.equal(M.gcd(84n, 36n), 12n);
  assert.equal(M.lcm(4n, 6n), 12n);
  assert.deepEqual(M.divisors(M.factorize(12n)), [1n, 2n, 3n, 4n, 6n, 12n]);
  assert.equal(M.factorial(20).toString(), "2432902008176640000");
});

test("quadratics, square roots and modulo", () => {
  const q = M.quadratic(1, -3, 2);
  assert.equal(q.kind, "real");
  assert.deepEqual(q.kind === "real" && q.roots, [1, 2]);
  const c = M.quadratic(1, 2, 5);
  assert.ok(c.kind === "complex" && c.re === -1 && c.im === 2);
  assert.deepEqual(M.simplifySqrt(72), { outside: 6, inside: 2 });
  assert.deepEqual(M.modulo(-7, 3).floored, { q: -3, r: 2 });
  assert.deepEqual(M.modulo(-7, 3).truncated, { q: -2, r: -1 });
});

test("fractions are exact and show repeating decimals", () => {
  const half = M.parseFrac("1/2")!;
  const third = M.parseFrac("1/3")!;
  assert.deepEqual(M.fracOp(half, "+", third), { n: 5n, d: 6n });
  assert.equal(M.mixed(M.parseFrac("1 3/4")!), "1 3/4");
  assert.equal(M.mixed(M.parseFrac("-7/4")!), "−1 3/4");
  assert.equal(M.fracDecimal(third), "0.(3)");
  assert.equal(M.fracDecimal(M.frac(1n, 6n)), "0.1(6)");
  assert.equal(M.fracDecimal(M.frac(1n, 8n)), "0.125");
  assert.deepEqual(M.parseFrac("0.75"), { n: 3n, d: 4n });
  assert.equal(M.parseFrac("1/0"), null);
  assert.deepEqual(M.simplifyRatio([1.5, 2.25]), [2, 3]);
});

test("Roman numerals both ways, strictly", () => {
  assert.equal(M.toRoman(1994), "MCMXCIV");
  assert.equal(M.toRoman(3999), "MMMCMXCIX");
  assert.equal(M.toRoman(0), null);
  assert.deepEqual(M.fromRoman("mcmxciv"), { value: 1994 });
  assert.ok("error" in M.fromRoman("IIII"));
  assert.ok("error" in M.fromRoman("IC"));
});

test("numbers and amounts in words", () => {
  assert.equal(M.numberToWords("1234567"), "one million two hundred thirty-four thousand five hundred sixty-seven");
  assert.equal(M.numberToWords("1234567", "indian"), "twelve lakh thirty-four thousand five hundred sixty-seven");
  assert.equal(M.numberToWords("1000000000000", "indian"), "one lakh crore");
  assert.equal(M.numberToWords("1005", "international", true), "one thousand and five");
  assert.equal(M.numberToWords("-3.05"), "minus three point zero five");
  assert.equal(M.amountInWords("1205050.5", M.WORD_CURRENCIES[0]), "Rupees Twelve Lakh Five Thousand Fifty and Fifty Paise Only");
  assert.equal(M.amountInWords("1.01", M.WORD_CURRENCIES[1]), "One Dollar and One Cent Only");
  assert.equal(M.amountInWords("0.999", M.WORD_CURRENCIES[0]), "Rupees One Only");
});

// ── expressions ──────────────────────────────────────────────────────────

test("the calculator follows the usual order of operations", () => {
  assert.equal(evaluate("2 + 3 × 4"), 14);
  assert.equal(evaluate("-2^2"), -4);
  assert.equal(evaluate("2sin(30)+√16"), 5);
  assert.equal(evaluate("√16π"), 4 * Math.PI);
  assert.equal(evaluate("∛27"), 3);
  assert.ok(Math.abs(evaluate("2π") - 2 * Math.PI) < 1e-12);
  assert.equal(evaluate("2^3^2"), 512);
  assert.equal(evaluate("2(3+4)"), 14);
  assert.equal(evaluate("2π", "rad"), 2 * Math.PI);
  assert.equal(evaluate("5!"), 120);
  assert.equal(evaluate("50%"), 0.5);
  assert.equal(evaluate("sin(30)", "deg"), 0.49999999999999994);
  assert.equal(evaluate("sin(180)", "deg"), 0);
  assert.ok(Number.isNaN(evaluate("tan(90)", "deg")));
  assert.equal(evaluate("log(1000)"), 3);
  assert.equal(evaluate("log(8, 2)"), 3);
  assert.equal(evaluate("sqrt 16 + 1"), 5);
  assert.equal(evaluate("(-8)^(1/3)"), -2);
  assert.equal(evaluate("ans × 2", "deg", 21), 42);
  assert.equal(evaluate("nCr(5, 2)"), 10);
  assert.equal(evaluate("(1+2"), 3);
  assert.equal(evaluate("1e-20"), 1e-20);
  close(evaluate("0.5!"), Math.sqrt(Math.PI) / 2, 1e-12);
  assert.throws(() => evaluate("2 +"), ExprError);
  assert.throws(() => evaluate("foo(2)"), ExprError);
  assert.throws(() => evaluate("1)"), ExprError);
});

// ── finance ──────────────────────────────────────────────────────────────

test("growth calculators match the standard formulas", () => {
  // SIP of ₹10,000 for 10 years at 12%: P × ((1+i)^n − 1)/i × (1+i)
  const i = 0.01;
  close(F.sip(10_000, 12, 10).finalBalance, 10_000 * (((1 + i) ** 120 - 1) / i) * (1 + i), 1e-9);
  // ₹1 lakh at 10% compounded yearly for 3 years
  close(F.compoundGrowth({ principal: 100_000, rate: 10, years: 3, perYear: 1, monthly: 0 }).finalBalance, 133_100, 1e-9);
  // Quarterly compounding
  close(F.compoundGrowth({ principal: 100_000, rate: 8, years: 1, perYear: 4, monthly: 0 }).finalBalance, 100_000 * 1.02 ** 4, 1e-9);
  close(F.cagr(100, 200, 5), 14.869835499703509);
  close(F.doubling(8).exact, 9.006468342000588);
  close(F.inflation(100, 6, 10).futureCost, 179.08476965428545);
  assert.equal(F.monthsToGoal(12_000, 0, 1000, 0), 12);
  close(F.monthlyForGoal(12_000, 0, 12, 0), 1000);
  close(F.addTax(118, 18, true).net, 100);
  assert.equal(F.simpleInterest(10_000, 5, 2), 1000);
});

test("Indian deposits: PPF, FD and RD", () => {
  // ₹1.5 lakh a year for 15 years at 7.1% → about ₹40.68 lakh
  assert.equal(Math.round(F.ppf(150_000, 7.1).finalBalance), 4_068_209);
  // ₹1 lakh FD, 7% for 1 year, quarterly → ₹1,07,186
  assert.equal(Math.round(F.fixedDeposit(100_000, 7, 12).maturity), 107_186);
  // ₹5,000 a month RD for 12 months at 7% (quarterly compounding)
  const i = 0.07 / 4;
  close(F.recurringDeposit(5_000, 7, 12).maturity, (5_000 * ((1 + i) ** 4 - 1)) / (1 - (1 + i) ** (-1 / 3)), 1e-9);
});

test("money formats per currency", () => {
  assert.equal(F.money(1234567, "INR"), "₹12,34,567");
  assert.equal(F.money(1234567, "USD"), "$1,234,567");
  assert.equal(F.currencySymbol("INR"), "₹");
});

// ── tax ──────────────────────────────────────────────────────────────────

const base: T.TaxInput = { regime: "new", age: "below-60", salary: 0, otherIncome: 0, deductions80C: 0, deductions80D: 0, nps80ccd1b: 0, homeLoanInterest: 0, hraExemption: 0, otherDeductions: 0, employerNps: 0 };

test("new regime: ₹12.75 lakh salary is tax-free, with marginal relief above", () => {
  assert.equal(T.incomeTax({ ...base, salary: 1_275_000 }).total, 0);
  const just = T.incomeTax({ ...base, otherIncome: 1_210_000 });
  assert.equal(just.slabTax, 61_500);
  assert.equal(just.total, 10_400); // ₹10,000 after relief + 4% cess
  assert.equal(T.incomeTax({ ...base, otherIncome: 2_400_000 }).total, 312_000);
});

test("old regime: slabs by age, rebate and capped deductions", () => {
  assert.equal(T.incomeTax({ ...base, regime: "old", otherIncome: 500_000 }).total, 0);
  // ₹10 lakh: 12,500 + 1,00,000 = 1,12,500 + cess = 1,17,000
  assert.equal(T.incomeTax({ ...base, regime: "old", otherIncome: 1_000_000 }).total, 117_000);
  assert.equal(T.incomeTax({ ...base, regime: "old", age: "80+", otherIncome: 1_000_000 }).total, 104_000);
  const capped = T.incomeTax({ ...base, regime: "old", salary: 1_500_000, deductions80C: 300_000 });
  assert.equal(capped.deductions, 150_000);
  assert.equal(capped.taxableIncome, 1_300_000);
});

test("surcharge has marginal relief at ₹50 lakh", () => {
  const at = T.incomeTax({ ...base, otherIncome: 5_000_000 });
  const above = T.incomeTax({ ...base, otherIncome: 5_010_000 });
  assert.equal(at.surcharge, 0);
  // Tax can rise by at most the extra ₹10,000 of income (plus cess on it).
  assert.ok(above.total - at.total <= 10_400 + 1, `${above.total - at.total}`);
  assert.ok(above.surchargeRelief > 0);
});

test("HRA exemption is the least of the three limits", () => {
  const h = T.hraExemption({ salary: 600_000, hra: 240_000, rent: 240_000, city: "Pune", year: "2026-27" });
  assert.equal(h.pct, 50);
  assert.equal(h.exempt, 180_000); // rent − 10% of salary
  assert.equal(T.hraExemption({ salary: 600_000, hra: 240_000, rent: 240_000, city: "Pune", year: "2025-26" }).pct, 40);
  assert.equal(T.hraExemption({ salary: 600_000, hra: 100_000, rent: 50_000, city: "Jaipur", year: "2026-27" }).exempt, 0);
});

test("gratuity uses 15/26 and the 50% wage rule", () => {
  const g = T.gratuity({ basicDa: 50_000, totalPay: 0, years: 10, months: 7, covered: true, fixedTerm: false });
  assert.equal(g.years, 11);
  close(g.amount, (50_000 * 15 * 11) / 26);
  assert.equal(T.gratuity({ basicDa: 30_000, totalPay: 100_000, years: 5, months: 0, covered: true, fixedTerm: false }).wages, 50_000);
  assert.equal(T.gratuity({ basicDa: 30_000, totalPay: 0, years: 4, months: 0, covered: true, fixedTerm: false }).eligible, false);
  assert.equal(T.gratuity({ basicDa: 30_000, totalPay: 0, years: 1, months: 0, covered: true, fixedTerm: true }).eligible, true);
});

test("TDS and GST", () => {
  const prof = T.TDS_SECTIONS.find((s) => s.id === "professional")!;
  assert.equal(T.tdsOn(100_000, prof, { other: false, noPan: false }).tds, 10_000);
  assert.equal(T.tdsOn(40_000, prof, { other: false, noPan: false }).tds, 0);
  assert.equal(T.tdsOn(100_000, prof, { other: false, noPan: true }).rate, 20);
  const g = T.gstOn(1180, 18, true, false);
  close(g.net, 1000);
  close(g.cgst, 90);
  assert.equal(T.gstOn(1000, 18, false, true).igst, 180);
});

// ── dates ────────────────────────────────────────────────────────────────

const ymd = (s: string) => D.parseYmd(s)!;

test("date differences and adding months", () => {
  assert.deepEqual(D.parseYmd("2026-02-30"), null);
  const d = D.dateDiff(ymd("2024-01-31"), ymd("2024-03-01"));
  assert.equal(d.months, 1);
  assert.equal(d.days, 1);
  assert.equal(d.totalDays, 30);
  assert.deepEqual(D.addMonths(ymd("2024-01-31"), 1), { y: 2024, m: 2, d: 29 });
  const a = D.age(ymd("2000-02-29"), ymd("2026-12-09"));
  assert.equal(a.years, 26);
  assert.deepEqual(a.next, { y: 2027, m: 2, d: 28 });
});

test("ISO weeks at year boundaries", () => {
  assert.deepEqual(D.isoWeek(ymd("2021-01-03")), { year: 2020, week: 53, weekday: 7 });
  assert.deepEqual(D.isoWeek(ymd("2024-12-30")), { year: 2025, week: 1, weekday: 1 });
  assert.deepEqual(D.isoWeek(ymd("2026-12-09")).week, 50);
  assert.equal(D.isoWeeksInYear(2026), 53);
  assert.deepEqual(D.isoWeekRange(2026, 1), [ymd("2025-12-29"), ymd("2026-01-04")]);
});

test("working days skip weekends and holidays", () => {
  const w = D.workingDays(ymd("2026-01-19"), ymd("2026-01-30"), { weekend: "sat-sun", holidays: new Set(), national: true, inclusive: true })!;
  assert.equal(w.work, 9); // 10 weekdays minus Republic Day (Mon 26 Jan)
  assert.deepEqual(w.holidays, ["2026-01-26"]);
  assert.deepEqual(D.addWorkingDays(ymd("2026-01-23"), 1, { weekend: "sat-sun", holidays: new Set(), national: true }), ymd("2026-01-27"));
});

test("durations in several notations", () => {
  assert.equal(D.parseDuration("1h 30m"), 5400);
  assert.equal(D.parseDuration("2:20:00"), 8400);
  assert.equal(D.parseDuration("45:10"), 2710);
  assert.equal(D.parseDuration("PT1H30M"), 5400);
  assert.equal(D.parseDuration("P1DT2H"), 93600);
  assert.equal(D.parseDuration("90"), 5400);
  assert.equal(D.parseDuration("1.5 hours"), 5400);
  assert.equal(D.parseDuration("banana"), null);
  assert.equal(D.isoDuration(5400), "PT1H30M");
  assert.equal(D.clockDuration(93600), "26:00:00");
  assert.equal(D.formatDuration(3725), "1h 2m 5s");
});

test("time zones and timestamps", () => {
  assert.equal(D.zoneOffset(Date.UTC(2026, 0, 1), "Asia/Kolkata"), 330);
  assert.equal(D.zoneOffset(Date.UTC(2026, 6, 1), "America/New_York"), -240);
  assert.equal(D.wallTimeToInstant(ymd("2026-12-09"), 9, 0, "Asia/Kolkata"), Date.UTC(2026, 11, 9, 3, 30));
  // 2:30 on the spring-forward night doesn't exist in New York; it moves forward.
  const skipped = D.wallTimeToInstant(ymd("2026-03-08"), 2, 30, "America/New_York");
  assert.equal(new Date(skipped).toISOString(), "2026-03-08T07:30:00.000Z");
  assert.deepEqual(D.parseInstant("1700000000"), { t: 1_700_000_000_000, read: "Unix seconds" });
  assert.equal(D.parseInstant("1700000000000")!.read, "Unix milliseconds");
  assert.equal(D.relativeTime(Date.UTC(2026, 0, 1) - 3 * 86400000, Date.UTC(2026, 0, 1)), "3 days ago");
});

// ── cron ─────────────────────────────────────────────────────────────────

test("cron expressions parse and read naturally", () => {
  assert.equal(describeCron(parseCron("0 9 * * 1-5")), "At 9:00 AM, Monday through Friday");
  assert.equal(describeCron(parseCron("*/15 * * * *")), "Every 15 minutes");
  assert.equal(describeCron(parseCron("@monthly")), "At 12:00 AM, on the 1st of the month");
  assert.equal(describeCron(parseCron("30 18 * * sat,sun")), "At 6:30 PM, on Sunday and Saturday");
  assert.deepEqual(parseCron("0 0 * * 7").dow.values, [0]);
  assert.throws(() => parseCron("0 0 * *"), CronError);
  assert.throws(() => parseCron("0 0 0 * * *"), /6 fields/);
  assert.throws(() => parseCron("61 * * * *"), CronError);
});

test("cron's next runs, including Vixie OR-ing of day fields", () => {
  const from = new Date(2026, 11, 9, 10, 7); // Wed 9 Dec 2026, 10:07 local
  const r = nextRuns(parseCron("0 9 * * 1-5"), from, 3);
  assert.deepEqual(r.map((d) => [d.getDate(), d.getHours(), d.getMinutes()]), [[10, 9, 0], [11, 9, 0], [14, 9, 0]]);
  const or = nextRuns(parseCron("0 0 13 * 5"), new Date(2026, 10, 1), 3);
  assert.deepEqual(or.map((d) => d.getDate()), [6, 13, 20]);
  assert.deepEqual(nextRuns(parseCron("0 0 31 2 *"), from, 1), []);
});

// ── random ───────────────────────────────────────────────────────────────

test("UUIDs have the right version and variant", () => {
  assert.match(R.uuidV4(), /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  const v7 = R.uuidV7(1_700_000_000_000);
  assert.match(v7, /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  assert.equal(R.uuidV7Time(v7), 1_700_000_000_000);
});

test("random numbers, dice and shuffles", () => {
  const u = R.randomNumbers({ min: 1, max: 10, count: 10, unique: true, sort: true, decimals: 0 });
  assert.deepEqual(u, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  assert.ok("error" in (R.randomNumbers({ min: 1, max: 5, count: 6, unique: true, sort: false, decimals: 0 }) as object));
  const decs = R.randomNumbers({ min: 0, max: 1, count: 50, unique: false, sort: false, decimals: 2 }) as number[];
  assert.ok(decs.every((v) => v >= 0 && v <= 1 && Number(v.toFixed(2)) === v));
  assert.deepEqual(R.parseDice("3d6+2"), { count: 3, sides: 6, mod: 2 });
  assert.equal(R.parseDice("d1"), null);
  const roll = R.rollDice({ count: 3, sides: 6, mod: 2 });
  assert.ok(roll.total >= 5 && roll.total <= 20);
  assert.deepEqual(R.shuffle([1, 2, 3, 4]).sort(), [1, 2, 3, 4]);
  assert.equal(R.randomFrom("ab", 50).replace(/[ab]/g, ""), "");
  assert.equal(R.bytesTo(new Uint8Array([251, 255]), "base64url"), "-_8");
  assert.equal(R.hslToHex(0, 100, 50), "#ff0000");
  assert.ok(WORDS.length >= 800 && new Set(WORDS).size === WORDS.length);
});

// ── units ────────────────────────────────────────────────────────────────

test("unit conversions use exact definitions", () => {
  close(convert(1, quantity("length"), "in", "cm"), 2.54);
  close(convert(100, quantity("temperature"), "c", "f"), 212);
  close(convert(-40, quantity("temperature"), "f", "c"), -40);
  close(convert(0, quantity("temperature"), "c", "k"), 273.15);
  close(convert(1, quantity("weight"), "lb", "kg"), 0.45359237);
  close(convert(1, quantity("data"), "gib", "mb"), 1073.741824);
  close(convert(1, quantity("area"), "acre", "sqft"), 43_560);
  close(convert(100, quantity("speed"), "kmh", "mph"), 62.13711922373339);
  for (const q of QUANTITIES) assert.equal(new Set(q.units.map((x) => x.id)).size, q.units.length, q.id);
});

// ── barcodes ─────────────────────────────────────────────────────────────

test("barcode tables are internally consistent", () => {
  assert.equal(B.C128.length, 107);
  assert.equal(new Set(B.C128).size, 107);
  for (const p of B.C128.slice(0, 106)) assert.equal([...p].reduce((a, c) => a + Number(c), 0), 11, p);
  for (const [c, p] of Object.entries(B.C39)) {
    assert.equal(p.replace(/0/g, "").length, 3, c);
  }
  assert.equal(new Set(Object.values(B.C39)).size, Object.keys(B.C39).length);
});

test("EAN and UPC check digits and lengths", () => {
  assert.equal(B.eanCheckDigit("400638133393"), 1);
  assert.equal(B.eanCheckDigit("03600029145"), 2);
  const e = B.ean13("400638133393");
  assert.ok(!("error" in e) && e.modules.length === 95 && e.digits === "4006381333931");
  assert.ok("error" in B.ean13("4006381333932"));
  const u = B.upcA("036000291452");
  assert.ok(!("error" in u) && u.modules.length === 95);
  const e8 = B.ean8("9638507");
  assert.ok(!("error" in e8) && e8.modules.length === 67 && e8.digits === "96385074");
});

test("Code 128 picks set C for digit runs and checks out", () => {
  const v = B.code128Values("123456") as number[];
  assert.deepEqual(v.slice(0, 4), [105, 12, 34, 56]);
  assert.equal(v[4], (105 + 12 * 1 + 34 * 2 + 56 * 3) % 103);
  const mixed = B.code128Values("AB123456") as number[];
  assert.ok(mixed.includes(99));
  assert.ok("error" in B.code128("tab\there"));
  const enc = B.code128("Hello") as B.Encoded;
  // start + 5 chars + check = 7 × 11 modules, plus the 13-module stop
  assert.equal(enc.modules.length, 7 * 11 + 13);
  assert.ok("error" in B.code39("abc_"));
  assert.match(B.renderSvg(enc, { moduleWidth: 2, height: 80, showText: true, fg: "#000", bg: "#fff" }), /^<svg[^>]+width="/);
});
