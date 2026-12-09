// Engines behind the Phase 3 data and developer tools.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as C from "../src/lib/tools/engines/csv.ts";
import * as D from "../src/lib/tools/engines/dataConvert.ts";
import * as K from "../src/lib/tools/engines/crypto.ts";
import * as W from "../src/lib/tools/engines/web.ts";
import * as N from "../src/lib/tools/engines/network.ts";
import * as G from "../src/lib/tools/engines/devgen.ts";
import * as H from "../src/lib/tools/engines/http.ts";
import * as M from "../src/lib/tools/engines/mock.ts";
import { parseUserAgent } from "../src/lib/tools/engines/userAgent.ts";
import { analyzeHar } from "../src/lib/tools/engines/har.ts";
import { tokenize, guessLang } from "../src/lib/tools/engines/highlight.ts";

const enc = new TextEncoder();

test("csv: quotes, embedded commas and new lines, escaped quotes", () => {
  const p = C.parseCsv('name,note\n"Shah, Asha","said ""hi""\nthen left"\nRavi,ok\n');
  assert.equal(p.delimiter, ",");
  assert.deepEqual(p.rows, [["name", "note"], ["Shah, Asha", 'said "hi"\nthen left'], ["Ravi", "ok"]]);
  assert.equal(C.writeCsv(p.rows), 'name,note\n"Shah, Asha","said ""hi""\nthen left"\nRavi,ok');
});

test("csv: detects semicolons and tabs, reports an unclosed quote", () => {
  assert.equal(C.detectDelimiter("a;b;c\n1;2,5;3\n4;5;6"), ";");
  assert.equal(C.detectDelimiter("a\tb\n1\t2"), "\t");
  assert.equal(C.parseCsv('a,b\n"open,1\n2,3').unclosedQuoteLine, 2);
});

test("csv: profile, dedupe, missing, split, merge, sort and validate", () => {
  const t = C.toTable(C.parseCsv("id,name,city,amount\n1,Asha,Pune,1200\n2,Ravi,,950.5\n3,asha ,Pune,1200\n4,Meera,Mumbai,N/A").rows, true);
  const amount = C.profileColumn(t, 3);
  assert.equal(amount.type, "number");
  assert.equal(amount.missing, 1);
  assert.equal(amount.max, 1200);
  const d = C.findDuplicates(t, { columns: [1, 2], ignoreCase: true, ignoreSpaces: true, keep: "first" });
  assert.equal(d.removed, 1);
  const m = C.handleMissing(t, { columns: [2], mode: "value", value: "Unknown", words: true });
  assert.equal(m.table.rows[1][2], "Unknown");
  const filled = C.handleMissing(t, { columns: [3], mode: "mean", value: "", words: true });
  assert.equal(filled.table.rows[3][3], String(Math.round(((1200 + 950.5 + 1200) / 3) * 1e6) / 1e6));
  const s = C.splitColumn({ header: ["name"], rows: [["Asha Shah"], ["Ravi"]] }, { column: 0, separator: "space", limit: 0, names: "first,last", keepOriginal: false, trim: true });
  assert.deepEqual(s.table.header, ["first", "last"]);
  assert.deepEqual(s.table.rows[1], ["Ravi", ""]);
  const mg = C.mergeColumns(s.table, { columns: [0, 1], separator: " ", name: "full", skipEmpty: true, removeOriginals: true });
  assert.deepEqual(mg.rows.map((r) => r[0]), ["Asha Shah", "Ravi"]);
  const sorted = C.sortFilter(t, { conditions: [{ column: 2, op: "equals", value: "pune" }], join: "all", sort: [{ column: 0, dir: "desc" }], ignoreCase: true });
  assert.deepEqual(sorted.rows.map((r) => r[0]), ["3", "1"]);
  // Numbers sort as numbers, not text.
  assert.ok(C.compareCells("9", "10") < 0);
  const problems = C.validate(t, { 0: { rule: "unique", arg: "", required: true }, 3: { rule: "number", arg: "", required: false } });
  assert.deepEqual(problems.map((p) => p.row), [5]);
});

test("csv: chart totals and aligned text", () => {
  const t = C.toTable(C.parseCsv("city,amount\nPune,10\nMumbai,5\nPune,7").rows, true);
  assert.deepEqual(C.chartData(t, { label: 0, value: 1, agg: "sum", sort: "value", limit: 0 }), [{ label: "Pune", value: 17 }, { label: "Mumbai", value: 5 }]);
  assert.match(C.alignedText(t), /^city    amount\n------  ------\nPune        10/);
});

