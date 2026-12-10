/**
 * Text for social posts: per-platform length counting (X's weighted count,
 * Bluesky graphemes, Mastodon's fixed link length), thread splitting,
 * Instagram-safe line breaks and hashtag clean-up. Pure functions.
 */

export type CountMode = "chars" | "x" | "graphemes" | "mastodon" | "bytes";

export interface Platform {
  id: string;
  label: string;
  limit: number;
  mode: CountMode;
  /** How much shows before "… more" in the feed (characters), if the app truncates. */
  preview?: number;
  note?: string;
}

/**
 * Limits as published by each platform (checked late 2026). They change from
 * time to time; the page says so.
 */
export const PLATFORMS: Platform[] = [
  { id: "x", label: "X post", limit: 280, mode: "x", note: "Links count as 23; emoji and CJK characters count as 2. Premium accounts can post up to 25,000." },
  { id: "threads", label: "Threads", limit: 500, mode: "chars" },
  { id: "bluesky", label: "Bluesky", limit: 300, mode: "graphemes", note: "Counted in graphemes: an emoji is 1." },
  { id: "mastodon", label: "Mastodon", limit: 500, mode: "mastodon", note: "Default server limit; links count as 23." },
  { id: "instagram", label: "Instagram caption", limit: 2200, mode: "chars", preview: 125, note: "Up to 30 hashtags; about 125 characters show before “more”." },
  { id: "linkedin", label: "LinkedIn post", limit: 3000, mode: "chars", preview: 210, note: "About 210 characters show before “see more” on desktop, fewer on phones." },
  { id: "linkedin-headline", label: "LinkedIn headline", limit: 220, mode: "chars" },
  { id: "facebook", label: "Facebook post", limit: 63206, mode: "chars", preview: 480 },
  { id: "tiktok", label: "TikTok caption", limit: 4000, mode: "chars" },
  { id: "youtube-title", label: "YouTube title", limit: 100, mode: "chars", preview: 70, note: "Around 70 characters show in search results." },
  { id: "youtube-description", label: "YouTube description", limit: 5000, mode: "chars", preview: 157 },
  { id: "pinterest", label: "Pinterest description", limit: 500, mode: "chars" },
  { id: "seo-title", label: "Google title", limit: 60, mode: "chars", note: "Google cuts titles by width (about 600 px), usually 50–60 characters." },
  { id: "meta-description", label: "Meta description", limit: 160, mode: "chars", note: "Google shows about 150–160 characters on desktop." },
  { id: "sms", label: "SMS (one message)", limit: 160, mode: "chars", note: "160 plain characters, or 70 if the text has emoji or non-Latin letters." },
];

