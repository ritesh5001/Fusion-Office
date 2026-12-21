// HTTP client: request building, failures, response views, history and the sender frame's headers.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buildRequest, explainFailure, fullUrl, newRequest, pushHistory, splitUrl, toSpec, viewBody, withoutSecrets } from "../src/lib/tools/engines/httpClient.ts";
import { toCurl } from "../src/lib/tools/engines/http.ts";

const req = (p: Partial<ReturnType<typeof newRequest>>) => ({ ...newRequest(), ...p });

test("URL: scheme added, enabled query rows appended, API key in the query", () => {
  assert.equal(fullUrl(req({ url: "api.example.com/v1" })), "https://api.example.com/v1");
  const u = fullUrl(req({ url: "https://x.dev/s?a=1", params: [{ on: true, key: "q", value: "a b" }, { on: false, key: "off", value: "1" }], auth: "apikey", apiKeyIn: "query", apiKeyName: "key", apiKeyValue: "K1" }));
  assert.equal(u, "https://x.dev/s?a=1&q=a+b&key=K1");
  assert.deepEqual(splitUrl("https://x.dev/s?a=1&b=two#top"), { base: "https://x.dev/s#top", params: [{ on: true, key: "a", value: "1" }, { on: true, key: "b", value: "two" }] });
});

test("headers: forbidden ones dropped with a warning, auth added, invalid names refused", () => {
  const b = buildRequest(req({ url: "https://x.dev", headers: [{ on: true, key: "Cookie", value: "a=1" }, { on: true, key: "Accept", value: "application/json" }, { on: true, key: "bad name", value: "x" }], auth: "basic", user: "ana", pass: "pässword" }));
  assert.deepEqual(b.headers[0], ["Accept", "application/json"]);
  assert.ok(b.warnings.some((w) => w.includes("Cookie")));
  assert.ok(b.errors.some((e) => e.includes("bad name")));
  const auth = b.headers.find(([k]) => k === "Authorization")![1];
  assert.equal(new TextDecoder().decode(Uint8Array.from(atob(auth.slice(6)), (c) => c.charCodeAt(0))), "ana:pässword");
  const bearer = buildRequest(req({ url: "https://x.dev", auth: "bearer", token: " abc " }));
  assert.deepEqual(bearer.headers, [["Authorization", "Bearer abc"]]);
});

test("bodies: JSON gets a Content-Type, form is encoded, GET with a body is refused, multipart drops Content-Type", () => {
  const j = buildRequest(req({ method: "POST", url: "https://x.dev", bodyKind: "json", body: '{"a":1}' }));
  assert.equal(j.body, '{"a":1}');
  assert.deepEqual(j.headers, [["Content-Type", "application/json"]]);
  assert.ok(buildRequest(req({ method: "POST", url: "https://x.dev", bodyKind: "json", body: "{bad" })).warnings.length);
  const f = buildRequest(req({ method: "POST", url: "https://x.dev", bodyKind: "form", fields: [{ on: true, key: "name", value: "A & B" }, { on: true, key: "n", value: "1" }] }));
  assert.equal(f.body, "name=A%20%26%20B&n=1");
  assert.ok(buildRequest(req({ method: "GET", url: "https://x.dev", bodyKind: "json", body: "{}" })).errors.length);
  const m = buildRequest(req({ method: "POST", url: "https://x.dev", bodyKind: "multipart", headers: [{ on: true, key: "Content-Type", value: "multipart/form-data" }] }));
  assert.equal(m.headers.length, 0);
  assert.ok(buildRequest(req({ url: "ftp://x.dev" })).errors.length);
  assert.ok(buildRequest(req({ url: "" })).errors.length);
});

test("copy as cURL carries the method, headers, basic auth and multipart files", () => {
  const r = req({ method: "POST", url: "https://x.dev/up", bodyKind: "multipart", fields: [{ on: true, key: "title", value: "Report" }], auth: "basic", user: "u", pass: "p" });
  const curl = toCurl(toSpec(r, ["a.pdf"]), { multiline: false });
  assert.match(curl, /-u '?u:p'?/);
  assert.match(curl, /-F '?title=Report'?/);
  assert.match(curl, /-F '?file=@a.pdf'?/);
  assert.doesNotMatch(curl, /Authorization/);
});