test("data: CSV ⇄ JSON keeps leading zeros and nests dotted headers", () => {
  const r = D.csvToJson("pin,qty,ok,address.city\n007,3,true,Pune", { delimiter: "auto", header: true, types: true, shape: "objects", nest: true, indent: 0 });
  assert.equal(r.json, '[{"pin":"007","qty":3,"ok":true,"address":{"city":"Pune"}}]');
  const back = D.jsonToCsv('{"data":[{"a":1,"b":{"c":"x, y"},"tags":["p","q"]},{"a":2,"d":null}]}', { delimiter: ",", flatten: true, arrays: "join", header: true, bom: false });
  assert.equal(back.csv, 'a,b.c,tags,d\n1,"x, y",p; q,\n2,,,');
});

test("data: JSON → TypeScript, schema, SQL, IN, Markdown", () => {
  const ts = D.jsonToTypeScript('{"id":1,"tags":["a"],"owner":{"name":"Asha"},"items":[{"sku":"A","qty":1},{"sku":"B"}]}', { root: "Order", style: "interface", optional: true, readonly: false, exportAll: true });
  assert.match(ts, /export interface Order \{\n {2}id: number;\n {2}tags: string\[\];\n {2}owner: Owner;\n {2}items: Item\[\];\n\}/);
  assert.match(ts, /qty\?: number;/);
  const schema = JSON.parse(D.jsonSchema('{"email":"a@b.co","n":1.5}', { draft: "2020-12", required: true, formats: true, additional: true, examples: false }));
  assert.equal(schema.properties.email.format, "email");
  assert.deepEqual(schema.required, ["email", "n"]);
  const sql = D.csvToSql("id,name,joined\n1,O'Neil,2026-01-02\n2,,2026-02-03", { delimiter: "auto", table: "people", dialect: "postgres", batch: 100, emptyNull: true, types: true, createTable: true });
  assert.match(sql.sql, /CREATE TABLE people \(\n {2}id BIGINT,\n {2}name TEXT,\n {2}joined DATE\n\);/);
  assert.match(sql.sql, /\(1, 'O''Neil', '2026-01-02'\),\n {2}\(2, NULL, '2026-02-03'\);/);
  assert.equal(D.inClause("101\n102, 101\n103", { column: "id", quote: "auto", dedupe: true, chunk: 0, layout: "inline", not: false }).sql, "id IN (101, 102, 103)");
  assert.equal(D.inClause("a\nb\nc", { column: "code", quote: "auto", dedupe: true, chunk: 2, layout: "inline", not: false }).sql, "(code IN ('a', 'b')\n  OR code IN ('c'))");
  assert.equal(D.markdownTable("Item,Qty\nPen,3", { delimiter: "auto", align: "auto", pretty: true, header: true }).md, "| Item | Qty |\n| ---- | --: |\n| Pen  |   3 |");
});

test("data: TOML, JSONPath and SVG → JSX", async () => {
  const json = await D.tomlToJson('title = "App"\n[owner]\nname = "Asha"\nports = [8000, 8001]', 0);
  assert.equal(json, '{"title":"App","owner":{"name":"Asha","ports":[8000,8001]}}');
  assert.match(await D.jsonToToml('{"title":"App","owner":{"name":"Asha"}}'), /title = "App"\n\n\[owner\]\nname = "Asha"/);
  await assert.rejects(D.tomlToJson("a = ", 0), /line|Invalid|value/i);
  const m = await D.jsonPath('{"store":{"book":[{"author":"A","price":8},{"author":"B","price":12}]}}', "$.store.book[?(@.price < 10)].author");
  assert.deepEqual(m.map((x) => x.value), ["A"]);
  const jsx = D.svgToJsx('<svg width="24" class="i" viewBox="0 0 24 24"><path stroke-width="2" fill="#000" style="stroke-linecap:round" d="M0 0"/></svg>', { component: "my-icon", typescript: true, spreadProps: true, currentColor: true, removeDimensions: true, native: false });
  assert.match(jsx, /export function MyIcon\(props: SVGProps<SVGSVGElement>\)/);
  assert.match(jsx, /<svg className="i" viewBox="0 0 24 24" \{\.\.\.props\}>/);
  assert.match(jsx, /<path strokeWidth="2" fill="currentColor" style=\{\{ strokeLinecap: "round" \}\} d="M0 0" \/>/);
});

