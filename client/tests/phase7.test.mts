// Phase 7 engines: encryption, file analysis, career checks, business documents and PDF extras.
import { test } from "node:test";
import assert from "node:assert/strict";
import { PDFDocument, StandardFonts, degrees } from "pdf-lib";
import { decryptFile, decryptText, encryptFile, encryptText, inspect, passwordStrength, seal, open, VaultError } from "../src/lib/tools/engines/vault.ts";
import { compareBytes, detectType, duplicateGroups, entropy, findBytes, hexRows, sizeBand, sizeCandidates, summarize, textFacts } from "../src/lib/tools/engines/files.ts";
import { auditCoverLetter, cleanBullet, scoreBullet, scoreBullets } from "../src/lib/tools/engines/career.ts";
import { entryHours, expenseTotals, hm, money, packingTotals, roundHours, timesheetTotals } from "../src/lib/tools/engines/bizdoc.ts";
import { bizDocPdf } from "../src/lib/tools/bizPdf.ts";
import { addMargins, duplicatePlan, oddEvenPages, pagesInOrder, textToPdf, unsupportedChars } from "../src/lib/tools/processors/pdfExtras.ts";
import { groupSizes, paperName, pdfColours, pdfFonts, pdfPageSizes, pdfSizeReport, pdfStructureReport, pdfVersionInfo, rangesLabel, textCounts, topWords } from "../src/lib/tools/processors/pdfInspect.ts";

const FAST = 20_000; // fewer PBKDF2 rounds keep the tests quick

// ── Vault ──

test("text round-trips through encryption, and the wrong password fails", async () => {
  const secret = "Meet at 7 — bring the ₹500 note. 🔐";
  const enc = await encryptText(secret, "correct horse", FAST);
  assert.match(enc, /^fov1:[A-Za-z0-9_-]+$/);
  assert.equal(await decryptText(enc, "correct horse"), secret);
  await assert.rejects(decryptText(enc, "wrong"), (e: unknown) => e instanceof VaultError && e.reason === "password");
  // Same text twice gives different output (random salt and nonce).
  assert.notEqual(enc, await encryptText(secret, "correct horse", FAST));
});

test("files keep their name, and tampering with the header or body is caught", async () => {
  const data = new Uint8Array(5000).map((_, i) => (i * 7) & 255);
  const box = await encryptFile("report final.pdf", data, "pw", FAST);
  assert.deepEqual(inspect(box), { kind: "file", iterations: FAST });
  const back = await decryptFile(box, "pw");
  assert.equal(back.name, "report final.pdf");
  assert.deepEqual(back.data, data);
  const flipped = box.slice();
  flipped[100] ^= 1;
  await assert.rejects(decryptFile(flipped, "pw"), /Wrong password|changed/);
  const header = box.slice();
  header[8] ^= 1; // iteration count is authenticated
  await assert.rejects(decryptFile(header, "pw"));
  await assert.rejects(decryptText(`fov1:${Buffer.from(box).toString("base64url")}`, "pw"), /encrypted file, not text/);
  await assert.rejects(open(new Uint8Array(10), "pw"), /isn't something encrypted/);
  assert.equal((await open(await seal(new Uint8Array([1, 2]), "x", "text", FAST), "x")).kind, "text");
});

test("password strength grows with length and variety", () => {
  assert.equal(passwordStrength("").score, 0);
  assert.ok(passwordStrength("aaaaaaaa").score <= 1);
  assert.ok(passwordStrength("Tr0ub4dor&3-horse-battery").score >= 3);
});

// ── Files ──

const bytes = (...xs: (number | string)[]) => new Uint8Array(xs.flatMap((x) => (typeof x === "string" ? [...x].map((c) => c.charCodeAt(0)) : [x])));

test("file types are recognised from their first bytes, and wrong extensions flagged", () => {
  assert.equal(detectType(bytes(0x89, "PNG\r\n", 0x1a, "\n", 0, 0, 0, 13), "a.png").type.label, "PNG image");
  const jpg = detectType(bytes(0xff, 0xd8, 0xff, 0xe0, 0, 0x10), "photo.png");
  assert.equal(jpg.type.label, "JPEG image");
  assert.equal(jpg.mismatch, true);
  assert.equal(detectType(bytes("%PDF-1.7\n"), "x.pdf").type.mime, "application/pdf");
  assert.equal(detectType(bytes(0xca, 0xfe, 0xba, 0xbe, 0, 0, 0, 52)).type.label, "Java class");
  assert.equal(detectType(bytes(0xca, 0xfe, 0xba, 0xbe, 0, 0, 0, 2)).type.label, "macOS program (Mach-O)");
  // A .docx is a ZIP with a word/ folder.
  const docx = new Uint8Array(200);
  docx.set(bytes(0x50, 0x4b, 0x03, 0x04), 0);
  docx.set(bytes("[Content_Types].xml...word/document.xml"), 30);
  assert.equal(detectType(docx, "a.docx").type.ext[0], "docx");
  assert.equal(detectType(new TextEncoder().encode('{"a": [1, 2]}'), "data.txt").type.label, "JSON data");
  assert.equal(detectType(new TextEncoder().encode("name,age\nA,1\nB,2\n")).type.ext[0], "csv");
  assert.equal(detectType(new TextEncoder().encode("<svg xmlns='http://www.w3.org/2000/svg'/>")).type.ext[0], "svg");
  const unknown = detectType(bytes(0, 1, 2, 3, 0, 9));
  assert.equal(unknown.by, "unknown");
  assert.equal(detectType(new Uint8Array(0)).type.label, "Empty file");
});

test("hex rows, search, entropy and text facts", () => {
  const b = new TextEncoder().encode("Hello, hex world!\r\nLine two\n");
  const rows = hexRows(b, 0, 2);
  assert.equal(rows[0].hex.slice(0, 14), "48 65 6C 6C 6F");
  assert.equal(rows[0].text, "Hello, hex world");
  assert.equal(rows[1].offset, 16);
  assert.deepEqual(findBytes(b, "6c 6c", "hex"), [2]);
  assert.deepEqual(findBytes(b, "o", "text"), [4, 12, 26]);
  assert.equal(entropy(new Uint8Array(100)), 0);
  assert.ok(Math.abs(entropy(Uint8Array.from({ length: 256 * 16 }, (_, i) => i & 255)) - 8) < 1e-9);
  const f = textFacts(b);
  assert.equal(f.encoding, "UTF-8");
  assert.match(f.endings, /CRLF\) ×1/);
  assert.match(f.endings, /LF\) ×1/);
});

