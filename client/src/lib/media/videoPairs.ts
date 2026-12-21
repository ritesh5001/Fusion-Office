/**
 * Landing pages for the conversions people search for by name ("mkv to mp4")
 * and the formats they want to play ("mkv player"). Each is its own tool page
 * that opens the converter or the player preset for that format, so the page
 * matches the search and carries its own written content (lib/seo/content/videoPages.ts).
 */
import type { VideoFormatId } from "./videoFormats";

export type SourceFormat = "mkv" | "mov" | "webm" | "avi" | "wmv" | "flv" | "3gp" | "mpeg" | "ts" | "m4v" | "mp4";

export interface VideoPair {
  slug: string;
  from: SourceFormat;
  to: VideoFormatId;
  /** Where it normally runs: the browser can read the source and write the target, or not. */
  runs: "browser" | "server";
}

/** Sources the browser reads itself; the rest go to the server. */
const BROWSER_READS: SourceFormat[] = ["mp4", "m4v", "mov", "mkv", "webm", "ts"];
const BROWSER_WRITES: VideoFormatId[] = ["mp4", "webm", "mov", "mkv", "ts"];

const pair = (from: SourceFormat, to: VideoFormatId): VideoPair => ({
  slug: `${from}-to-${to}`,
  from,
  to,
  runs: BROWSER_READS.includes(from) && BROWSER_WRITES.includes(to) ? "browser" : "server",
});

export const VIDEO_PAIRS: VideoPair[] = [
  pair("mkv", "mp4"),
  pair("mov", "mp4"),
  pair("webm", "mp4"),
  pair("avi", "mp4"),
  pair("wmv", "mp4"),
  pair("flv", "mp4"),
  pair("3gp", "mp4"),
  pair("mpeg", "mp4"),
  pair("ts", "mp4"),
  pair("m4v", "mp4"),
  pair("mp4", "webm"),
  pair("mp4", "mov"),
  pair("mp4", "mkv"),
  pair("mp4", "avi"),
  pair("mp4", "wmv"),
  pair("mkv", "avi"),
  pair("mov", "avi"),
];

export const pairBySlug = (slug: string) => VIDEO_PAIRS.find((p) => p.slug === slug);

/** How each format is written on the page. */
export const SOURCE_LABEL: Record<SourceFormat, string> = {
  mkv: "MKV",
  mov: "MOV",
  webm: "WebM",
  avi: "AVI",
  wmv: "WMV",
  flv: "FLV",
  "3gp": "3GP",
  mpeg: "MPEG",
  ts: "TS",
  m4v: "M4V",
  mp4: "MP4",
};

/** Player pages: the same player, introduced for one format. */
export type PlayerVariant = "mp4-player" | "mkv-player" | "m3u8-player";
export const PLAYER_PAGES: PlayerVariant[] = ["mp4-player", "mkv-player", "m3u8-player"];