test("crypto: HMAC (RFC 4231 style vectors) incl. HMAC-MD5", async () => {
  const data = enc.encode("The quick brown fox jumps over the lazy dog");
  assert.equal(K.toHex(await K.hmac("SHA-256", enc.encode("key"), data)), "f7bc83f430538424b13298e6aa6fb143ef4d59a14946175997479dbc2d1a3cd8");
  assert.equal(K.toHex(await K.hmac("MD5", enc.encode("key"), data)), "80070713463e7749b90c2dc24911e275");
  assert.equal(K.toHex(await K.digest("MD5", enc.encode("abc"))), "900150983cd24fb0d6963f7d28e17f72");
});

test("crypto: JWT decode, verify (jwt.io sample) and sign", async () => {
  const token = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkpvaG4gRG9lIiwiaWF0IjoxNTE2MjM5MDIyfQ.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c";
  const d = K.decodeJwt(`Bearer ${token}`);
  assert.equal((d.payload as { name: string }).name, "John Doe");
  assert.equal((await K.verifyJwt(token, "your-256-bit-secret")).valid, true);
  assert.equal((await K.verifyJwt(token, "wrong")).valid, false);
  assert.equal(await K.signJwt({ alg: "HS256", typ: "JWT" }, { sub: "1234567890", name: "John Doe", iat: 1516239022 }, "your-256-bit-secret"), token);
  assert.equal(K.checkTimes({ exp: 100 }, 200_000).state, "expired");
  assert.throws(() => K.decodeJwt("a.b"), /three parts/);
});

test("crypto: ES256 and Ed25519 keys sign and verify; OpenSSH lines", async () => {
  const ec = await K.generateKeyPair("ec-p256", "me@laptop");
  assert.match(ec.sshPublic, /^ecdsa-sha2-nistp256 AAAA\S+ me@laptop$/);
  assert.match(ec.fingerprint, /^SHA256:[A-Za-z0-9+/]{43}$/);
  const jwt = await K.signJwt({ alg: "ES256", typ: "JWT" }, { sub: "x" }, ec.privatePem);
  assert.equal((await K.verifyJwt(jwt, ec.publicPem)).valid, true);
  assert.equal((await K.verifyJwt(jwt, JSON.stringify(ec.publicJwk))).valid, true);
  const rsa = await K.generateKeyPair("rsa-2048");
  assert.match(rsa.privatePkcs1!, /^-----BEGIN RSA PRIVATE KEY-----/);
  const rs = await K.signJwt({ alg: "RS256" }, { a: 1 }, rsa.privatePkcs1!);
  assert.equal((await K.verifyJwt(rs, rsa.publicPkcs1!)).valid, true);
  assert.match(rsa.sshPrivate, /^-----BEGIN OPENSSH PRIVATE KEY-----\nb3BlbnNzaC1rZXktdjEA/);
  if (await K.ed25519Supported()) {
    const ed = await K.generateKeyPair("ed25519");
    assert.match(ed.sshPublic, /^ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAI/);
  }
});

test("crypto: TOTP matches RFC 6238 and base32 round-trips", async () => {
  const secret = enc.encode("12345678901234567890");
  assert.equal((await K.totp(secret, 59_000, { digits: 8 })).code, "94287082");
  assert.equal((await K.totp(secret, 1111111109_000, { digits: 8 })).code, "07081804");
  assert.equal(K.base32Encode(secret), "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ");
  assert.deepEqual(K.base32Decode("gezd gnbv gy3t qojq gezd gnbv gy3t qojq"), secret);
  const o = K.parseOtpAuth("otpauth://totp/Fusion:asha%40example.com?secret=JBSWY3DPEHPK3PXP&issuer=Fusion&digits=6");
  assert.equal(o.account, "asha@example.com");
  assert.equal(K.otpAuthUri(o), "otpauth://totp/Fusion:asha%40example.com?secret=JBSWY3DPEHPK3PXP&issuer=Fusion");
});