test("byte comparison finds the first difference and runs", () => {
  const a = bytes(1, 2, 3, 4, 5, 6);
  const b = bytes(1, 9, 9, 4, 5, 7, 8);
  const c = compareBytes(a, b);
  assert.equal(c.identical, false);
  assert.equal(c.firstDiff, 1);
  assert.equal(c.differing, 3);
  assert.deepEqual(c.ranges, [[1, 3], [5, 6]]);
  assert.equal(compareBytes(a, a.slice()).identical, true);
  assert.equal(compareBytes(a, a.slice(0, 4)).firstDiff, 4);
});

test("duplicates are grouped by size and hash; folders are summarised", () => {
  const files = [
    { path: "photos/a.jpg", size: 100, hash: "x" },
    { path: "photos/copy/a.jpg", size: 100, hash: "x" },
    { path: "photos/b.jpg", size: 100, hash: "y" },
    { path: "docs/c.pdf", size: 5000 },
    { path: "empty.txt", size: 0 },
  ];
  assert.equal(sizeCandidates(files).length, 3);
  const groups = duplicateGroups(files);
  assert.equal(groups.length, 1);
  assert.equal(groups[0].wasted, 100);
  assert.equal(groups[0].files[0].path, "photos/a.jpg");
  const s = summarize(files);
  assert.equal(s.total, 5300);
  assert.equal(s.byExt[0].key, "pdf");
  assert.equal(s.empty, 1);
  assert.equal(s.depth, 2);
  assert.equal(sizeBand(0), "Empty");
  assert.equal(sizeBand(2048), "Under 10 KB");
});

// ── Career ──

test("résumé bullets: strong ones score high, weak ones explain why", () => {
  const strong = scoreBullet("• Cut checkout load time by 42% for 3M monthly users by rebuilding the payment service");
  assert.equal(strong.grade, "Strong");
  assert.ok(strong.checks.every((c) => c.ok), JSON.stringify(strong.checks.filter((c) => !c.ok)));
  const weak = scoreBullet("- Responsible for various tasks related to the website");
  assert.ok(weak.score < 50);
  assert.match(weak.checks[0].tip!, /Responsible for/);
  assert.equal(cleanBullet("  3) Led the team"), "Led the team");
  assert.equal(scoreBullet("I was responsible for managing the team").checks.find((c) => c.label.includes("“I”"))!.ok, false);
  const all = scoreBullets("Led a team of 6 engineers to ship the app 2 weeks early\nLed the migration of 40 services to Kubernetes, cutting costs 30%\n\nhi");
  assert.equal(all.bullets.length, 2);
  assert.deepEqual(all.repeated[0], ["led", 2]);
  assert.equal(all.quantified, 2);
});

