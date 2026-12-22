/**
 * Packs the website's production build into the Mac app, so every tool that
 * runs on the device works offline.
 *
 * Reads client/.next (run `npm run build -w client` first) and client/public,
 * and writes build/site:
 *   - pages as <path>.html and <path>.rsc (index for "/"), as Next pre-rendered them
 *   - /_next/static/** and everything in public/
 *   - text files gzip-compressed (<file>.gz) to keep the app small; the app's
 *     built-in server sends them with Content-Encoding: gzip
 *   - headers.json: the site's security headers per path (from routes-manifest)
 *   - routes.json: which screen a file opened on the Mac goes to
 */
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const ROOT = path.resolve(here, "../..");
const CLIENT = path.join(ROOT, "client");
const NEXT = path.join(CLIENT, ".next");
const OUT = path.resolve(here, "../build/site");

if (!fs.existsSync(path.join(NEXT, "BUILD_ID"))) {
  console.error("No website build found. Run `npm run build -w client` in the repo root first.");
  process.exit(1);
}

/** Text formats worth compressing; images, video and wasm-adjacent binaries are left alone. */
const COMPRESS = new Set([".html", ".rsc", ".js", ".mjs", ".css", ".json", ".svg", ".txt", ".map", ".xml", ".webmanifest", ".wasm"]);
/** Verification files and the like that mean nothing inside the app. */
const SKIP_PUBLIC = [/^google[0-9a-f]+\.html$/, /^[0-9a-f]{32}\.txt$/, /\.DS_Store$/, /^testimonials\//];

let files = 0;
let rawBytes = 0;
let outBytes = 0;

function put(rel, buf) {
  const ext = path.extname(rel).toLowerCase();
  const dest = path.join(OUT, rel);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  rawBytes += buf.length;
  files++;
  if (COMPRESS.has(ext) && buf.length > 512) {
    const gz = zlib.gzipSync(buf, { level: 9 });
    fs.writeFileSync(dest + ".gz", gz);
    outBytes += gz.length;
  } else {
    fs.writeFileSync(dest, buf);
    outBytes += buf.length;
  }
}

function walk(dir, fn, base = dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, fn, base);
    else fn(full, path.relative(base, full).split(path.sep).join("/"));
  }
}

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

// 1. Static assets: /_next/static/**
walk(path.join(NEXT, "static"), (full, rel) => put(`_next/static/${rel}`, fs.readFileSync(full)));

// 2. public/
walk(path.join(CLIENT, "public"), (full, rel) => {
  if (!SKIP_PUBLIC.some((re) => re.test(rel))) put(rel, fs.readFileSync(full));
});

// 3. Pre-rendered pages and route outputs (manifest, icon) from .next/server/app.
const APP = path.join(NEXT, "server", "app");
const bodies = {};
walk(APP, (full, rel) => {
  // Admin and invite-only pages stay on the website.
  if (/^(x-admin|testers|dashboard|coming-soon)(\/|\.|$)/.test(rel)) return;
  if (rel.endsWith(".html") || rel.endsWith(".rsc")) {
    put(rel, fs.readFileSync(full));
  } else if (rel.endsWith(".body")) {
    // Route handlers (manifest.webmanifest, icon.svg, ...): keep with their content type.
    const meta = JSON.parse(fs.readFileSync(full.replace(/\.body$/, ".meta"), "utf8"));
    const name = rel.replace(/\.body$/, "");
    if (/(^|\/)(sitemap|robots|opengraph-image|twitter-image)/.test(name)) return;
    put(name, fs.readFileSync(full));
    bodies["/" + name] = meta.headers?.["content-type"] ?? "application/octet-stream";
  }
});

// 4. Security headers per path, as on the website (HSTS means nothing on a local address).
const manifest = require(path.join(NEXT, "routes-manifest.json"));
const headers = manifest.headers.map((h) => ({
  regex: h.regex,
  headers: Object.fromEntries(h.headers.filter((x) => x.key !== "Strict-Transport-Security").map((x) => [x.key, x.value])),
}));
fs.writeFileSync(path.join(OUT, "headers.json"), JSON.stringify({ rules: headers, types: bodies }));

// 5. File routing for files opened on the Mac.
const { EDITORS, MEDIA } = require("./routes.cjs");
fs.writeFileSync(path.join(OUT, "routes.json"), JSON.stringify({ editors: EDITORS, media: MEDIA }));

const mb = (n) => (n / 1024 / 1024).toFixed(1) + " MB";
console.log(`Packed ${files} files: ${mb(rawBytes)} -> ${mb(outBytes)} in build/site`);
