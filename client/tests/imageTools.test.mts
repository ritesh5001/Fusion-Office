// Phase 4 image engines: pure pixel effects, palette, ASCII, ICO packing and metadata removal.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  duotone,
  edges,
  emboss,
  extractPalette,
  gamma,
  grain,
  hexToRgb,
  hueShift,
  invert,
  pixelate,
  posterize,
  rgbToHex,
  sepia,
  simulateVision,
  sketch,
  solarize,
  threshold,
  toAscii,
  vignette,
} from "../src/lib/image/effects.ts";
import { buildIco, icoSizes } from "../src/lib/image/ico.ts";
import { exifOrientation, orientationApp1, sniffFormat, stripMetadata } from "../src/lib/image/metadata.ts";

const px = (...rgba: number[]) => new Uint8ClampedArray(rgba);
const solid = (w: number, h: number, [r, g, b]: number[], a = 255) => {
  const d = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < d.length; i += 4) d.set([r, g, b, a], i);
  return d;
};

test("colour helpers round-trip hex", () => {
  assert.deepEqual(hexToRgb("#ff8000"), [255, 128, 0]);
  assert.deepEqual(hexToRgb("#abc"), [170, 187, 204]);
  assert.equal(rgbToHex([255, 128, 0]), "#ff8000");
});

test("tone effects change colour but never alpha", () => {
  const d = px(200, 100, 50, 77);
  invert(d);
  assert.deepEqual([...d], [55, 155, 205, 77]);
  const s = px(200, 100, 50, 77);
  sepia(s);
  assert.equal(s[3], 77);
  assert.ok(s[0] > s[1] && s[1] > s[2], "sepia is warm: red > green > blue");
});

test("threshold, posterize and solarize", () => {
  assert.deepEqual([...threshold(px(250, 250, 250, 255, 10, 10, 10, 255), 128)], [255, 255, 255, 255, 0, 0, 0, 255]);
  assert.deepEqual([...posterize(px(100, 200, 30, 255), 2)], [0, 255, 0, 255]);
  assert.deepEqual([...solarize(px(200, 50, 128, 255), 128)], [55, 50, 128, 255]);
});

test("duotone maps black to the dark colour and white to the light one", () => {
  const d = px(0, 0, 0, 255, 255, 255, 255, 255);
  duotone(d, [10, 20, 30], [240, 230, 220]);
  assert.deepEqual([...d], [10, 20, 30, 255, 240, 230, 220, 255]);
});

test("gamma keeps black and white; hue shift of 360° changes nothing", () => {
  assert.deepEqual([...gamma(px(0, 128, 255, 255), 2)].slice(0, 3).map((v, i) => (i === 1 ? v > 128 : v)), [0, true, 255]);
  const d = px(200, 100, 50, 255);
  hueShift(d, 360);
  assert.deepEqual([...d].map((v) => Math.round(v / 2)), [100, 50, 25, 128]);
});

test("vision simulation: achromatopsia makes grey, deuteranopia merges red and green", () => {
  const d = px(255, 0, 0, 255);
  simulateVision(d, "achromatopsia");
  assert.equal(d[0], d[1]);
  assert.equal(d[1], d[2]);
  const red = px(220, 40, 40, 255);
  const green = px(40, 160, 40, 255);
  simulateVision(red, "deuteranopia");
  simulateVision(green, "deuteranopia");
  const gap = Math.abs(red[0] - green[0]) + Math.abs(red[1] - green[1]);
  assert.ok(gap < 120, `red and green look closer (${gap})`);
});

test("edges find a boundary; a flat image has none", () => {
  const w = 8, h = 4;
  const d = solid(w, h, [0, 0, 0]);
  for (let y = 0; y < h; y++) for (let x = 4; x < w; x++) d.set([255, 255, 255], (y * w + x) * 4);
  edges(d, w, h);
  assert.ok(d[(1 * w + 4) * 4] > 100, "edge pixel is bright");
  assert.equal(d[(1 * w + 0) * 4], 0, "flat pixel is dark");
  const flat = solid(4, 4, [90, 90, 90]);
  emboss(flat, 4, 4);
  assert.equal(flat[0], 128, "emboss of a flat area is mid-grey");
});

