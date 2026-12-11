// PDF reports shared by the website's inspectors and the mobile app.
import { test } from "node:test";
import assert from "node:assert/strict";
import { PDFDocument, StandardFonts } from "pdf-lib";
import { dimensionsReport, fontsReport, versionReport } from "../src/lib/tools/processors/pdfReports.ts";

async function sample() {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  doc.addPage([595.28, 841.89]).drawText("A4 page", { x: 40, y: 780, font });
  doc.addPage([595.28, 841.89]);
  doc.addPage([612, 792]).drawText("Letter page", { x: 40, y: 740, font });
  return doc.save();
}

test("page sizes: groups A4 and Letter, with the right page ranges", async () => {
  const r = await dimensionsReport(await sample());
  assert.match(r.alerts![0].text, /2 different page sizes in 3 pages/);
  const titles = r.sections.map((s) => s.title);
  assert.ok(titles.some((t) => /^A4/.test(t)) && titles.some((t) => /^Letter/.test(t)), titles.join(" | "));
  const a4 = r.sections.find((s) => /^A4/.test(s.title))!;
  assert.deepEqual(a4.rows[0], ["Pages", "1–2 (2)"]);
  assert.deepEqual(a4.rows[1], ["Millimetres", "210 × 297 mm"]);
});

test("version and fonts: plain text values", async () => {
  const bytes = await sample();
  const v = await versionReport(bytes);
  assert.match(v.alerts![0].text, /^PDF 1\.\d/);
  assert.deepEqual(v.sections.find((s) => s.title === "File")!.rows.at(-1), ["Pages", "3"]);
  const f = await fontsReport(bytes);
  assert.equal(f.sections[0].title.replace(/^[A-Z]{6}\+/, ""), "Helvetica");
  assert.ok(f.sections.every((s) => s.rows.every(([k, val]) => typeof k === "string" && typeof val === "string")));
});

test("not a PDF: a readable warning instead of a crash", async () => {
  const r = await dimensionsReport(new TextEncoder().encode("hello"));
  assert.equal(r.alerts![0].tone, "warn");
  assert.equal(r.sections.length, 0);
});
