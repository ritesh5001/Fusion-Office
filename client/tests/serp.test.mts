// Search-result titles and descriptions for tool pages.
import { test } from "node:test";
import assert from "node:assert/strict";
import { serpDescription, serpTitle } from "../src/lib/seo/serp.ts";
import { TOOLS } from "../src/lib/tools/registry.ts";
import { contentFor } from "../src/lib/seo/toolContent.ts";
import { liveGuides } from "../src/lib/seo/guides.ts";
import { CLUSTERS } from "../src/lib/seo/clusters.ts";

test("title gets the longest trust tag that fits", () => {
  assert.equal(serpTitle("Merge PDF Online", "Fusion Office"), "Merge PDF Online | No Ads, No Sign-up");
  assert.equal(serpTitle("Thumbmark Maker – Thumb Impression to Transparent PNG", "Fusion Office"), "Thumbmark Maker – Thumb Impression to Transparent PNG | No Ads");
  const long = "A".repeat(62);
  assert.equal(serpTitle(long, "Fusion Office"), long);
});

test("description leads with the trust line and doesn't repeat sign-up", () => {
  assert.equal(serpDescription("Combine PDFs. Free, no sign-up, and nothing is uploaded.", true), "No ads · No sign-up · Unlimited. Combine PDFs. Free, and nothing is uploaded.");
  assert.equal(serpDescription("Build a resume. No sign-up, no watermark.", true), "No ads · No sign-up · Unlimited. Build a resume. No watermark.");
  assert.equal(serpDescription("A free alternative with no daily limit, no sign-up and tools in your browser.", true), "No ads · No sign-up · Unlimited. A free alternative with no daily limit and tools in your browser.");
  assert.equal(serpDescription("Edit PDFs. No sign-up and no watermarks.", true), "No ads · No sign-up · Unlimited. Edit PDFs. No watermarks.");
  assert.equal(serpDescription("Edit and sign. No sign-up.", true), "No ads · No sign-up · Unlimited. Edit and sign.");
  assert.equal(serpDescription("Summarize a PDF. Free AI summarizer, no sign-up.", false), "No ads · No sign-up · Free. Summarize a PDF. Free AI summarizer.");
});

test("every guide and category snippet is clean", () => {
  for (const x of [...liveGuides(), ...CLUSTERS]) {
    const d = serpDescription(x.description, true);
    assert.equal((d.match(/sign-?up/gi) ?? []).length, 1, d);
    assert.doesNotMatch(d, /\.\.|,\.|,$|\s,/, d);
  }
});

test("every tool's search snippet is clean", () => {
  for (const t of TOOLS) {
    const c = contentFor(t);
    const title = serpTitle(c.title, "Fusion Office");
    const d = serpDescription(c.description, t.runs === "browser");
    assert.ok(title.length <= 69, `${t.slug}: title too long`);
    assert.equal((d.match(/sign-?up/gi) ?? []).length, 1, `${t.slug}: ${d}`);
    assert.doesNotMatch(d, /\.\.|,\.|,$|\s,/, `${t.slug}: ${d}`);
    if (t.runs !== "browser") assert.doesNotMatch(d, /Unlimited/, t.slug);
  }
});