test("cover letter audit spots clichés, hedges and length", () => {
  const letter = `To whom it may concern,\n\nI am writing to apply for the role. I think I would be a perfect fit. I am passionate about design.\n\nThank you for your consideration.`;
  const a = auditCoverLetter(letter);
  assert.ok(a.cliches.length >= 3);
  assert.ok(a.hedges.includes("I think"));
  assert.equal(a.checks[0].ok, false); // too short
  assert.ok(a.score < 50);
  assert.equal(a.paragraphs, 3);
});

// ── Business documents ──

test("expense totals, advances and missing receipts", () => {
  const t = expenseTotals(
    [
      { date: "1 Dec", category: "Travel", description: "Flight", amount: 5400, receipt: true },
      { date: "2 Dec", category: "Meals", description: "Lunch", amount: 600.5, receipt: false },
      { date: "2 Dec", category: "Travel", description: "Cab", amount: 350, receipt: true, companyPaid: true },
      { date: "", category: "Other", description: "", amount: 0, receipt: false },
    ],
    2000,
  );
  assert.equal(t.total, 6350.5);
  assert.equal(t.claimable, 6000.5);
  assert.equal(t.due, 4000.5);
  assert.equal(t.missingReceipts, 1);
  assert.deepEqual(t.byCategory[0], ["Travel", 5750]);
  assert.equal(money(123456.7, "INR"), "1,23,456.70");
  assert.equal(money(123456.7, "USD"), "123,456.70");
});

test("timesheet hours from times (overnight, breaks, am/pm) and rounding", () => {
  assert.equal(entryHours({ date: "", task: "", start: "09:00", end: "17:30", breakMin: 30 }), 8);
  assert.equal(entryHours({ date: "", task: "", start: "22:00", end: "02:00" }), 4);
  assert.equal(entryHours({ date: "", task: "", start: "9am", end: "1:30pm" }), 4.5);
  assert.equal(entryHours({ date: "", task: "", hours: 2.5 }), 2.5);
  assert.equal(roundHours(1.1, 0.25), 1);
  assert.equal(roundHours(1.1, 0.25, "up"), 1.25);
  assert.equal(hm(7.5), "7:30");
  const t = timesheetTotals(
    [
      { date: "1", task: "Design", hours: 3 },
      { date: "2", task: "Build", start: "10:00", end: "12:10", rate: 2000 },
    ],
    { rate: 1500, step: 0.25, rounding: "nearest", taxRate: 18, taxLabel: "GST", discount: 500 },
  );
  assert.equal(t.hours, 5.25);
  assert.equal(t.subtotal, 3 * 1500 + 2.25 * 2000);
  assert.equal(t.tax, Math.round((t.subtotal - 500) * 18) / 100);
  assert.equal(t.total, t.subtotal - 500 + t.tax);
});

test("packing slip totals and a multi-page business PDF", async () => {
  const p = packingTotals([
    { sku: "A1", description: "Mug", ordered: 10, shipped: 8, weight: 0.4 },
    { sku: "", description: "", ordered: 0, shipped: 0 },
  ]);
  assert.deepEqual(p, { lines: 1, ordered: 10, shipped: 8, backordered: 2, weight: 3.2 });
  const pdf = await bizDocPdf({
    title: "PACKING SLIP",
    issuer: "Acme — ₹ shop",
    issuerLines: ["Pune"],
    meta: [["Order", "42"]],
    parties: [{ heading: "Ship to", lines: ["Ravi", "Mumbai"] }],
    columns: [{ label: "Item", width: 3 }, { label: "Qty", width: 1, align: "right" }],
    rows: Array.from({ length: 80 }, (_, i) => [`Item ${i}`, String(i)]),
    totals: [["Units", "3160"]],
    grand: true,
    notes: [{ heading: "Notes", text: "Fragile" }],
    signatures: ["Packed by", "Received by"],
    footer: "Thank you",
  });
  const doc = await PDFDocument.load(pdf);
  assert.ok(doc.getPageCount() >= 2);
});

// ── PDF extras ──

async function samplePdf(n: number, size: [number, number] = [595.28, 841.89]) {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (let i = 0; i < n; i++) {
    const p = doc.addPage(size);
    p.drawText(`Page ${i + 1}`, { x: 50, y: 700, size: 24, font });
  }
  return doc.save();
}