test("web: clean, UTM, query strings and GitHub", () => {
  const c = W.cleanUrl("https://shop.example.com/p/1?utm_source=fb&id=7&fbclid=XYZ#top", { scope: "tracking", keep: "", removeHash: false, unwrap: true, canonical: false });
  assert.equal(c.url, "https://shop.example.com/p/1?id=7#top");
  assert.deepEqual(c.removed, ["utm_source", "fbclid"]);
  assert.equal(W.cleanUrl("https://www.google.com/url?q=https://example.com/a%3Fb%3D1&sa=D", { scope: "utm", keep: "", removeHash: false, unwrap: true, canonical: false }).url, "https://example.com/a?b=1");
  assert.equal(W.buildUtm({ url: "example.com/sale", source: "Newsletter", medium: "email", campaign: "Diwali Sale", term: "", content: "", id: "", lowercase: true, spaces: "underscore" }).url, "https://example.com/sale?utm_source=newsletter&utm_medium=email&utm_campaign=diwali_sale");
  assert.deepEqual(W.queryToObject(W.parseQuery("?a[b]=1&c[]=1&c[]=2&d=x&d=y").params), { a: { b: "1" }, c: ["1", "2"], d: ["x", "y"] });
  assert.equal(W.buildQuery([{ key: "q", value: "a b&c" }], { encoding: "form", skipEmpty: true, sort: false }), "q=a+b%26c");
  const g = W.parseGitHub("https://github.com/owner/repo/blob/main/src/app.ts#L10-L20");
  assert.equal(g.kind, "file");
  assert.equal(g.lines, "10-20");
  assert.ok(g.links.some(([l, u]) => l === "Raw file" && u === "https://raw.githubusercontent.com/owner/repo/main/src/app.ts"));
  assert.equal(W.parseGitHub("git@github.com:owner/repo.git").repo, "repo");
  assert.equal(W.parseUrl("https://xn--mnchen-3ya.de/").unicodeHost, "münchen.de");
});

test("network: subnets, splits, ranges and IPv6", () => {
  const s = N.subnetInfo("192.168.1.10/24");
  assert.equal(s.network, "192.168.1.0");
  assert.equal(s.broadcast, "192.168.1.255");
  assert.equal(s.first, "192.168.1.1");
  assert.equal(s.usable, 254n);
  assert.equal(s.mask, "255.255.255.0");
  assert.equal(s.wildcard, "0.0.0.255");
  assert.equal(s.hostBitsSet, true);
  assert.equal(s.type, "Private (RFC 1918)");
  assert.equal(N.subnetInfo("10.0.0.0 255.255.255.252").prefix, 30);
  assert.equal(N.subnetInfo("10.0.0.0/31").usable, 2n);
  const split = N.splitCidr("10.0.0.0/24", { count: 4 });
  assert.deepEqual(split.subnets.map(N.cidrText), ["10.0.0.0/26", "10.0.0.64/26", "10.0.0.128/26", "10.0.0.192/26"]);
  assert.equal(N.splitCidr("10.0.0.0/16", { hosts: 500 }).prefix, 23);
  const [a, b] = N.parseRange("192.168.1.10 - 192.168.1.20");
  assert.deepEqual(N.rangeToCidrs(a, b).map(N.cidrText), ["192.168.1.10/31", "192.168.1.12/30", "192.168.1.16/30", "192.168.1.20/32"]);
  assert.equal(N.formatIpv6(N.parseIpv6("2001:0db8:0000:0000:0000:ff00:0042:8329")), "2001:db8::ff00:42:8329");
  assert.equal(N.formatIpv6(N.parseIpv6("::ffff:192.0.2.1")), "::ffff:c000:201");
  assert.equal(N.subnetInfo("2001:db8::/32").type, "Documentation");
  assert.equal(N.ipFormats(N.parseIp("192.168.1.1")).decimal, "3232235777");
  assert.equal(N.formatIp(N.parseIp("3232235777")), "192.168.1.1");
  assert.equal(N.eui64("00:1A:2B:3C:4D:5E"), "21a:2bff:fe3c:4d5e");
  assert.throws(() => N.parseIpv4("192.168.01.1"), /leading zero/);
  assert.deepEqual(N.mergeCidrs([N.parseCidr("10.0.0.0/25"), N.parseCidr("10.0.0.128/25")]).map(N.cidrText), ["10.0.0.0/24"]);
});