const URL_RE = /\bhttps?:\/\/[^\s<>"]+|\bwww\.[^\s<>"]+|\b[a-z0-9-]+\.(?:com|in|org|net|io|co|app|dev|me|ai)(?:\/[^\s<>"]*)?/gi;

const segmenter = typeof Intl !== "undefined" && "Segmenter" in Intl ? new Intl.Segmenter(undefined, { granularity: "grapheme" }) : null;

export function graphemes(text: string): string[] {
  if (segmenter) return Array.from(segmenter.segment(text), (s) => s.segment);
  return Array.from(text);
}

/** X's weighting: most Latin and punctuation weigh 1; everything else (CJK, emoji) weighs 2. */
function xWeight(cp: number): number {
  return cp <= 4351 || (cp >= 8192 && cp <= 8205) || (cp >= 8208 && cp <= 8223) || (cp >= 8242 && cp <= 8247) ? 1 : 2;
}

const EMOJI = /\p{Extended_Pictographic}/u;

/** Characters as each platform counts them. */
export function countFor(text: string, mode: CountMode): number {
  switch (mode) {
    case "chars":
      return Array.from(text).length;
    case "graphemes":
      return graphemes(text).length;
    case "bytes":
      return new TextEncoder().encode(text).length;
    case "mastodon":
    case "x": {
      let n = 0;
      let rest = text;
      const urls = text.match(URL_RE) ?? [];
      for (const u of urls) {
        n += 23;
        rest = rest.replace(u, "");
      }
      if (mode === "mastodon") return n + Array.from(rest).length;
      for (const g of graphemes(rest)) {
        if (EMOJI.test(g)) n += 2;
        else for (const ch of g) n += xWeight(ch.codePointAt(0)!);
      }
      return n;
    }
  }
}

/** SMS segments: GSM-7 160 / 153 per part; anything else (UCS-2) 70 / 67. */
export function smsSegments(text: string): { encoding: "GSM-7" | "Unicode"; segments: number; perSegment: number } {
  const gsm = /^[\n\r @£$¥èéùìòÇØøÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ!"#¤%&'()*+,\-./0-9:;<=>?¡A-ZÄÖÑÜ§¿a-zäöñüà^{}\\[~\]|€]*$/.test(text);
  const len = gsm ? Array.from(text).reduce((n, c) => n + ("^{}\\[~]|€".includes(c) ? 2 : 1), 0) : Array.from(text).length;
  const single = gsm ? 160 : 70;
  const multi = gsm ? 153 : 67;
  return { encoding: gsm ? "GSM-7" : "Unicode", segments: len === 0 ? 0 : len <= single ? 1 : Math.ceil(len / multi), perSegment: len <= single ? single : multi };
}

// ── Threads ─────────────────────────────────────────────────────────────────

export type Numbering = "none" | "slash-end" | "slash-start" | "thread-emoji";

export function numberLabel(i: number, total: number, style: Numbering): { prefix: string; suffix: string } {
  if (style === "slash-end") return { prefix: "", suffix: ` ${i}/${total}` };
  if (style === "slash-start") return { prefix: `${i}/${total} `, suffix: "" };
  if (style === "thread-emoji") return { prefix: "", suffix: i === 1 ? " 🧵" : ` ${i}/${total}` };
  return { prefix: "", suffix: "" };
}

/** Breaks text into pieces no longer than `fits`, preferring paragraph, then sentence, then word boundaries. */
function pack(text: string, fits: (s: string) => boolean): string[] {
  const out: string[] = [];
  const paragraphs = text.replace(/\r\n?/g, "\n").split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
  let cur = "";
  const push = () => {
    if (cur.trim()) out.push(cur.trim());
    cur = "";
  };
  const add = (piece: string, sep: string) => {
    const next = cur ? `${cur}${sep}${piece}` : piece;
    if (fits(next)) {
      cur = next;
      return true;
    }
    return false;
  };
  for (const para of paragraphs) {
    if (add(para, "\n\n")) continue;
    push();
    if (fits(para)) {
      cur = para;
      continue;
    }
    const sentences = para.match(/[^.!?…]+(?:[.!?…]+["')\]]*|$)\s*/g)?.map((s) => s.trim()).filter(Boolean) ?? [para];
    for (const s of sentences) {
      if (add(s, " ")) continue;
      push();
      if (fits(s)) {
        cur = s;
        continue;
      }
      for (const w of s.split(/\s+/)) {
        if (add(w, " ")) continue;
        push();
        if (fits(w)) cur = w;
        else {
          // A single word longer than a post (a long link): hard-cut it.
          let rest = w;
          while (rest) {
            let k = rest.length;
            while (k > 1 && !fits(rest.slice(0, k))) k--;
            out.push(rest.slice(0, k));
            rest = rest.slice(k);
          }
        }
      }
    }
  }
  push();
  return out;
}

/** Splits text into numbered posts that each fit the platform's limit, numbering included. */
export function splitThread(text: string, limit: number, mode: CountMode, numbering: Numbering): string[] {
  if (!text.trim()) return [];
  let total = 1;
  for (let attempt = 0; attempt < 5; attempt++) {
    const reserve = Math.max(countFor(numberLabel(total, total, numbering).prefix + numberLabel(total, total, numbering).suffix, mode), countFor(numberLabel(1, total, numbering).suffix + numberLabel(1, total, numbering).prefix, mode));
    const room = Math.max(10, limit - reserve);
    const parts = pack(text, (s) => countFor(s, mode) <= room);
    if (parts.length === total || attempt === 4) {
      return parts.map((p, i) => {
        const { prefix, suffix } = numberLabel(i + 1, parts.length, numbering);
        return parts.length === 1 ? p : `${prefix}${p}${suffix}`;
      });
    }
    total = parts.length;
  }
  return [];
}

// ── Line breaks and captions ────────────────────────────────────────────────

/** Braille blank: looks empty, but apps don't treat it as whitespace, so the line survives. */
export const BLANK = "⠀";

export interface LineBreakOpts {
  /** Put an invisible character on empty lines so apps keep them. */
  keepBlank: boolean;
  /** Collapse runs of empty lines to one. */
  collapse: boolean;
  trimLines: boolean;
}

export function formatLineBreaks(text: string, o: LineBreakOpts): string {
  let lines = text.replace(/\r\n?/g, "\n").split("\n");
  if (o.trimLines) lines = lines.map((l) => l.replace(/[ \t ]+$/g, "").replace(/^[ \t ]+/g, ""));
  if (o.collapse) lines = lines.filter((l, i) => !(l.trim() === "" && i > 0 && lines[i - 1].trim() === ""));
  while (lines.length && !lines[0].trim()) lines.shift();
  while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
  if (o.keepBlank) lines = lines.map((l) => (l.trim() === "" ? BLANK : l));
  return lines.join("\n");
}

export const HASHTAG_RE = /(^|[^\p{L}\p{N}_&/])#([\p{L}\p{N}_]*[\p{L}_][\p{L}\p{N}_]*)/gu;

export interface CaptionOpts extends LineBreakOpts {
  /** Move hashtags out of the text into one block at the end. */
  hashtagsToEnd: boolean;
  /** Lines of dots between the caption and the hashtags, so they fall below “more”. */
  separator: number;
  dedupe: boolean;
  maxTags: number;
  bullets: boolean;
}

export function formatCaption(text: string, o: CaptionOpts): { output: string; tags: string[]; dropped: number } {
  let body = text.replace(/\r\n?/g, "\n");
  let tags: string[] = [];
  if (o.hashtagsToEnd) {
    body = body.replace(HASHTAG_RE, (_m, pre: string, tag: string) => {
      tags.push(`#${tag}`);
      return pre;
    });
    body = body
      .split("\n")
      .map((l) => l.replace(/[ \t]{2,}/g, " ").replace(/[ \t]+([.,!?])/g, "$1"))
      .join("\n");
  }
  if (o.bullets) body = body.replace(/^[ \t]*[-*][ \t]+/gm, "• ");
  let dropped = 0;
  if (o.dedupe) {
    const seen = new Set<string>();
    tags = tags.filter((t) => {
      const k = t.toLowerCase();
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  }
  if (o.maxTags > 0 && tags.length > o.maxTags) {
    dropped = tags.length - o.maxTags;
    tags = tags.slice(0, o.maxTags);
  }
  let out = formatLineBreaks(body, o);
  if (tags.length) {
    const dots = Array.from({ length: o.separator }, () => ".\n").join("");
    out = `${out ? `${out}\n${o.keepBlank ? BLANK : ""}\n` : ""}${dots}${tags.join(" ")}`;
  }
  return { output: out, tags, dropped };
}

// ── Hashtags ────────────────────────────────────────────────────────────────

export type TagCase = "camel" | "lower" | "keep";

const strip = (s: string) => s.normalize("NFKC").replace(/[^\p{L}\p{N}\s_]/gu, " ");

/** “summer sale 2026” → #SummerSale2026. Returns null when nothing usable is left (or it is only digits). */
export function toHashtag(phrase: string, style: TagCase): string | null {
  const words = strip(phrase).split(/\s+/).filter(Boolean);
  if (!words.length) return null;
  const tag = style === "lower" ? words.join("").toLowerCase() : style === "camel" ? words.map((w) => (w === w.toUpperCase() && w.length > 1 ? w : w[0].toUpperCase() + w.slice(1))).join("") : words.join("");
  if (!/[\p{L}_]/u.test(tag)) return null;
  return `#${tag}`;
}

/** Phrases from free text: commas, new lines, semicolons, or existing #tags each start one. */
export function phrasesIn(text: string): string[] {
  if (/#[\p{L}\p{N}_]/u.test(text) && !/[,;\n]/.test(text.replace(/#[\p{L}\p{N}_]+/gu, ""))) return text.split(/\s+/).map((t) => t.replace(/^#/, "")).filter(Boolean);
  return text
    .split(/[,;\n]+/)
    .map((s) => s.replace(/#/g, " ").trim())
    .filter(Boolean);
}

export function formatHashtags(text: string, style: TagCase): { tags: string[]; skipped: string[]; duplicates: number } {
  const tags: string[] = [];
  const skipped: string[] = [];
  const seen = new Set<string>();
  let duplicates = 0;
  for (const p of phrasesIn(text)) {
    const t = toHashtag(p, style);
    if (!t) {
      skipped.push(p);
      continue;
    }
    const k = t.toLowerCase();
    if (seen.has(k)) {
      duplicates++;
      continue;
    }
    seen.add(k);
    tags.push(t);
  }
  return { tags, skipped, duplicates };
}
