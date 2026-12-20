import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { Readable } from "node:stream";
import type { Server } from "node:http";
import { FFMPEG, VIDEO_TARGETS, ffmpegArgs, ffmpegProblem, isVideoTarget, receiveFile, videoExtension } from "../src/lib/video.js";
import { createApp } from "../src/app.js";

const hasFfmpeg = spawnSync(FFMPEG, ["-version"]).status === 0;

test("targets and names", () => {
  assert.ok(isVideoTarget("avi") && isVideoTarget("3gp") && isVideoTarget("ts"));
  assert.ok(!isVideoTarget("exe") && !isVideoTarget("toString") && !isVideoTarget(undefined));
  assert.equal(videoExtension("Holiday.Clip.WMV"), "wmv");
  assert.equal(videoExtension("noext"), "");
  const args = ffmpegArgs("/in.avi", "/out.mp4", VIDEO_TARGETS.mp4);
  assert.deepEqual(args.slice(args.indexOf("-i"), args.indexOf("-i") + 2), ["-i", "/in.avi"]);
  assert.equal(args.at(-1), "/out.mp4");
  assert.ok(args.includes("libx264") && args.includes("+faststart"));
});

test("ffmpeg errors become plain words", () => {
  assert.match(ffmpegProblem("x: Invalid data found when processing input"), /isn't a video we can read/);
  assert.match(ffmpegProblem("Output file #0 does not contain any stream"), /No video or sound/);
  assert.match(ffmpegProblem("something else"), /couldn't be converted/);
});

test("receiveFile writes the body and refuses past the limit without breaking the stream", async () => {
  const dir = mkdtempSync(path.join(tmpdir(), "fo-video-test-"));
  try {
    const file = path.join(dir, "a.bin");
    assert.equal(await receiveFile(Readable.from([Buffer.alloc(10, 1), Buffer.alloc(5, 2)]), file, 100), 15);
    assert.equal(readFileSync(file).length, 15);
    await assert.rejects(receiveFile(Readable.from([Buffer.alloc(80), Buffer.alloc(80)]), file, 100), (e: { status?: number }) => e.status === 413);
    await assert.rejects(receiveFile(Readable.from([]), file, 100), (e: { status?: number }) => e.status === 400);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

/** Streams in a file, as ffprobe sees them: "video:h264", "audio:aac"… */
function streams(file: string) {
  const out = execFileSync("ffprobe", ["-v", "error", "-show_entries", "stream=codec_type,codec_name", "-of", "csv=p=0", file]).toString();
  return out.trim().split("\n").map((l) => l.split(",").reverse().join(":"));
}

test("POST /api/convert/video turns an AVI into MP4 and WMV", { skip: !hasFfmpeg && "ffmpeg isn't installed" }, async () => {
  const dir = mkdtempSync(path.join(tmpdir(), "fo-video-test-"));
  const server: Server = createApp().listen(0);
  await new Promise((r) => server.once("listening", r));
  const { port } = server.address() as { port: number };
  try {
    const avi = path.join(dir, "clip.avi");
    execFileSync(FFMPEG, ["-v", "error", "-f", "lavfi", "-i", "testsrc2=size=320x240:rate=15", "-f", "lavfi", "-i", "sine=frequency=440", "-t", "2", "-c:v", "mpeg4", "-c:a", "libmp3lame", avi]);
    const body = readFileSync(avi);
    const post = (to: string, name = "clip.avi") =>
      fetch(`http://127.0.0.1:${port}/api/convert/video?to=${to}`, { method: "POST", headers: { "content-type": "application/octet-stream", "x-filename": encodeURIComponent(name) }, body });

    const mp4 = await post("mp4");
    assert.equal(mp4.status, 200);
    assert.equal(mp4.headers.get("content-type"), "video/mp4");
    assert.match(mp4.headers.get("content-disposition") ?? "", /clip\.mp4/);
    writeFileSync(path.join(dir, "out.mp4"), Buffer.from(await mp4.arrayBuffer()));
    assert.deepEqual(streams(path.join(dir, "out.mp4")).sort(), ["audio:aac", "video:h264"]);

    const wmv = await post("wmv");
    assert.equal(wmv.status, 200);
    writeFileSync(path.join(dir, "out.wmv"), Buffer.from(await wmv.arrayBuffer()));
    assert.deepEqual(streams(path.join(dir, "out.wmv")).sort(), ["audio:wmav2", "video:wmv2"]);

    assert.equal((await post("exe")).status, 400);
    assert.equal((await post("mp4", "notes.txt")).status, 415);
    const junk = await fetch(`http://127.0.0.1:${port}/api/convert/video?to=mp4`, { method: "POST", headers: { "content-type": "application/octet-stream", "x-filename": "broken.avi" }, body: Buffer.alloc(4096, 7) });
    assert.equal(junk.status, 422);
    assert.match((await junk.json()).error, /isn't a video we can read|couldn't be converted/);
  } finally {
    server.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
