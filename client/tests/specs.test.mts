// Every tool page can load what it runs: tool pages load one module each, so the
// indexes that say which module serves which tool must match the modules.
import { test } from "node:test";
import assert from "node:assert/strict";
import { TOOLS } from "../src/lib/tools/registry.ts";
import { CUSTOM_TOOLS } from "../src/lib/tools/custom.ts";
import { SPEC_MODULE_IDS, SPEC_MODULE_OF } from "../src/components/tools/specModules.ts";
import { SPECS_BY_MODULE } from "../src/components/tools/allSpecs.ts";
import { WIDGET_MODULE_IDS, WIDGET_OF } from "../src/components/tools/widgets/index.ts";

const custom = new Set<string>(CUSTOM_TOOLS);

test("the spec index matches what each spec module defines", () => {
  assert.deepEqual(Object.keys(SPECS_BY_MODULE).sort(), [...SPEC_MODULE_IDS].sort());
  for (const [module, specs] of Object.entries(SPECS_BY_MODULE)) {
    for (const slug of Object.keys(specs)) assert.equal(SPEC_MODULE_OF[slug], module, `${slug} is defined in ${module} but indexed as ${SPEC_MODULE_OF[slug]}`);
  }
  for (const [slug, module] of Object.entries(SPEC_MODULE_OF)) assert.ok(SPECS_BY_MODULE[module][slug], `${slug} is indexed in ${module} but not defined there`);
});

test("every ready tool has exactly one thing to run", () => {
  for (const t of TOOLS.filter((t) => t.status === "ready" && !t.href)) {
    const ways = [custom.has(t.slug) && "custom", WIDGET_OF[t.slug] && "widget", SPEC_MODULE_OF[t.slug] && "spec"].filter(Boolean);
    assert.equal(ways.length, 1, `${t.slug}: ${ways.length ? ways.join(" + ") : "nothing"} serves it`);
  }
});

test("new-layout tools declare their layout and use a known widget module", () => {
  const slugs = new Set(TOOLS.map((t) => t.slug));
  for (const [slug, module] of Object.entries(WIDGET_OF)) {
    assert.ok(slugs.has(slug), `${slug} isn't in the registry`);
    assert.ok((WIDGET_MODULE_IDS as readonly string[]).includes(module), `${slug}: unknown module ${module}`);
    const layout = TOOLS.find((t) => t.slug === slug)!.layout;
    assert.ok(layout && layout !== "file", `${slug}: set a layout in the registry`);
  }
  for (const t of TOOLS.filter((t) => t.layout && t.layout !== "file")) assert.ok(WIDGET_OF[t.slug], `${t.slug} has layout ${t.layout} but no widget`);
});
