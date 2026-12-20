/**
 * Video conversion with ffmpeg, for the formats browsers can't read or write
 * (AVI, WMV, FLV, MPEG, VOB, 3GP…). Modern formats (MP4, MOV, WebM, MKV, TS)
 * are converted in the visitor's browser instead; the website only sends a
 * file here when it can't do the job itself.
 *
 * Files go to a throwaway folder, one job runs at a time, and the folder is
 * removed when the answer has been sent.
 */
import { spawn } from "node:child_process";
import { createWriteStream } from "node:fs";
import { mkdtemp, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { pipeline } from "node:stream/promises";
import { Transform, type Readable } from "node:stream";
import { HttpError } from "./http.js";
import { semaphore } from "./rateLimit.js";

export const FFMPEG = process.env.FFMPEG_PATH || "ffmpeg";
export const VIDEO_MAX_MB = Number(process.env.VIDEO_MAX_MB) || 200;
const TIMEOUT_MS = Number(process.env.VIDEO_TIMEOUT_MS) || 15 * 60_000;
const queue = semaphore(Number(process.env.VIDEO_CONCURRENCY) || 1);

/** Even sizes, never larger than the source: what most encoders need. */
const EVEN = "scale=trunc(iw/2)*2:trunc(ih/2)*2";

export interface VideoTarget {
  ext: string;
  mime: string;
  label: string;
  args: string[];
}

/** What each output format is encoded as. Widely playable codecs for each container. */
export const VIDEO_TARGETS: Record<string, VideoTarget> = {
  mp4: { ext: "mp4", mime: "video/mp4", label: "MP4", args: ["-vf", EVEN, "-c:v", "libx264", "-preset", "veryfast", "-crf", "23", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "160k", "-movflags", "+faststart"] },
  mov: { ext: "mov", mime: "video/quicktime", label: "MOV", args: ["-vf", EVEN, "-c:v", "libx264", "-preset", "veryfast", "-crf", "21", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart"] },
  mkv: { ext: "mkv", mime: "video/x-matroska", label: "MKV", args: ["-vf", EVEN, "-c:v", "libx264", "-preset", "veryfast", "-crf", "22", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "160k"] },
  webm: { ext: "webm", mime: "video/webm", label: "WebM", args: ["-vf", EVEN, "-c:v", "libvpx-vp9", "-b:v", "0", "-crf", "33", "-deadline", "good", "-cpu-used", "4", "-row-mt", "1", "-c:a", "libopus", "-b:a", "128k"] },
  avi: { ext: "avi", mime: "video/x-msvideo", label: "AVI", args: ["-vf", EVEN, "-c:v", "mpeg4", "-vtag", "xvid", "-q:v", "4", "-c:a", "libmp3lame", "-q:a", "4"] },
  wmv: { ext: "wmv", mime: "video/x-ms-wmv", label: "WMV", args: ["-vf", EVEN, "-c:v", "wmv2", "-b:v", "3M", "-c:a", "wmav2", "-b:a", "160k"] },
  flv: { ext: "flv", mime: "video/x-flv", label: "FLV", args: ["-vf", EVEN, "-c:v", "libx264", "-preset", "veryfast", "-crf", "23", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "128k", "-ar", "44100"] },
  mpeg: { ext: "mpg", mime: "video/mpeg", label: "MPEG", args: ["-vf", EVEN, "-c:v", "mpeg2video", "-q:v", "4", "-c:a", "mp2", "-b:a", "192k", "-f", "mpeg"] },
  "3gp": {
    ext: "3gp",
    mime: "video/3gpp",
    label: "3GP",
    // Old phones: small frame, baseline H.264, mono AAC.
    args: ["-vf", "scale='min(640,iw)':-2", "-c:v", "libx264", "-profile:v", "baseline", "-level", "3.0", "-preset", "veryfast", "-crf", "26", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "64k", "-ac", "1", "-ar", "22050"],
  },
  ts: { ext: "ts", mime: "video/mp2t", label: "MPEG-TS", args: ["-vf", EVEN, "-c:v", "libx264", "-preset", "veryfast", "-crf", "23", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "160k", "-f", "mpegts"] },
};

export const isVideoTarget = (to: unknown): to is keyof typeof VIDEO_TARGETS => typeof to === "string" && Object.hasOwn(VIDEO_TARGETS, to);

/** Inputs accepted here: video files browsers often can't open, and the common ones. */
export const VIDEO_INPUT_EXTENSIONS = [
  "avi", "wmv", "asf", "flv", "f4v", "mpg", "mpeg", "mpe", "m1v", "m2v", "vob", "3gp", "3g2", "mts", "m2ts", "ts", "rm", "rmvb", "divx", "xvid", "ogv", "dv",
  "mp4", "m4v", "mov", "mkv", "webm",
];

export const videoExtension = (name: string) => name.toLowerCase().match(/\.([a-z0-9]+)$/)?.[1] ?? "";

/**
 * Streams a request body into `file`, stopping with 413 past `maxBytes`.
 * The body never sits in memory as a whole.
 */
export async function receiveFile(body: Readable, file: string, maxBytes: number): Promise<number> {
  let seen = 0;
  // Past the limit, keep reading but throw the bytes away: destroying the request
  // would drop the connection before the browser hears why.
  const limit = new Transform({
    transform(chunk: Buffer, _enc, done) {
      seen += chunk.length;
      done(null, seen > maxBytes ? undefined : chunk);
    },
  });
  await pipeline(body, limit, createWriteStream(file));
  if (seen > maxBytes) throw new HttpError(413, `Videos up to ${Math.round(maxBytes / 1024 / 1024)} MB can be converted here.`);
  if (!seen) throw new HttpError(400, "No file was sent.");
  return seen;
}

export const videoFolder = () => mkdtemp(path.join(tmpdir(), "fo-video-"));
export const removeFolder = (dir: string) => rm(dir, { recursive: true, force: true });

/** The ffmpeg arguments for one job (exported for tests). */
export function ffmpegArgs(input: string, output: string, target: VideoTarget): string[] {
  return ["-hide_banner", "-nostdin", "-y", "-loglevel", "error", "-threads", process.env.VIDEO_THREADS || "2", "-i", input, "-map", "0:v:0?", "-map", "0:a:0?", "-sn", "-dn", ...target.args, output];
}

/** What went wrong, in words, from ffmpeg's error output. */
export function ffmpegProblem(stderr: string): string {
  if (/Invalid data found|could not find codec parameters|moov atom not found|EBML header parsing failed/i.test(stderr)) return "This file isn't a video we can read, or it's damaged.";
  if (/Output file #0 does not contain any stream|does not contain any stream/i.test(stderr)) return "No video or sound was found in this file.";
  if (/Decoder .* not found|Unknown decoder|unsupported codec/i.test(stderr)) return "This video uses a codec we can't read.";
  return "The video couldn't be converted.";
}

/** Converts `input` (a file in `dir`) to `to`; resolves with the output path. */
export function convertVideoFile(dir: string, input: string, to: keyof typeof VIDEO_TARGETS): Promise<string> {
  const target = VIDEO_TARGETS[to];
  const output = path.join(dir, `output.${target.ext}`);
  return queue(
    () =>
      new Promise<string>((resolve, reject) => {
        const child = spawn(FFMPEG, ffmpegArgs(input, output, target), { stdio: ["ignore", "ignore", "pipe"] });
        let stderr = "";
        child.stderr.on("data", (d) => (stderr = (stderr + d).slice(-4000)));
        const timer = setTimeout(() => {
          child.kill("SIGKILL");
          reject(new HttpError(504, "This video took too long to convert. Try a shorter or smaller one."));
        }, TIMEOUT_MS);
        child.on("error", (err: NodeJS.ErrnoException) => {
          clearTimeout(timer);
          reject(err.code === "ENOENT" ? new HttpError(503, "Video conversion isn't available on this server.") : err);
        });
        child.on("close", async (code) => {
          clearTimeout(timer);
          if (code !== 0) return reject(new HttpError(422, ffmpegProblem(stderr)));
          const size = await stat(output).then((s) => s.size).catch(() => 0);
          if (!size) return reject(new HttpError(422, "The video couldn't be converted."));
          resolve(output);
        });
      }),
  );
}
