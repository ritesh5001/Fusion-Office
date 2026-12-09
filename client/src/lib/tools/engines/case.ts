/**
 * Case conversion: code cases (camelCase, snake_case…), prose cases (Title,
 * Sentence) and URL slugs. Pure functions; every tool page is a preset.
 */

export type CodeCase = "camel" | "pascal" | "snake" | "kebab" | "constant" | "dot" | "path" | "train";
export type ProseCase = "lower" | "upper" | "title" | "sentence" | "capitalized" | "alternating" | "inverse";
export type CaseId = CodeCase | ProseCase;

const APOSTROPHE = /(\p{L})['’](\p{L})/gu;

/**
 * The words of an identifier or phrase: splits on spaces and punctuation, on
 * lower→Upper ("fooBar") and before the last capital of a run ("XMLHttp" →
 * XML, Http). Digits stay with the word before them ("version2").
 */
export function splitWords(text: string): string[] {
  return text
    .replace(APOSTROPHE, "$1$2")
    .replace(/(\p{Ll})(\p{Lu})/gu, "$1 $2")
    .replace(/(\p{Lu})(\p{Lu}\p{Ll})/gu, "$1 $2")
    .replace(/(\p{N})(\p{Lu}\p{Ll})/gu, "$1 $2")
    .split(/[^\p{L}\p{M}\p{N}]+/u)
    .filter(Boolean);
}

const cap = (w: string) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();

const JOIN: Record<CodeCase, (w: string[]) => string> = {
  camel: (w) => w.map((x, i) => (i ? cap(x) : x.toLowerCase())).join(""),
  pascal: (w) => w.map(cap).join(""),
  snake: (w) => w.map((x) => x.toLowerCase()).join("_"),
  kebab: (w) => w.map((x) => x.toLowerCase()).join("-"),
  constant: (w) => w.map((x) => x.toUpperCase()).join("_"),
  dot: (w) => w.map((x) => x.toLowerCase()).join("."),
  path: (w) => w.map((x) => x.toLowerCase()).join("/"),
  train: (w) => w.map(cap).join("-"),
};

/** Converts each line to an identifier in the given case; blank lines stay blank. */
export function toCodeCase(text: string, c: CodeCase): string {
  return text
    .split("\n")
    .map((line) => JOIN[c](splitWords(line)))
    .join("\n");
}

/** Words title case keeps lower case unless they come first or last (AP/Chicago style). */
export const SMALL_WORDS = new Set("a an the and but or nor for so yet as at by in of off on per to up via vs vs. v from into onto with over upon than".split(" "));

/** Has no lower-case letters at all (text typed with Caps Lock): don't treat its words as acronyms. */
const shouting = (text: string) => /\p{Lu}/u.test(text) && !/\p{Ll}/u.test(text);

/** Keep "NASA", "iPhone", "McDonald" as written. */
const keepAsIs = (w: string) => /\p{Lu}/u.test(w.slice(1)) || (w.length > 1 && w === w.toUpperCase() && /\p{L}/u.test(w));

export interface TitleOptions {
  /** "smart": small words stay lower case; "every": capitalise every word. */
  style: "smart" | "every";
  keepAcronyms: boolean;
}

export function titleCase(text: string, o: TitleOptions = { style: "smart", keepAcronyms: true }): string {
  const keep = o.keepAcronyms && !shouting(text);
  return text
    .split("\n")
    .map((line) => {
      // Tokens: words (with inner hyphens/apostrophes) and everything between them.
      const parts = line.split(/([\p{L}\p{N}]+(?:['’\-][\p{L}\p{N}]+)*)/u);
      const wordIdx = parts.map((p, i) => (i % 2 ? i : -1)).filter((i) => i >= 0);
      const first = wordIdx[0];
      const last = wordIdx[wordIdx.length - 1];
      return parts
        .map((p, i) => {
          if (i % 2 === 0) return p;
          // After a colon, dash or opening quote a new phrase starts.
          const startsPhrase = i === first || /[:—–!?.]\s*$|["“(]$/.test(parts[i - 1] ?? "");
          return p
            .split(/([\-])/)
            .map((seg, j) => {
              if (seg === "-") return seg;
              if (keep && keepAsIs(seg)) return seg;
              const lower = seg.toLowerCase();
              const edge = (j === 0 && startsPhrase) || i === last;
              if (o.style === "smart" && !edge && SMALL_WORDS.has(lower)) return lower;
              return lower.charAt(0).toUpperCase() + lower.slice(1);
            })
            .join("");
        })
        .join("");
    })
    .join("\n");
}

/** Lower case, then a capital at the start of every sentence (and "I" on its own). */
export function sentenceCase(text: string, keepAcronyms = true): string {
  // Judge each sentence on its own: in "HELLO THERE. fine", the first one was typed in capitals.
  const lowered = text
    .split(/(?<=[.!?…\n])/)
    .map((sentence) => {
      const keep = keepAcronyms && !shouting(sentence);
      return sentence.replace(/[\p{L}\p{N}]+(?:['’][\p{L}]+)*/gu, (w) => (keep && keepAsIs(w) ? w : w.toLowerCase()));
    })
    .join("");
  return lowered
    .replace(/(^|[.!?…]["”’)]*\s+|\n\s*)([^\p{L}\p{N}]*)(\p{L})/gu, (_, a: string, b: string, c: string) => a + b + c.toUpperCase())
    .replace(/(^|[^\p{L}])i(?=$|[^\p{L}])/gu, "$1I")
    .replace(/(^|[^\p{L}])i(['’](?:m|ve|ll|d))/gu, "$1I$2");
}

export function proseCase(text: string, c: ProseCase): string {
  switch (c) {
    case "lower":
      return text.toLowerCase();
    case "upper":
      return text.toUpperCase();
    case "title":
      return titleCase(text);
    case "sentence":
      return sentenceCase(text);
    case "capitalized":
      return titleCase(text, { style: "every", keepAcronyms: false });
    case "alternating": {
      let n = 0;
      return [...text].map((ch) => (/\p{L}/u.test(ch) ? (n++ % 2 ? ch.toUpperCase() : ch.toLowerCase()) : ch)).join("");
    }
    case "inverse":
      return [...text].map((ch) => (ch === ch.toUpperCase() ? ch.toLowerCase() : ch.toUpperCase())).join("");
  }
}

export const CODE_CASES: CodeCase[] = ["camel", "pascal", "snake", "kebab", "constant", "dot", "path", "train"];
export const isCodeCase = (c: CaseId): c is CodeCase => (CODE_CASES as string[]).includes(c);

export function convertCase(text: string, c: CaseId): string {
  return isCodeCase(c) ? toCodeCase(text, c) : proseCase(text, c);
}

export const CASE_LABEL: Record<CaseId, string> = {
  camel: "camelCase",
  pascal: "PascalCase",
  snake: "snake_case",
  kebab: "kebab-case",
  constant: "CONSTANT_CASE",
  dot: "dot.case",
  path: "path/case",
  train: "Train-Case",
  lower: "lower case",
  upper: "UPPER CASE",
  title: "Title Case",
  sentence: "Sentence case",
  capitalized: "Capitalized Case",
  alternating: "aLtErNaTiNg",
  inverse: "iNVERSE",
};

// ── Slugs ────────────────────────────────────────────────────────────────

const LATIN: Record<string, string> = { ß: "ss", æ: "ae", Æ: "AE", ø: "o", Ø: "O", đ: "d", Đ: "D", ł: "l", Ł: "L", œ: "oe", Œ: "OE", þ: "th", Þ: "TH", ð: "d", ı: "i" };

export interface SlugOptions {
  separator: "-" | "_";
  lowercase: boolean;
  /** Only a–z and 0–9 (accents removed, other scripts dropped). Off keeps Hindi, Chinese… letters. */
  asciiOnly: boolean;
  /** Spell out "&" as "and". */
  ampersand: boolean;
  /** Cut to this many characters at a word boundary (0 = no limit). */
  maxLength: number;
  /** Drop "a", "the", "of"… (keeps the slug short). */
  dropStopWords: boolean;
}

export const SLUG_DEFAULTS: SlugOptions = { separator: "-", lowercase: true, asciiOnly: true, ampersand: true, maxLength: 0, dropStopWords: false };

const SLUG_STOP = new Set("a an the and or of in on at to for with by from is are".split(" "));

export function slugify(text: string, o: SlugOptions = SLUG_DEFAULTS): string {
  let s = text.replace(/[ßæÆøØđĐłŁœŒþÞðı]/g, (c) => LATIN[c]);
  // Accents off Latin letters only: Devanagari and other scripts need their marks.
  s = s.normalize("NFKD").replace(/(\p{Script=Latin})\p{M}+/gu, "$1").normalize("NFC");
  if (o.ampersand) s = s.replace(/&/g, " and ");
  s = s.replace(APOSTROPHE, "$1$2");
  let words = s.split(o.asciiOnly ? /[^A-Za-z0-9]+/ : /[^\p{L}\p{M}\p{N}]+/u).filter(Boolean);
  if (o.lowercase) words = words.map((w) => w.toLowerCase());
  if (o.dropStopWords && words.length > 2) {
    const kept = words.filter((w) => !SLUG_STOP.has(w.toLowerCase()));
    if (kept.length) words = kept;
  }
  let slug = words.join(o.separator);
  if (o.maxLength > 0 && slug.length > o.maxLength) {
    const cut = slug.slice(0, o.maxLength + 1);
    const at = cut.lastIndexOf(o.separator);
    slug = at > 0 ? cut.slice(0, at) : slug.slice(0, o.maxLength);
  }
  return slug;
}

/** One slug per line. */
export const slugifyLines = (text: string, o: SlugOptions) =>
  text
    .split("\n")
    .map((l) => slugify(l, o))
    .join("\n");