test("odd/even and duplicate page plans", async () => {
  assert.deepEqual(oddEvenPages(5, "odd"), [0, 2, 4]);
  assert.deepEqual(oddEvenPages(5, "even"), [1, 3]);
  assert.deepEqual(duplicatePlan(3, 2, "each"), [0, 0, 1, 1, 2, 2]);
  assert.deepEqual(duplicatePlan(3, 2, "whole"), [0, 1, 2, 0, 1, 2]);
  assert.deepEqual(duplicatePlan(3, 3, "each", [1]), [0, 1, 1, 1, 2]);
  const out = await PDFDocument.load(await pagesInOrder(await samplePdf(3), duplicatePlan(3, 2, "each")));
  assert.equal(out.getPageCount(), 6);
});

test("margins grow the page box (with gutter and rotation) and keep the content", async () => {
  const src = await PDFDocument.load(await samplePdf(2, [600, 800]));
  src.getPage(1).setRotation(degrees(90));
  const out = await PDFDocument.load(await addMargins(await src.save(), { top: 10, right: 20, bottom: 30, left: 40, gutter: 5 }));
  const a = out.getPage(0).getMediaBox();
  assert.deepEqual([a.x, a.y, a.width, a.height], [-45, -30, 665, 840]); // odd page: gutter on the left
  const b = out.getPage(1).getMediaBox();
  // Rotated 90°: shown top = box left, shown right(+gutter) = box top.
  assert.deepEqual([b.x, b.y, b.width, b.height], [-10, -40, 600 + 10 + 30, 800 + 25 + 40]);
});

test("text to PDF wraps, paginates and reports characters it can't draw", async () => {
  assert.deepEqual(unsupportedChars("Café €5 — ok"), []);
  assert.deepEqual(unsupportedChars("नमस्ते"), [..."नमस्ते"].filter((c, i, a) => a.indexOf(c) === i));
  const long = Array.from({ length: 200 }, (_, i) => `Line ${i + 1}: ${"lorem ipsum ".repeat(i % 3 === 0 ? 20 : 1)}`).join("\n");
  const r = await textToPdf(long + "\nशब्द", { font: "helvetica", size: 11, leading: 1.4, paper: [595.28, 841.89], landscape: false, margin: 56, title: "Notes", lineNumbers: true, pageNumbers: true, wrap: true });
  assert.ok(r.pages >= 5);
  assert.equal(r.replaced, 4);
  assert.equal((await PDFDocument.load(r.bytes)).getPageCount(), r.pages);
});

// ── PDF inspection ──

test("version, size, structure, page sizes, fonts and colours of a PDF", async () => {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.TimesRoman);
  const a4 = doc.addPage([595.28, 841.89]);
  a4.drawText("Hello", { x: 50, y: 700, size: 20, font });
  a4.drawRectangle({ x: 10, y: 10, width: 50, height: 50 });
  doc.addPage([612, 792]);
  doc.addPage([841.89, 595.28]);
  doc.setProducer("Test producer");
  const bytes = await doc.save({ useObjectStreams: false });

  const v = await pdfVersionInfo(bytes);
  assert.equal(v.header, "1.7");
  assert.equal(v.pages, 3);
  assert.equal(v.encryption, null);
  assert.equal(v.producer, "Test producer");

  const s = await pdfSizeReport(bytes);
  assert.equal(s.pages, 3);
  assert.ok(s.byKind.some((k) => k.kind === "content"));
  assert.ok(s.structure > 0);

  const st = await pdfStructureReport(bytes);
  assert.ok(st.types.some(([t]) => t === "Page"));
  assert.equal(st.javascript, false);

  const sizes = await pdfPageSizes(bytes);
  assert.deepEqual(sizes.map((p) => p.paper), ["A4", "Letter", "A4"]);
  assert.equal(sizes[2].orientation, "Landscape");
  assert.equal(groupSizes(sizes).length, 3);
  assert.equal(paperName(612, 1008), "Legal");
  assert.equal(rangesLabel([1, 2, 3, 5, 7, 8]), "1–3, 5, 7–8");

  const fonts = await pdfFonts(bytes);
  assert.equal(fonts.length, 1);
  assert.equal(fonts[0].name, "Times-Roman");
  assert.equal(fonts[0].embedded, false);
  assert.deepEqual(fonts[0].pages, [1]);

  const c = await pdfColours(bytes);
  assert.ok(c.operators.rgb + c.operators.gray > 0);
});

test("word counts", () => {
  const t = textCounts("Hello world. This is a PDF! नमस्ते दुनिया।");
  assert.equal(t.words, 8);
  assert.equal(t.sentences, 3);
  assert.deepEqual(topWords("Budget budget plan budget plan the"), [["budget", 3], ["plan", 2]]);
});
