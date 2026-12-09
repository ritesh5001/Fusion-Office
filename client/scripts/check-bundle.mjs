// Performance budget: JavaScript (gzipped) a first visit to each page downloads.
// Run after `next build`:  npm run check:bundle
// Tool pages load only the code of the tool they show (see components/tools/ToolClient.tsx),
// so a tool page creeping towards the budget usually means something imports a
// whole spec or widget module statically.
import { readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";

/** Budgets in kB (gzipped), measured from the build manifest. */
const BUDGETS = {
  "/tools/[slug]/page": 200,
  "/tools/page": 200,
  "/page": 220,
  "/calculators/page": 185,
};

const manifest = JSON.parse(readFileSync(".next/app-build-manifest.json", "utf8")).pages;
const kb = (files) => files.reduce((n, f) => n + gzipSync(readFileSync(`.next/${f}`)).length, 0) / 1024;

let failed = false;
for (const [page, budget] of Object.entries(BUDGETS)) {
  if (!manifest[page]) {
    console.error(`✖ ${page}: not in the build`);
    failed = true;
    continue;
  }
  const files = [...new Set([...(manifest["/layout"] ?? []), ...manifest[page]])].filter((f) => f.endsWith(".js"));
  const size = kb(files);
  const ok = size <= budget;
  failed ||= !ok;
  console.log(`${ok ? "✔" : "✖"} ${page.padEnd(22)} ${size.toFixed(1).padStart(6)} kB  (budget ${budget} kB)`);
}
process.exit(failed ? 1 : 0);
