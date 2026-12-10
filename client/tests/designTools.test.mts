// Phase 5 engines: colour, CSS generators, fluid sizing, social text, SVG and fonts.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { inflateSync } from "node:zlib";
import { contrastRatio, fixContrast, formats, harmony, parseColor, parseColorList, rgbToOklch, oklchToRgb, shadeScale, toHex, wcag, scaleCode } from "../src/lib/tools/engines/color.ts";
import { blobRadius, boxShadowCss, buttonCss, cssToStyle, gridCss, gridTailwind, parseAreas, radiusShorthand, radiusTailwind, smoothShadow, softUi, svgDataUrl, grainSvg, tracks, ruleBody } from "../src/lib/tools/engines/cssgen.ts";
import { clampAt, fluidClamp, goldenSplit, snap, typeScale, viewportUnits, zoomSafe, PHI } from "../src/lib/tools/engines/fluid.ts";
import { countFor, formatCaption, formatHashtags, formatLineBreaks, smsSegments, splitThread, toHashtag, BLANK } from "../src/lib/tools/engines/social.ts";
import { inspectSvg } from "../src/lib/tools/engines/svg.ts";
import { coverage, readFont } from "../src/lib/tools/engines/fontInfo.ts";

const c = (s: string) => {
  const v = parseColor(s);
  assert.ok(v, `parses ${s}`);
  return v!;
};

test("colours parse from every common notation to the same value", () => {
  for (const s of ["#ff6600", "#f60", "ff6600", "rgb(255, 102, 0)", "rgb(255 102 0)", "rgb(100% 40% 0%)", "hsl(24 100% 50%)", "hsl(24deg, 100%, 50%)", "hsv(24, 100%, 100%)", "hwb(24 0% 0%)"]) assert.equal(toHex(c(s)), "#ff6600", s);
  assert.equal(toHex(c("rebeccapurple")), "#663399");
  assert.equal(c("#ff660080").a, 0.502);
  assert.equal(c("rgb(0 0 0 / 50%)").a, 0.5);
  assert.equal(parseColor("nonsense"), null);
  assert.equal(parseColor("rgb(1,2)"), null);
});

test("OKLCH round-trips and out-of-gamut colours are mapped in", () => {
  for (const hex of ["#ff6600", "#123456", "#ffffff", "#000000", "#7f5af0"]) assert.equal(toHex(oklchToRgb(rgbToOklch(c(hex)))), hex);
  const ok = rgbToOklch(c("#ffffff"));
  assert.ok(Math.abs(ok.l - 1) < 0.001 && ok.c < 0.001);
  assert.equal(toHex(c("oklch(62.8% 0.2577 29.23)")), "#ff0000");
  const wild = oklchToRgb({ l: 0.7, c: 0.4, h: 150 });
  assert.ok([wild.r, wild.g, wild.b].every((v) => v >= 0 && v <= 255));
  const f = formats(c("#ff0000"));
  assert.equal(f.name, "red");
  assert.equal(f.hsl, "hsl(0 100% 50%)");
  assert.match(f.oklch, /^oklch\(62\.8% 0\.258 29\.2\)$/);
});

test("WCAG contrast matches the published reference values", () => {
  assert.equal(Math.round(contrastRatio(c("#000"), c("#fff")) * 100) / 100, 21);
  assert.equal(Math.round(contrastRatio(c("#777777"), c("#ffffff")) * 100) / 100, 4.48);
  const w = wcag(c("#767676"), c("#ffffff"));
  assert.equal(w.ratio, 4.54);
  assert.ok(w.aaNormal && !w.aaaNormal);
  assert.ok(!wcag(c("#777777"), c("#ffffff")).aaNormal, "4.48 fails AA");
  const fixed = fixContrast(c("#888888"), c("#ffffff"), 4.5)!;
  assert.ok(contrastRatio(fixed, c("#ffffff")) >= 4.5);
  assert.ok(rgbToOklch(fixed).l < rgbToOklch(c("#888888")).l, "darkened, not lightened");
  assert.equal(fixContrast(c("#808080"), c("#808080"), 21), null);
});

