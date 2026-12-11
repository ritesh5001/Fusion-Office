// Files handed to a tool page: from the homepage (handFiles) and from the mobile app (window.__foFiles).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { handFiles, takeFiles } from "../src/lib/tools/handoff.ts";
import { HIDDEN_IN_APP } from "../src/lib/tools/appHidden.ts";
import { TOOLS } from "../src/lib/tools/registry.ts";

type W = { location: { pathname: string }; __foFiles?: File[] | null; __foFilesTaken?: () => void };
const win = { location: { pathname: "/tools/merge-pdf" } } as W;
(globalThis as unknown as { window: W }).window = win;
const pdf = (name: string) => new File([new Uint8Array([37, 80, 68, 70])], name, { type: "application/pdf" });

test("app files: taken once, and the app is told they were taken", () => {
  let told = 0;
  win.__foFiles = [pdf("a.pdf"), pdf("b.pdf")];
  win.__foFilesTaken = () => void told++;
  assert.deepEqual(takeFiles()?.map((f) => f.name), ["a.pdf", "b.pdf"]);
  assert.equal(told, 1);
  assert.equal(takeFiles(), null);
});

test("homepage files: only the page they were meant for takes them", () => {
  handFiles("/tools/split-pdf?x=1", [pdf("c.pdf")]);
  assert.equal(takeFiles(), null);
  win.location.pathname = "/tools/split-pdf";
  assert.deepEqual(takeFiles()?.map((f) => f.name), ["c.pdf"]);
  assert.equal(takeFiles(), null);
});

test("tools hidden in the app exist, and the folder button is hidden only in app mode", () => {
  for (const slug of HIDDEN_IN_APP) assert.ok(TOOLS.some((t) => t.slug === slug), slug);
  assert.match(readFileSync(new URL("../src/app/globals.css", import.meta.url), "utf8"), /:root\[data-embed="app"\] \.app-hide \{ display: none !important; \}/);
  assert.match(readFileSync(new URL("../src/components/tools/widgets/fileTools.tsx", import.meta.url), "utf8"), /"btn app-hide"[^\n]{0,120}dir\.current\?\.click\(\)/);
});
