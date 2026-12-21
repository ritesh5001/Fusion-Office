// Video converter planning and the online player's helpers.
import { test } from "node:test";
import assert from "node:assert/strict";
import { checkVideoLink, clock, shiftVtt, shouldResume, srtToVtt, vttTime } from "../src/lib/media/player.ts";
import { CONVERTER_ACCEPT, VIDEO_FORMATS, extensionOf, planConversion } from "../src/lib/media/videoFormats.ts";

const MB = 1024 * 1024;

test("planConversion: browser when it can, server otherwise, none when too big", () => {
  assert.deepEqual(planConversion({ canRead: true, webCodecs: true, target: "mp4", size: 10 * MB }), { where: "browser" });
  // Browsers can't write AVI.
  assert.deepEqual(planConversion({ canRead: true, webCodecs: true, target: "avi", size: 10 * MB }), { where: "server" });
  // Browser can't read the input (e.g. WMV).
  assert.deepEqual(planConversion({ canRead: false, webCodecs: true, target: "mp4", size: 10 * MB }), { where: "server" });
  // No WebCodecs at all.
  assert.deepEqual(planConversion({ canRead: true, webCodecs: false, target: "webm", size: 10 * MB }), { where: "server" });
  assert.deepEqual(planConversion({ canRead: true, webCodecs: true, target: "mp4", size: 10 * MB, preferServer: true }), { where: "server" });
  const big = planConversion({ canRead: false, webCodecs: true, target: "mp4", size: 500 * MB });
  assert.equal(big.where, "none");
  assert.match((big as { reason: string }).reason, /can't read/);
  // A big file the browser can handle still converts locally.
  assert.deepEqual(planConversion({ canRead: true, webCodecs: true, target: "mkv", size: 2000 * MB }), { where: "browser" });
});

test("video formats: ten targets, each accepted as input too", () => {
  assert.equal(VIDEO_FORMATS.length, 10);
  for (const f of VIDEO_FORMATS) assert.ok(CONVERTER_ACCEPT.includes(`.${f.ext}`), f.ext);
  assert.equal(extensionOf("Holiday.Clip.AVI"), "avi");
  assert.equal(extensionOf("noext"), "");
});

test("srtToVtt converts timings and drops cue numbers", () => {
  const srt = "\uFEFF1\r\n00:00:01,000 --> 00:00:02,500\r\nHello\r\n\r\n2\r\n00:01:03,250 --> 00:01:04,000\r\nTwo\r\nlines\r\n";
  assert.equal(srtToVtt(srt), "WEBVTT\n\n00:00:01.000 --> 00:00:02.500\nHello\n\n00:01:03.250 --> 00:01:04.000\nTwo\nlines\n");
  // VTT passes through.
  const vtt = "WEBVTT\n\n00:01.000 --> 00:02.000\nHi";
  assert.equal(srtToVtt(vtt), `${vtt}\n`);
  // Junk blocks without timings are dropped.
  assert.equal(srtToVtt("just text\n\nmore"), "WEBVTT\n\n\n");
});

test("shiftVtt moves cues and never goes below zero", () => {
  const vtt = "WEBVTT\n\n00:00:01.000 --> 00:00:02.500\nHi\n";
  assert.equal(shiftVtt(vtt, 1.5), "WEBVTT\n\n00:00:02.500 --> 00:00:04.000\nHi\n");
  assert.equal(shiftVtt(vtt, -2), "WEBVTT\n\n00:00:00.000 --> 00:00:00.500\nHi\n");
  assert.equal(shiftVtt("WEBVTT\n\n00:59.900 --> 01:00.100\nx", 0.2), "WEBVTT\n\n00:01:00.100 --> 00:01:00.300\nx");
  assert.equal(shiftVtt(vtt, 0), vtt);
  assert.equal(vttTime(3725.5), "01:02:05.500");
});

test("checkVideoLink accepts direct video links and explains the rest", () => {
  const mp4 = checkVideoLink("  https://cdn.example.com/media/My%20Clip.mp4?x=1 ");
  assert.deepEqual(mp4, { ok: true, url: "https://cdn.example.com/media/My%20Clip.mp4?x=1", kind: "file", name: "My Clip.mp4" });
  assert.equal((checkVideoLink("https://example.com/live/index.m3u8") as { kind: string }).kind, "hls");
  assert.equal(checkVideoLink("https://www.youtube.com/watch?v=abc").ok, false);
  assert.match((checkVideoLink("https://youtu.be/abc") as { reason: string }).reason, /YouTube/);
  assert.equal(checkVideoLink("https://example.com/stream.mpd").ok, false);
  assert.equal(checkVideoLink("javascript:alert(1)").ok, false);
  assert.equal(checkVideoLink("file:///etc/passwd").ok, false);
  assert.equal(checkVideoLink("not a link").ok, false);
  assert.equal((checkVideoLink("https://example.com/bad%E0%A4%A.mp4") as { name: string }).name, "bad%E0%A4%A.mp4");
});

test("clock and resume rules", () => {
  assert.equal(clock(5), "0:05");
  assert.equal(clock(3723), "1:02:03");
  assert.equal(clock(NaN), "0:00");
  assert.equal(shouldResume(5, 600), false);
  assert.equal(shouldResume(300, 600), true);
  assert.equal(shouldResume(595, 600), false);
  assert.equal(shouldResume(300, Infinity), true);
});

test("format pages: registered, on the hub, and honest about where they run", async () => {
  const { VIDEO_PAIRS, PLAYER_PAGES } = await import("../src/lib/media/videoPairs.ts");
  const { TOOLS } = await import("../src/lib/tools/registry.ts");
  const { TOOL_CONTENT } = await import("../src/lib/seo/toolContent.ts");
  const { CLUSTERS } = await import("../src/lib/seo/clusters.ts");
  const { WIDGET_OF } = await import("../src/components/tools/widgets/index.ts");
  const { formatById } = await import("../src/lib/media/videoFormats.ts");
  const hub = new Set(CLUSTERS.flatMap((c) => c.sections.flatMap((s) => s.slugs ?? [])));
  for (const p of VIDEO_PAIRS) {
    const t = TOOLS.find((x) => x.slug === p.slug);
    assert.ok(t, `${p.slug} isn't registered`);
    assert.equal(t!.runs, p.runs);
    assert.equal(WIDGET_OF[p.slug], "videoconvert");
    assert.ok(hub.has(p.slug), `${p.slug} isn't on a hub page`);
    const c = TOOL_CONTENT[p.slug];
    assert.ok(c.intent[0] === p.slug.replace(/-/g, " "), `${p.slug}: the main search phrase should be "${p.slug.replace(/-/g, " ")}"`);
    assert.ok(c.faq?.length, `${p.slug}: needs an FAQ`);
    // A server page must not claim the file stays on the device, and vice versa.
    const text = [...c.features, ...(c.limits ?? [])].join(" ");
    if (p.runs === "server") assert.doesNotMatch(text, /isn't uploaded|never uploaded/, p.slug);
    else assert.match(text, /isn't uploaded/, p.slug);
    // The server only writes what it knows; the browser only what it can.
    if (p.runs === "browser") assert.ok(formatById(p.to).browser, p.slug);
  }
  for (const slug of PLAYER_PAGES) {
    assert.equal(WIDGET_OF[slug], "player");
    assert.ok(hub.has(slug), `${slug} isn't on a hub page`);
  }
});
