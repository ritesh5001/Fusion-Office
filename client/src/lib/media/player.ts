/**
 * Pure helpers for the online video player (components/tools/widgets/videoPlayer.tsx):
 * subtitle conversion, link checks and time labels. No DOM, so they're unit-tested.
 */

/** Turns SRT subtitles into WebVTT, which is what <track> reads. VTT passes through. */
export function srtToVtt(text: string): string {
  const clean = text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n").trim();
  if (/^WEBVTT/.test(clean)) return `${clean}\n`;
  const body = clean
    .split(/\n{2,}/)
    .map((cue) => {
      const lines = cue.split("\n");
      // Drop the numeric cue index SRT puts before the timing line.
      if (/^\d+$/.test(lines[0]?.trim() ?? "") && lines[1]?.includes("-->")) lines.shift();
      if (lines[0]?.includes("-->")) lines[0] = lines[0].replace(/(\d+:\d{2}:\d{2}),(\d{3})/g, "$1.$2").replace(/(^|\s)(\d{2}:\d{2}),(\d{3})/g, "$1$2.$3");
      return lines.join("\n");
    })
    .filter((cue) => cue.includes("-->"))
    .join("\n\n");
  return `WEBVTT\n\n${body}\n`;
}

/** Moves every cue in a WebVTT file by `seconds` (negative = earlier). */
export function shiftVtt(vtt: string, seconds: number): string {
  if (!seconds) return vtt;
  return vtt.replace(/(?:(\d+):)?(\d{2}):(\d{2})\.(\d{3})/g, (_m, h, m, s, ms) => {
    const t = Math.max(0, Number(h ?? 0) * 3600 + Number(m) * 60 + Number(s) + Number(ms) / 1000 + seconds);
    return vttTime(t);
  });
}

export function vttTime(t: number): string {
  const ms = Math.round(t * 1000);
  const h = Math.floor(ms / 3_600_000);
  const m = Math.floor((ms % 3_600_000) / 60_000);
  const s = Math.floor((ms % 60_000) / 1000);
  const pad = (n: number, w = 2) => String(n).padStart(w, "0");
  return `${pad(h)}:${pad(m)}:${pad(s)}.${pad(ms % 1000, 3)}`;
}

/** 0:05, 1:02:03 */
export function clock(t: number): string {
  if (!Number.isFinite(t) || t < 0) return "0:00";
  const s = Math.floor(t);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${sec}` : `${m}:${sec}`;
}

export type LinkKind = "file" | "hls";

export type LinkCheck = { ok: true; url: string; kind: LinkKind; name: string } | { ok: false; reason: string };

const PAGE_SITES: [RegExp, string][] = [
  [/(^|\.)(youtube\.com|youtu\.be)$/, "YouTube"],
  [/(^|\.)vimeo\.com$/, "Vimeo"],
  [/(^|\.)(instagram|facebook|tiktok|twitter|x)\.com$/, "social media"],
  [/(^|\.)drive\.google\.com$/, "Google Drive"],
  [/(^|\.)dailymotion\.com$/, "Dailymotion"],
];

/** Checks a pasted link: only direct http(s) video, HLS or DASH links can be played. */
export function checkVideoLink(input: string): LinkCheck {
  let u: URL;
  try {
    u = new URL(input.trim());
  } catch {
    return { ok: false, reason: "That isn't a web address. Paste a full link that starts with https://" };
  }
  if (u.protocol !== "https:" && u.protocol !== "http:") return { ok: false, reason: "Only http:// and https:// links can be played." };
  const site = PAGE_SITES.find(([re]) => re.test(u.hostname))?.[1];
  if (site) return { ok: false, reason: `${site} links open a web page, not the video file itself, so they can't be played here. Use a direct link to a video file (ending in .mp4, .webm or .m3u8).` };
  const path = u.pathname.toLowerCase();
  if (path.endsWith(".mpd")) return { ok: false, reason: "DASH streams (.mpd) need a separate streaming player. Paste a direct video link (.mp4, .webm) or an HLS stream (.m3u8)." };
  const kind: LinkKind = path.endsWith(".m3u8") ? "hls" : "file";
  const last = u.pathname.split("/").filter(Boolean).pop() ?? "";
  let name = last;
  try {
    name = decodeURIComponent(last);
  } catch {
    // Keep the raw segment if it has a stray %.
  }
  name ||= u.hostname;
  return { ok: true, url: u.href, kind, name };
}

/** Key the resume position is saved under. Files: name + size; links: the address. */
export const resumeKey = (id: string) => `fo-player:${id}`;

/** Whether a saved position is worth resuming from (not the very start or end). */
export const shouldResume = (at: number, duration: number) => at > 10 && (!Number.isFinite(duration) || at < duration - 10);
