/**
 * Video formats the converter offers, and where each conversion runs.
 *
 * The browser (Mediabunny + WebCodecs) reads MP4, MOV, MKV, WebM, MPEG-TS and
 * Ogg and writes MP4, MOV, MKV, WebM and MPEG-TS: those stay on the device.
 * Older formats (AVI, WMV, FLV, MPEG, 3GP…) go to the server's ffmpeg, which
 * deletes the file as soon as the result is sent.
 */

export type VideoFormatId = "mp4" | "webm" | "mov" | "mkv" | "ts" | "avi" | "wmv" | "flv" | "mpeg" | "3gp";

export interface VideoFormat {
  id: VideoFormatId;
  label: string;
  hint: string;
  ext: string;
  /** The browser can write it; otherwise only the server can. */
  browser: boolean;
}

export const VIDEO_FORMATS: VideoFormat[] = [
  { id: "mp4", label: "MP4", hint: "Plays everywhere", ext: "mp4", browser: true },
  { id: "webm", label: "WebM", hint: "Web, open codecs", ext: "webm", browser: true },
  { id: "mov", label: "MOV", hint: "Apple, editors", ext: "mov", browser: true },
  { id: "mkv", label: "MKV", hint: "Any codec", ext: "mkv", browser: true },
  { id: "ts", label: "TS", hint: "MPEG transport stream", ext: "ts", browser: true },
  { id: "avi", label: "AVI", hint: "Older Windows players", ext: "avi", browser: false },
  { id: "wmv", label: "WMV", hint: "Windows Media", ext: "wmv", browser: false },
  { id: "flv", label: "FLV", hint: "Flash video", ext: "flv", browser: false },
  { id: "mpeg", label: "MPEG", hint: "MPEG-2, DVD players", ext: "mpg", browser: false },
  { id: "3gp", label: "3GP", hint: "Basic phones", ext: "3gp", browser: false },
];

export const formatById = (id: VideoFormatId) => VIDEO_FORMATS.find((f) => f.id === id)!;

/** Video files the browser usually can't read: offered straight to the server. */
export const SERVER_INPUT_EXTENSIONS = ["avi", "wmv", "asf", "flv", "f4v", "mpg", "mpeg", "mpe", "m1v", "m2v", "vob", "3gp", "3g2", "rm", "rmvb", "divx", "xvid", "dv"];

/** Everything the converter's file picker accepts. */
export const CONVERTER_ACCEPT = `video/*,.mp4,.m4v,.mov,.webm,.mkv,.ogv,.ts,.mts,.m2ts,${SERVER_INPUT_EXTENSIONS.map((e) => `.${e}`).join(",")}`;

/** Largest file the server converts (its VIDEO_MAX_MB). */
export const SERVER_VIDEO_MAX_MB = 200;

export const extensionOf = (name: string) => name.toLowerCase().match(/\.([a-z0-9]+)$/)?.[1] ?? "";

export type Plan = { where: "browser" } | { where: "server" } | { where: "none"; reason: string };

/**
 * Where to convert: the browser when it can read the file and write the
 * format, the server when not (if the file isn't too big for it).
 */
export function planConversion(p: { canRead: boolean; webCodecs: boolean; target: VideoFormatId; size: number; preferServer?: boolean }): Plan {
  const browserCan = p.canRead && p.webCodecs && formatById(p.target).browser && !p.preferServer;
  if (browserCan) return { where: "browser" };
  if (p.size > SERVER_VIDEO_MAX_MB * 1024 * 1024) {
    const why = !p.canRead ? "This browser can't read this file" : !formatById(p.target).browser ? `This browser can't make ${formatById(p.target).label} files` : "This browser can't convert this video";
    return { where: "none", reason: `${why}, and files over ${SERVER_VIDEO_MAX_MB} MB are too big to send to our server. Try MP4, WebM, MOV, MKV or TS, or a shorter video.` };
  }
  return { where: "server" };
}
