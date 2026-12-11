import { test } from "node:test";
import assert from "node:assert/strict";
import type { Server } from "node:http";
import { parseCrash } from "../src/routes/crash.js";
import { createApp } from "../src/app.js";

test("parseCrash keeps known fields, trimmed, and drops the rest", () => {
  const r = parseCrash({ kind: "render", message: " Cannot read x ", stack: "a\u0001b".repeat(3000), route: "/tool/merge-pdf", app: "1.2.0", platform: "android", os: "14", file: "secret.pdf", email: "a@b.c" });
  assert.equal(r.kind, "render");
  assert.equal(r.message, "Cannot read x");
  assert.equal(r.stack!.length, 4000);
  assert.ok(!r.stack!.includes("\u0001"));
  assert.equal(r.route, "/tool/merge-pdf");
  assert.equal(r.platform, "android");
  assert.ok(!("file" in r) && !("email" in r));
});

test("parseCrash rejects empty reports and odd values", () => {
  assert.throws(() => parseCrash({}), /needs a message/);
  const r = parseCrash({ message: "x", kind: "nope", route: "https://evil.example", platform: "windows" });
  assert.equal(r.kind, "error");
  assert.equal(r.route, null);
  assert.equal(r.platform, null);
});

test("POST /api/crash logs the report and answers 202", async () => {
  const server: Server = createApp().listen(0);
  await new Promise((r) => server.once("listening", r));
  const { port } = server.address() as { port: number };
  const logged: string[] = [];
  const orig = console.error;
  console.error = (...a: unknown[]) => void logged.push(a.join(" "));
  try {
    const ok = await fetch(`http://127.0.0.1:${port}/api/crash`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ message: "boom", app: "1.2.0" }) });
    assert.equal(ok.status, 202);
    assert.ok(logged.some((l) => l.startsWith("[app-crash] ") && l.includes('"message":"boom"')));
    const bad = await fetch(`http://127.0.0.1:${port}/api/crash`, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
    assert.equal(bad.status, 400);
  } finally {
    console.error = orig;
    server.close();
  }
});