test("devgen: semver bumps, ranges and comparisons", () => {
  const v = G.parseSemver("1.4.2-beta.1+build.7");
  assert.equal(G.formatSemver(G.bump(v, "patch")), "1.4.2");
  assert.equal(G.formatSemver(G.bump(v, "prerelease", "beta")), "1.4.2-beta.2");
  assert.equal(G.formatSemver(G.bump(G.parseSemver("1.4.2"), "minor")), "1.5.0");
  assert.equal(G.formatSemver(G.bump(G.parseSemver("1.4.2"), "premajor", "rc")), "2.0.0-rc.0");
  assert.ok(G.compareSemver(G.parseSemver("1.0.0-alpha"), G.parseSemver("1.0.0-alpha.1")) < 0);
  assert.ok(G.compareSemver(G.parseSemver("1.0.0-rc.1"), G.parseSemver("1.0.0")) < 0);
  const sat = (ver: string, r: string) => G.satisfies(G.parseSemver(ver), r);
  assert.equal(sat("1.9.0", "^1.2.3"), true);
  assert.equal(sat("2.0.0", "^1.2.3"), false);
  assert.equal(sat("0.2.5", "^0.2.3"), true);
  assert.equal(sat("0.3.0", "^0.2.3"), false);
  assert.equal(sat("1.3.0", "~1.2.3"), false);
  assert.equal(sat("1.5.0-beta", "^1.2.3"), false);
  assert.equal(sat("1.2.4-beta.2", ">=1.2.4-beta.1"), true);
  assert.equal(sat("1.2.9", "1.2.x"), true);
  assert.equal(sat("3.1.0", "1.x || >=3.0.0 <4"), true);
  assert.equal(sat("2.5.0", "1.0.0 - 2.4.9"), false);
  assert.equal(G.describeRange("^1.2.3"), "1.2.3 or later, below 2.0.0");
  assert.throws(() => G.parseSemver("1.2"), /missing parts/);
});

