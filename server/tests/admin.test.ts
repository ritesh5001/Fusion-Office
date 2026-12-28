import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";

process.env.ADMIN_PASSWORD = "correct horse";
process.env.AUTH_SECRET = "test-secret";
const { createApp } = await import("../src/app.js");

let server: Server;
let base = "";
before(async () => {
  server = createApp().listen(0);
  await new Promise((r) => server.once("listening", r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/admin`;
});
after(() => server.close());

const login = (password: string, headers: Record<string, string> = {}) =>
  fetch(`${base}/login`, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify({ password }) });
const cookies = (res: Response) => res.headers.getSetCookie().map((c) => c.split(";")[0]);

test("sign-in limits can't be dodged, and never lock out the owner's browser", async () => {
  // The owner signs in once: a session cookie and a known-browser cookie.
  const first = await login("correct horse", { "cf-connecting-ip": "10.0.0.1" });
  assert.equal(first.status, 200);
  for (const c of first.headers.getSetCookie()) assert.match(c, /HttpOnly/i);
  const device = cookies(first).find((c) => c.startsWith("fo_admin_device="))!;
  assert.ok(device);

  // The known-browser cookie is not a session.
  const asSession = device.replace("fo_admin_device=", "fo_admin=");
  assert.equal((await fetch(`${base}/feedback`, { headers: { cookie: device } })).status, 401);
  assert.equal((await fetch(`${base}/feedback`, { headers: { cookie: asSession } })).status, 401);

  // A made-up X-Forwarded-For doesn't give more attempts, even with the right password.
  for (let i = 0; i < 5; i++) assert.equal((await login("wrong", { "cf-connecting-ip": "10.0.0.2", "x-forwarded-for": `1.1.1.${i}` })).status, 401);
  const blocked = await login("correct horse", { "cf-connecting-ip": "10.0.0.2", "x-forwarded-for": "1.1.1.99" });
  assert.equal(blocked.status, 429);
  assert.ok(Number(blocked.headers.get("retry-after")) > 0);
  // Someone else is unaffected.
  assert.equal((await login("correct horse", { "cf-connecting-ip": "10.0.0.3" })).status, 200);

  // Many addresses together use up the site-wide allowance.
  for (let i = 0; i < 45; i++) assert.equal((await login("wrong", { "cf-connecting-ip": `10.1.0.${i}` })).status, 401);
  assert.equal((await login("correct horse", { "cf-connecting-ip": "10.2.0.1" })).status, 429);

  // The owner's browser still gets in; a forged one doesn't.
  assert.equal((await login("correct horse", { "cf-connecting-ip": "10.2.0.1", cookie: device })).status, 200);
  assert.equal((await login("correct horse", { "cf-connecting-ip": "10.2.0.1", cookie: "fo_admin_device=abc.def" })).status, 429);
  // A stolen known-browser cookie doesn't allow unlimited guessing either.
  for (let i = 0; i < 5; i++) assert.equal((await login("wrong", { cookie: device })).status, 401);
  assert.equal((await login("correct horse", { cookie: device })).status, 429);
});