test("shade scales keep the input on its nearest step and run light to dark", () => {
  const s = shadeScale(c("#3b82f6"));
  assert.equal(s.length, 11);
  const base = s.find((x) => x.base)!;
  assert.equal(base.hex, "#3b82f6");
  for (let i = 1; i < s.length; i++) assert.ok(s[i].oklch.l < s[i - 1].oklch.l, `step ${s[i].step} darker than ${s[i - 1].step}`);
  for (const x of s) assert.ok(Math.abs(((x.oklch.h - base.oklch.h + 540) % 360) - 180) < 8 || x.oklch.c < 0.02, `hue kept at ${x.step}`);
  assert.match(scaleCode("Brand Blue", s, "theme"), /--color-brand-blue-500: /);
  assert.match(scaleCode("x", s, "v3"), /"950": "#/);
});

test("harmonies rotate the hue and keep the base colour", () => {
  const h = harmony(c("#ff0000"), "complementary");
  assert.deepEqual(h, ["#ff0000", "#00ffff"]);
  assert.equal(harmony(c("#ff0000"), "triadic")[1], "#00ff00");
  assert.equal(harmony(c("#336699"), "monochrome")[2], "#336699");
  assert.deepEqual(parseColorList("#fff, red\nrgb(0 0 255) and #ffffff").map((x) => toHex(x.color)), ["#ffffff", "#ff0000", "#0000ff"]);
});

test("CSS generators: shadows, radius shorthand, blobs and soft UI", () => {
  const layers = smoothShadow({ layers: 4, distance: 20, blur: 40, alpha: 0.2, color: "#000000", angle: 90 });
  assert.equal(layers.length, 4);
  assert.equal(layers[3].y, 20);
  assert.ok(layers[0].y < layers[3].y);
  assert.match(boxShadowCss(layers), /^0 1\.25px 2\.5px 0 rgb\(0 0 0 \/ 0\.1\)/);
  assert.equal(radiusShorthand({ tl: 8, tr: 8, br: 8, bl: 8 }), "8px");
  assert.equal(radiusShorthand({ tl: 8, tr: 0, br: 8, bl: 0 }), "8px 0");
  assert.equal(radiusShorthand({ tl: 1, tr: 2, br: 3, bl: 2 }), "1px 2px 3px");
  assert.equal(radiusTailwind({ tl: 8, tr: 8, br: 8, bl: 8 }), "rounded-lg");
  assert.equal(radiusTailwind({ tl: 10, tr: 0, br: 0, bl: 0 }), "rounded-tl-[10px] rounded-tr-none rounded-br-none rounded-bl-none");
  const blob = blobRadius(42, 60);
  assert.equal(blob, blobRadius(42, 60), "same seed, same blob");
  const [a, b] = blob.split("/").map((h) => h.trim().split(" ").map((p) => parseInt(p)));
  assert.equal(a[0] + a[1], 100);
  assert.equal(b[1] + b[2], 100);
  assert.equal(blobRadius(7, 0), "50% 50% 50% 50% / 50% 50% 50% 50%");
  const soft = softUi({ color: "#e0e0e0", distance: 10, blur: 20, intensity: 10, radius: 30, shape: "pressed", light: 0 });
  assert.match(soft.css, /inset 10px 10px 20px #c7c7c7/);
  assert.match(soft.css, /inset -10px -10px 20px #fafafa/);
});

test("buttons have every state and previews read the declarations", () => {
  const css = buttonCss({ style: "solid", color: "#2563eb", color2: "#2cb67d", text: "", padX: 20, padY: 10, radius: 8, size: 16, weight: 600, shadow: false });
  for (const s of [".btn {", ".btn:hover {", ".btn:active {", ".btn:focus-visible {", ".btn:disabled {"]) assert.ok(css.includes(s), s);
  const style = cssToStyle(ruleBody(css, ".btn"));
  assert.equal(style.padding, "10px 20px");
  assert.equal(style.borderRadius, "8px");
  assert.equal(style.color, "#ffffff");
  assert.equal(cssToStyle("-webkit-backdrop-filter: blur(4px);").WebkitBackdropFilter, "blur(4px)");
});

test("grain and grids", () => {
  const svg = grainSvg({ frequency: 0.8, octaves: 3, opacity: 40, size: 200, mono: true });
  assert.match(svg, /feTurbulence type="fractalNoise" baseFrequency="0.8" numOctaves="3"/);
  const url = svgDataUrl(svg);
  assert.ok(url.startsWith(`url("data:image/svg+xml,%3Csvg`) && !url.includes("#") && !url.includes(`"/>`));
  assert.equal(tracks(["1fr", "1fr", "1fr"]), "repeat(3, 1fr)");
  assert.equal(tracks(["200px", "1fr"]), "200px 1fr");
  assert.deepEqual(parseAreas(`"head head"\n"side main"`), [["head", "head"], ["side", "main"]]);
  assert.equal(parseAreas(`a b a`), null, "an area must be a rectangle");
  assert.equal(parseAreas(`a b\nc`), null);
  const g = gridCss({ mode: "tracks", columns: ["240px", "1fr"], rows: ["auto", "1fr"], min: 200, colGap: 16, rowGap: 16, items: 4, areas: "head head\nside main" });
  assert.match(g, /grid-template-columns: 240px 1fr;/);
  assert.match(g, /"head head"/);
  assert.match(g, /\.side \{\n  grid-area: side;/);
  assert.equal(gridTailwind({ mode: "tracks", columns: ["1fr", "1fr", "1fr"], rows: [], min: 0, colGap: 16, rowGap: 16, items: 3, areas: "" }), "grid grid-cols-3 gap-4");
  assert.match(gridCss({ mode: "auto-fit", columns: [], rows: [], min: 220, colGap: 24, rowGap: 12, items: 6, areas: "" }), /repeat\(auto-fit, minmax\(min\(220px, 100%\), 1fr\)\);\n  gap: 12px 24px;/);
});

test("fluid clamp() matches the hand-worked formula", () => {
  const r = fluidClamp({ min: 16, max: 24, minVw: 320, maxVw: 1280, unit: "rem", root: 16 });
  assert.equal(r.css, "clamp(1rem, 0.8333rem + 0.8333vw, 1.5rem)");
  assert.equal(clampAt({ min: 16, max: 24, minVw: 320, maxVw: 1280, unit: "px", root: 16 }, 800), 20);
  assert.equal(clampAt({ min: 16, max: 24, minVw: 320, maxVw: 1280, unit: "px", root: 16 }, 2000), 24);
  const shrink = fluidClamp({ min: 40, max: 20, minVw: 400, maxVw: 1200, unit: "px", root: 16 });
  assert.match(shrink.css, /^clamp\(20px, 50px - 2\.5vw, 40px\)$/);
  assert.throws(() => fluidClamp({ min: 1, max: 2, minVw: 800, maxVw: 400, unit: "px", root: 16 }));
  assert.ok(zoomSafe(16, 40) && !zoomSafe(16, 41));
});

test("viewport units, snapping, golden ratio and type scales", () => {
  assert.deepEqual(viewportUnits(10, "vw", { w: 1440, h: 900 }), { px: 144, vw: 10, vh: 16, vmin: 16, vmax: 10 });
  assert.deepEqual(snap(13, 8), { down: 8, up: 16, nearest: 16, off: -3 });
  assert.deepEqual(snap(12, 8).nearest, 8, "ties round down");
  assert.throws(() => snap(1, 0));
  const g = goldenSplit(1000);
  assert.equal(g.large, 618.03);
  assert.equal(g.large + g.small, 1000);
  assert.ok(Math.abs(PHI - 1.618034) < 1e-6);
  const s = typeScale({ base: 16, ratio: 1.25, up: 2, down: 1, unit: "rem", root: 16 });
  assert.deepEqual(s.map((x) => [x.name, x.css]), [["xl", "1.5625rem"], ["lg", "1.25rem"], ["base", "1rem"], ["sm", "0.8rem"]]);
  const f = typeScale({ base: 16, ratio: 1.2, up: 1, down: 0, unit: "rem", root: 16, fluid: { maxBase: 20, maxRatio: 1.333, minVw: 320, maxVw: 1440 } });
  assert.match(f[0].css, /^clamp\(1\.2rem, .*vw, 1\.6663rem\)$/);
});

test("social counts: X weighting, graphemes, links and SMS", () => {
  assert.equal(countFor("hello", "x"), 5);
  assert.equal(countFor("日本", "x"), 4);
  assert.equal(countFor("👍🏽", "x"), 2, "one emoji with a skin tone counts 2");
  assert.equal(countFor("👍🏽", "graphemes"), 1);
  assert.equal(countFor("see https://example.com/a/very/long/path/indeed", "x"), 4 + 23);
  assert.equal(countFor("see https://example.com/a/very/long/path/indeed", "mastodon"), 4 + 23);
  assert.deepEqual(smsSegments("a".repeat(160)), { encoding: "GSM-7", segments: 1, perSegment: 160 });
  assert.equal(smsSegments("a".repeat(161)).segments, 2);
  assert.equal(smsSegments("héllo 😀").encoding, "Unicode");
});

test("threads split on sentences, number every post and stay under the limit", () => {
  const text = Array.from({ length: 30 }, (_, i) => `This is sentence number ${i + 1} of a fairly long thread.`).join(" ");
  const posts = splitThread(text, 280, "x", "slash-end");
  assert.ok(posts.length > 1);
  for (const p of posts) assert.ok(countFor(p, "x") <= 280, `${countFor(p, "x")} > 280`);
  posts.forEach((p, i) => assert.ok(p.endsWith(` ${i + 1}/${posts.length}`)));
  assert.ok(posts[0].includes("sentence number 1 of"), "sentences stay whole");
  assert.equal(posts.map((p) => p.replace(/ \d+\/\d+$/, "")).join(" "), text);
  assert.deepEqual(splitThread("short", 280, "x", "slash-end"), ["short"]);
  const long = splitThread("x".repeat(600), 280, "x", "none");
  assert.ok(long.length >= 3 && long.every((p) => p.length <= 280));
});

test("captions keep blank lines and move hashtags to the end", () => {
  assert.equal(formatLineBreaks("Line one  \n\n\n\nLine two\n", { keepBlank: true, collapse: true, trimLines: true }), `Line one\n${BLANK}\nLine two`);
  const r = formatCaption("New drop! #Summer #sale\n\n- light\n- cool #summer", { keepBlank: true, collapse: true, trimLines: true, hashtagsToEnd: true, separator: 3, dedupe: true, maxTags: 30, bullets: true });
  assert.deepEqual(r.tags, ["#Summer", "#sale"]);
  assert.equal(r.output, `New drop!\n${BLANK}\n• light\n• cool\n${BLANK}\n.\n.\n.\n#Summer #sale`);
  assert.equal(formatCaption("a #1 #b #c", { keepBlank: false, collapse: true, trimLines: true, hashtagsToEnd: true, separator: 0, dedupe: true, maxTags: 1, bullets: false }).dropped, 1);
});

test("hashtags are cleaned, CamelCased and de-duplicated", () => {
  assert.equal(toHashtag("summer sale 2026", "camel"), "#SummerSale2026");
  assert.equal(toHashtag("Café crème!", "lower"), "#cafécrème");
  assert.equal(toHashtag("2026", "camel"), null);
  assert.equal(toHashtag("NASA launch", "camel"), "#NASALaunch");
  const r = formatHashtags("summer sale, Summer Sale\nbeach-life; 2026", "camel");
  assert.deepEqual(r.tags, ["#SummerSale", "#BeachLife"]);
  assert.equal(r.duplicates, 1);
  assert.deepEqual(r.skipped, ["2026"]);
  assert.deepEqual(formatHashtags("#one #two #One", "lower").tags, ["#one", "#two"]);
});

test("SVG inspector finds size, editor junk and unsafe content", () => {
  const svg = `<?xml version="1.0"?><!-- made in Inkscape --><svg xmlns="http://www.w3.org/2000/svg" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" width="120" height="60" viewBox="0 0 240 120" onload="alert(1)"><metadata>x</metadata><script>alert(2)</script><path d="M0 0L10 10" fill="#ff0000" inkscape:label="a"/><image href="https://tracker.example/p.png"/><text font-family="Inter">Hi</text></svg>`;
  const r = inspectSvg(svg);
  assert.deepEqual(r.viewBox, [0, 0, 240, 120]);
  assert.equal(r.aspect, 2);
  assert.equal(r.width, "120");
  assert.equal(r.elements.path, 1);
  assert.deepEqual(r.colors, ["#ff0000"]);
  assert.deepEqual(r.fonts, ["Inter"]);
  assert.deepEqual(r.editor, ["Inkscape"]);
  assert.deepEqual(r.externalRefs, ["https://tracker.example/p.png"]);
  assert.equal(r.issues.filter((i) => i.level === "danger").length, 2);
  assert.ok(r.removable > 30);
  assert.deepEqual(inspectSvg(`<svg viewBox="0 0 10 10"><rect width="10" height="10"/></svg>`).issues, []);
  assert.throws(() => inspectSvg("<html></html>"));
});

test("font reader parses a real WOFF: names, glyphs, features, characters", async () => {
  const bytes = new Uint8Array(readFileSync("public/fonts/noto-sans-devanagari.woff"));
  const f = await readFont(bytes, async (d) => new Uint8Array(inflateSync(d)));
  assert.equal(f.format, "WOFF");
  assert.ok(f.parsed);
  assert.match(f.names.family ?? "", /Noto Sans Devanagari/);
  assert.ok((f.glyphs ?? 0) > 100);
  assert.ok([1000, 2048].includes(f.unitsPerEm ?? 0));
  assert.ok(f.codepoints.includes(0x0915), "has क");
  assert.ok(f.features.length > 0);
  const cov = coverage(f.codepoints).find((x) => x.label.startsWith("Devanagari"))!;
  assert.ok(cov.have > 60);
  assert.deepEqual(await readFont(new TextEncoder().encode("wOF2xxxxxxxxxxxx")), { format: "WOFF2", parsed: false, names: {}, axes: [], features: [], tables: [], codepoints: [], color: [] });
});