test("failures are explained from the URL", () => {
  assert.match(explainFailure("network", "http://example.com/x", "https:").title, /http:\/\//);
  assert.match(explainFailure("network", "http://localhost:3000/api", "https:").title, /local address/);
  assert.match(explainFailure("network", "https://api.example.com", "https:").reasons[0], /CORS/);
  assert.match(explainFailure("timeout", "https://api.example.com").title, /in time/);
});

test("response bodies: JSON pretty-printed, text, images and binary told apart", () => {
  const enc = new TextEncoder();
  const j = viewBody(enc.encode('{"a":[1,2]}'), "application/json; charset=utf-8");
  assert.equal(j.kind, "json");
  assert.equal(j.kind === "json" && j.text, '{\n  "a": [\n    1,\n    2\n  ]\n}');
  assert.equal(viewBody(enc.encode("[1]"), "").kind, "json");
  const h = viewBody(enc.encode("<p>hi</p>"), "text/html");
  assert.equal(h.kind === "text" && h.lang, "html");
  assert.equal(viewBody(new Uint8Array([137, 80, 78, 71]), "image/png").kind, "image");
  assert.equal(viewBody(new Uint8Array([0, 1, 2, 3, 255]), "application/octet-stream").kind, "binary");
  assert.equal(viewBody(new Uint8Array(), "text/plain").kind, "empty");
});

test("history keeps one entry per request, newest first, without secrets", () => {
  let h = pushHistory([], { at: 1, method: "GET", url: "https://a", request: newRequest() });
  h = pushHistory(h, { at: 2, method: "GET", url: "https://b", request: newRequest() });
  h = pushHistory(h, { at: 3, method: "GET", url: "https://a", request: newRequest() });
  assert.deepEqual(h.map((x) => x.url), ["https://a", "https://b"]);
  const safe = withoutSecrets(req({ url: "https://u:p@x.dev/?api_key=S&page=2", token: "T", pass: "P", apiKeyValue: "K", headers: [{ on: true, key: "Authorization", value: "Bearer T" }, { on: true, key: "Accept", value: "json" }], params: [{ on: true, key: "access_token", value: "S" }] }));
  assert.equal(safe.url, "https://x.dev/?api_key=&page=2");
  assert.equal(safe.token + safe.pass + safe.apiKeyValue, "");
  assert.deepEqual(safe.headers.map((x) => x.value), ["", "json"]);
  assert.equal(safe.params[0].value, "");
});

test("only the sender frame may reach other sites, and it's sandboxed", () => {
  const cfg = readFileSync(new URL("../next.config.ts", import.meta.url), "utf8");
  assert.match(cfg, /connect-src 'self' \$\{apiOrigin\}/, "the site-wide policy keeps connect-src to this site");
  assert.match(cfg, /"connect-src http: https:"/);
  assert.match(cfg, /"sandbox allow-scripts"/);
  assert.match(cfg, /"frame-ancestors 'self'"/);
  assert.ok(cfg.includes("source: `/((?!api/|http-frame\\\\.|${PLAYER_PAGES.map((p) => `tools/${p}$`).join(\"|\")}).*)`"), "the strict headers skip the frame and the player pages, so the policies don't stack");
  // The player pages widen only media-src and connect-src, to https: (videos and HLS segments on other sites).
  assert.match(cfg, /csp\.replace\("media-src 'self' blob: data:", "media-src 'self' blob: data: https:"\)\.replace\("connect-src 'self'", "connect-src 'self' https:"\)/);
  assert.match(cfg, /const PLAYER_PAGES = \["video-player", "mp4-player", "mkv-player", "m3u8-player"\];/);
  const js = readFileSync(new URL("../public/http-frame.js", import.meta.url), "utf8");
  assert.match(js, /event\.source !== window\.parent \|\| event\.origin !== site/);
  assert.match(js, /credentials: "omit"/);
});