test("pixelate averages blocks; sketch of a flat area is white paper", () => {
  const d = px(0, 0, 0, 255, 255, 255, 255, 255);
  pixelate(d, 2, 1, 2);
  assert.deepEqual([...d], [128, 128, 128, 255, 128, 128, 128, 255]);
  const s = solid(6, 6, [120, 140, 160]);
  sketch(s, 6, 6, 2, 0.4);
  assert.ok(s[0] > 240, `paper stays white (${s[0]})`);
});

test("grain is repeatable for a seed; vignette darkens corners only", () => {
  const a = solid(4, 4, [128, 128, 128]);
  const b = solid(4, 4, [128, 128, 128]);
  grain(a, 0.5, true, 3);
  grain(b, 0.5, true, 3);
  assert.deepEqual(a, b);
  const v = solid(21, 21, [200, 200, 200]);
  vignette(v, 21, 21, 0.8, 0.5);
  assert.equal(v[(10 * 21 + 10) * 4], 200, "centre unchanged");
  assert.ok(v[0] < 120, "corner darker");
});

test("palette finds the main colours with their shares", () => {
  const d = new Uint8ClampedArray(100 * 4);
  for (let p = 0; p < 100; p++) d.set(p < 70 ? [230, 30, 30, 255] : [20, 40, 220, 255], p * 4);
  const pal = extractPalette(d, 4);
  assert.equal(pal[0].hex, "#e61e1e");
  assert.ok(Math.abs(pal[0].share - 0.7) < 0.01);
  assert.equal(pal[1].hex, "#1428dc");
  assert.equal(extractPalette(solid(2, 2, [0, 0, 0], 0), 4).length, 0, "transparent pixels are ignored");
});

test("ASCII art uses dense characters for dark pixels", () => {
  assert.equal(toAscii([0, 255, 0, 255], 2, " .:@"), "@\n@");
  assert.equal(toAscii([0, 255], 2, " .:@", true), "  @".trim().padStart(2, " "));
});

test("ICO packs PNGs with a directory of sizes", () => {
  const fake = (n: number) => new Uint8Array(n).fill(7);
  const ico = buildIco([
    { size: 32, png: fake(10) },
    { size: 16, png: fake(5) },
    { size: 256, png: fake(3) },
  ]);
  assert.deepEqual(icoSizes(ico), [16, 32, 256]);
  assert.equal(ico.length, 6 + 16 * 3 + 18);
  const view = new DataView(ico.buffer);
  assert.equal(view.getUint32(6 + 12, true), 6 + 48, "first image starts after the directory");
});

// ── Metadata removal ──

const seg = (marker: number, body: number[]) => [0xff, marker, (body.length + 2) >> 8, (body.length + 2) & 255, ...body];
const ascii = (s: string) => [...s].map((c) => c.charCodeAt(0));

function exifWithOrientation(o: number) {
  return orientationApp1(o).subarray(4);
}

test("JPEG: EXIF, XMP and comments go, ICC profile and picture stay, orientation is kept", () => {
  const scan = [0xff, 0xda, 0, 4, 1, 2, 9, 9, 9, 0xff, 0xd9];
  const jpeg = new Uint8Array([
    0xff, 0xd8,
    ...seg(0xe0, ascii("JFIF\0")),
    ...seg(0xe1, [...exifWithOrientation(6)]),
    ...seg(0xe1, ascii("http://ns.adobe.com/xap/1.0/\0<x/>")),
    ...seg(0xe2, ascii("ICC_PROFILE\0xx")),
    ...seg(0xfe, ascii("hello")),
    ...scan,
  ]);
  assert.equal(sniffFormat(jpeg), "jpeg");
  const r = stripMetadata(jpeg)!;
  assert.equal(r.orientation, 6);
  assert.ok(r.removed.some((x) => x.startsWith("EXIF")));
  assert.ok(r.removed.some((x) => x.startsWith("XMP")));
  assert.ok(r.removed.includes("Comments"));
  const out = r.bytes;
  const text = String.fromCharCode(...out);
  assert.ok(text.includes("ICC_PROFILE"), "colour profile kept");
  assert.ok(!text.includes("adobe") && !text.includes("hello"));
  assert.deepEqual([...out.subarray(out.length - scan.length)], scan, "image data copied as is");
  // The new EXIF holds only the orientation.
  const app1 = out.indexOf(0xe1, 2);
  assert.equal(exifOrientation(out.subarray(app1 + 3)), 6);
});