test("devgen: chmod, branch names, commits, .env, robots, JSON-LD", () => {
  const p = G.permsFromOctal("755");
  assert.equal(G.symbolicOf(p), "rwxr-xr-x");
  assert.equal(G.symbolicCommand(p), "u=rwx,g=rx,o=rx");
  assert.equal(G.octalOf(G.permsFromSymbolic("rwsr-xr-x")), "4755");
  assert.equal(G.symbolicOf(G.permsFromOctal("1777")), "rwxrwxrwt");
  assert.equal(G.branchName("Fix: the login button doesn't work on Safari!", { prefix: "fix", ticket: "PROJ-142", separator: "-", maxLength: 50, lowercase: true, dropStopwords: true }), "fix/proj-142-fix-login-button-doesnt-work-safari");
  const c = G.commitMessage({ type: "feat", scope: "billing", subject: "Add GST invoice export.", body: "", breaking: true, breakingNote: "", issues: "42", coAuthors: "", emoji: false });
  assert.equal(c.message, "feat(billing)!: add GST invoice export\n\nBREAKING CHANGE: add GST invoice export\nCloses #42");
  const env = G.parseEnv('A=1\nB = 2\nexport C="multi\nline"\nA=3\n9X=bad\nAPI_KEY=changeme\n');
  assert.deepEqual(env.entries.map((e) => e.key), ["A", "B", "C", "A", "9X", "API_KEY"]);
  assert.equal(env.entries[2].value, "multi\nline");
  const msgs = env.issues.map((i) => `${i.line}:${i.level}`);
  assert.ok(msgs.includes("2:warn") && msgs.includes("5:warn") && msgs.includes("6:error") && msgs.includes("7:warn"));
  const r = G.buildRobots([{ agents: "*", allow: "", disallow: "/admin\n/cart", crawlDelay: 0 }], { sitemaps: "https://example.com/sitemap.xml", blockAi: false, host: "" });
  assert.equal(r.text, "User-agent: *\nDisallow: /admin\nDisallow: /cart\n\nSitemap: https://example.com/sitemap.xml\n");
  const ld = G.buildJsonLd("FAQPage", { faq: "Q: Is it free?\nA: Yes.\n\nQ: Sign-in?\nA: No." });
  assert.match(ld.json, /"@type": "Question",\n\s+"name": "Is it free\?"/);
  assert.match(G.buildGitignore(["node", "macos"], "/uploads"), /# Node\.js\nnode_modules\/[\s\S]*# macOS\n\.DS_Store[\s\S]*# Project\n\/uploads\n$/);
});

test("http: parse cURL and write other clients", () => {
  const r = H.parseCurl(`curl 'https://api.example.com/v1/orders?x=1' -H 'Content-Type: application/json' -H "Authorization: Bearer abc" --data-raw '{"qty":2,"note":"it'\\''s"}' -sSL --compressed`);
  assert.equal(r.method, "POST");
  assert.equal(r.url, "https://api.example.com/v1/orders?x=1");
  assert.equal(H.getHeader(r, "authorization"), "Bearer abc");
  assert.equal(r.followRedirects, true);
  assert.match(H.toPython(r), /payload = \{\n {4}"qty": 2,\n {4}"note": "it's",\n\}/);
  assert.match(H.toPython(r), /requests\.post\("https:\/\/api\.example\.com\/v1\/orders\?x=1", headers=headers, json=payload, timeout=30\)/);
  assert.match(H.toFetch(r), /body: JSON\.stringify\(\{/);
  assert.match(H.toHttpie(r), /^http --follow POST 'https:\/\/api\.example\.com\/v1\/orders\?x=1' 'Authorization:Bearer abc' qty:=2 'note=it'\\''s'$/);
  const g = H.parseCurl("curl -G https://x.example/search -d q=pune -d page=2 -u asha:pw");
  assert.equal(g.method, "GET");
  assert.equal(g.url, "https://x.example/search?q=pune&page=2");
  assert.deepEqual(g.basicAuth, { user: "asha", pass: "pw" });
  assert.equal(H.toCurl(H.parseCurl("curl -XDELETE https://x.example/1")), "curl \\\n  -X DELETE \\\n  https://x.example/1");
});

test("mock: seeded rows and valid test checksums", () => {
  const fields = M.PRESETS.find((p) => p.id === "customers-in")!.fields.map((f) => ({ ...f, blanks: 0 }));
  const a = M.generateRows(fields, 5, { locale: "in", seed: 42 });
  assert.deepEqual(a, M.generateRows(fields, 5, { locale: "in", seed: 42 }));
  for (const row of a) {
    const g = String(row.gstin);
    assert.match(g, /^\d{2}[A-Z]{5}\d{4}[A-Z]\dZ[0-9A-Z]$/);
    assert.equal(M.gstinCheck(g.slice(0, 14)), g[14]);
    assert.match(String(row.phone), /^\+91 [6-9]\d{4} \d{5}$/);
  }
  assert.equal(M.gstinCheck("27AAPFU0939F1Z"), "V");
});

test("ua, har and highlight", () => {
  const ua = parseUserAgent("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0");
  assert.equal(ua.browser, "Microsoft Edge");
  assert.equal(ua.engine, "Blink");
  assert.equal(ua.device, "Desktop");
  assert.equal(parseUserAgent("Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1").osVersion, "18.1");
  assert.equal(parseUserAgent("Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; Googlebot/2.1; +http://www.google.com/bot.html)").bot, "Googlebot");
  const har = analyzeHar(JSON.stringify({ log: { creator: { name: "WebInspector" }, entries: [
    { startedDateTime: "2026-01-01T00:00:00.000Z", time: 120, request: { method: "GET", url: "https://a.example/", headers: [{ name: "Cookie", value: "s=1" }] }, response: { status: 200, content: { size: 30000, mimeType: "text/html" }, _transferSize: 29000, headers: [] }, timings: { wait: 100 } },
    { startedDateTime: "2026-01-01T00:00:00.100Z", time: 400, request: { method: "GET", url: "https://cdn.example/app.js", headers: [] }, response: { status: 404, content: { size: 10, mimeType: "application/javascript" }, _transferSize: 300, headers: [] }, timings: {} },
  ] } }));
  assert.equal(har.requests, 2);
  assert.equal(har.failed.length, 1);
  assert.equal(har.span, 500);
  assert.equal(har.secrets[0].header, "Cookie");
  assert.equal(har.uncompressed.length, 1);
  const lines = tokenize("const x = 'a'; // hi\nfn()", "javascript");
  assert.deepEqual(lines[0].filter((t) => t.kind !== "plain" || t.text.trim()).map((t) => t.kind), ["keyword", "plain", "punct", "string", "punct", "comment"]);
  assert.equal(lines[1][0].kind, "function");
  assert.equal(guessLang('{"a":1}'), "json");
});