test("JPEG with an upright photo gets no EXIF block at all", () => {
  const jpeg = new Uint8Array([0xff, 0xd8, ...seg(0xe1, [...exifWithOrientation(1)]), 0xff, 0xda, 0, 2, 0xff, 0xd9]);
  const r = stripMetadata(jpeg)!;
  assert.deepEqual([...r.bytes], [0xff, 0xd8, 0xff, 0xda, 0, 2, 0xff, 0xd9]);
});

test("PNG: text, EXIF and time chunks go; image chunks stay", () => {
  const chunk = (type: string, data: number[]) => [0, 0, 0, data.length, ...ascii(type), ...data, 1, 2, 3, 4];
  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10, ...chunk("IHDR", [1, 2]), ...chunk("tEXt", ascii("Author\0Me")), ...chunk("eXIf", [1]), ...chunk("IDAT", [5, 5]), ...chunk("IEND", [])]);
  const r = stripMetadata(png)!;
  const text = String.fromCharCode(...r.bytes);
  assert.ok(text.includes("IHDR") && text.includes("IDAT") && text.includes("IEND"));
  assert.ok(!text.includes("tEXt") && !text.includes("eXIf"));
  assert.equal(r.removed.length, 2);
});

test("WebP: EXIF and XMP chunks go, flags and RIFF size are fixed", () => {
  const chunk = (type: string, data: number[]) => [...ascii(type), data.length, 0, 0, 0, ...data, ...(data.length & 1 ? [0] : [])];
  const body = [...ascii("WEBP"), ...chunk("VP8X", [0x0c | 0x10, 0, 0, 0, 0, 0, 0, 0, 0, 0]), ...chunk("VP8L", [1, 2, 3]), ...chunk("EXIF", [9, 9]), ...chunk("XMP ", [8])];
  const webp = new Uint8Array([...ascii("RIFF"), body.length & 255, body.length >> 8, 0, 0, ...body]);
  const r = stripMetadata(webp)!;
  const out = r.bytes;
  const size = out[4] | (out[5] << 8);
  assert.equal(size, out.length - 8);
  assert.equal(out[20] & 0x0c, 0, "EXIF and XMP flags cleared");
  assert.equal(out[20] & 0x10, 0x10, "other flags kept");
  assert.equal(r.removed.length, 2);
  assert.equal(stripMetadata(new Uint8Array([1, 2, 3, 4])), null);
});

// ── Keying ──
import { chromaKey, liftInk, opaqueBounds } from "../src/lib/image/keying.ts";

test("chroma key removes green screen, keeps the subject and despills it", () => {
  const d = new Uint8ClampedArray([0, 200, 0, 255, 60, 170, 50, 255, 200, 150, 120, 255, 120, 180, 110, 255]);
  const share = chromaKey(d, { key: [0, 200, 0], tolerance: 40, softness: 20, despill: true });
  assert.equal(d[3], 0, "screen gone");
  assert.equal(d[7], 0, "darker screen gone too");
  assert.equal(d[11], 255, "skin tone kept");
  assert.ok(d[13] <= Math.max(d[12], d[14]), "green spill pulled out of kept pixels");
  assert.ok(share >= 0.5);
});

test("ink lifting keeps strokes, clears paper, and recolours on request", () => {
  const d = new Uint8ClampedArray([20, 20, 30, 255, 245, 245, 240, 255]);
  liftInk(d, { cutoff: 160, softness: 20, ink: [11, 61, 145] });
  assert.deepEqual([...d.subarray(0, 4)], [11, 61, 145, 255]);
  assert.equal(d[7], 0);
});

test("opaque bounds trim to the content", () => {
  const w = 5, h = 4;
  const d = new Uint8ClampedArray(w * h * 4);
  d[(1 * w + 2) * 4 + 3] = 255;
  d[(2 * w + 3) * 4 + 3] = 255;
  assert.deepEqual(opaqueBounds(d, w, h), { x: 2, y: 1, width: 2, height: 2 });
  assert.equal(opaqueBounds(new Uint8ClampedArray(16), 2, 2), null);
});
