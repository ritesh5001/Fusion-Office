/**
 * Text statistics: words, characters, sentences, paragraphs, lines, reading
 * time, readability, repeated words and phrases. Words and sentences come
 * from Intl.Segmenter, so Hindi, Chinese and other scripts count correctly.
 */

const seg = (granularity: "word" | "sentence" | "grapheme") => new Intl.Segmenter(undefined, { granularity });
let WORD: Intl.Segmenter | null = null;
let SENT: Intl.Segmenter | null = null;
let GRAPH: Intl.Segmenter | null = null;

export interface WordSpan {
  word: string;
  index: number;
}

/** Every word with its position (numbers count as words, punctuation doesn't). */
export function wordSpans(text: string): WordSpan[] {
  WORD ??= seg("word");
  const out: WordSpan[] = [];
  for (const s of WORD.segment(text)) if (s.isWordLike) out.push({ word: s.segment, index: s.index });
  return out;
}

/** Abbreviations the segmenter mistakes for the end of a sentence ("Dr. Rao", "e.g. this"). */
const ABBREVIATION = /(?:^|\s)(?:mr|mrs|ms|dr|prof|sr|jr|st|vs|etc|e\.g|i\.e|inc|ltd|co|no|approx|fig|vol|rs|govt|dept|[a-z])\.$/i;

export function sentences(text: string): string[] {
  SENT ??= seg("sentence");
  const out: string[] = [];
  let carry = "";
  for (const s of SENT.segment(text)) {
    const piece = carry + s.segment;
    if (ABBREVIATION.test(piece.trimEnd()) && !/\n\s*$/.test(s.segment)) {
      carry = piece;
      continue;
    }
    carry = "";
    if (/[\p{L}\p{N}]/u.test(piece)) out.push(piece.trim());
  }
  if (/[\p{L}\p{N}]/u.test(carry)) out.push(carry.trim());
  return out;
}

/** Characters as people see them: "👍🏽" and "नि" are one each. */
export function graphemeCount(text: string): number {
  GRAPH ??= seg("grapheme");
  let n = 0;
  for (const _ of GRAPH.segment(text)) n++;
  return n;
}

export const utf8Bytes = (text: string) => new TextEncoder().encode(text).length;

/** Lines as an editor numbers them: a final newline doesn't start a new line. */
export function lines(text: string): string[] {
  if (!text) return [];
  const all = text.split(/\r\n|\r|\n/);
  if (all.length > 1 && all[all.length - 1] === "") all.pop();
  return all;
}

export const paragraphs = (text: string) => text.split(/(?:\r?\n)\s*(?:\r?\n)/).filter((p) => /[\p{L}\p{N}]/u.test(p));

/** Syllables in an English word (a heuristic, good enough for readability scores). */
export function syllables(word: string): number {
  const w = word.toLowerCase().replace(/[^a-z]/g, "");
  if (!w) return 0;
  if (w.length <= 3) return 1;
  const trimmed = w.replace(/(?:[^laeiouy]es|[^laeiouy]ed|[^laeiouy]e)$/, "").replace(/^y/, "");
  const groups = trimmed.match(/[aeiouy]{1,2}/g);
  return Math.max(1, groups?.length ?? 1);
}

/** Average adult silent reading speed for non-fiction (Brysbaert, 2019), and a comfortable speaking pace. */
export const READING_WPM = 238;
export const SPEAKING_WPM = 150;

export interface TextStats {
  words: number;
  uniqueWords: number;
  characters: number;
  charactersNoSpaces: number;
  bytes: number;
  sentences: number;
  paragraphs: number;
  lines: number;
  blankLines: number;
  longestLine: { number: number; length: number };
  averageWordLength: number;
  averageSentenceWords: number;
  readingSeconds: number;
  speakingSeconds: number;
  /** Flesch reading ease (English): higher is easier; 60–70 is plain English. */
  readingEase: number | null;
  /** Flesch–Kincaid grade level (English). */
  gradeLevel: number | null;
  /** Mostly Latin letters, so the English readability formulas mean something. */
  latin: boolean;
}

export function textStats(text: string, wpm = READING_WPM, speakWpm = SPEAKING_WPM): TextStats {
  const spans = wordSpans(text);
  const words = spans.length;
  const sents = sentences(text).length;
  const ls = lines(text);
  let longest = { number: 0, length: 0 };
  ls.forEach((l, i) => {
    const n = graphemeCount(l);
    if (n > longest.length) longest = { number: i + 1, length: n };
  });
  const letters = text.match(/\p{L}/gu)?.length ?? 0;
  const latin = letters > 0 && (text.match(/\p{Script=Latin}/gu)?.length ?? 0) / letters > 0.8;
  const syl = latin ? spans.reduce((n, s) => n + syllables(s.word), 0) : 0;
  const wps = sents ? words / sents : words;
  const ease = latin && words ? 206.835 - 1.015 * wps - 84.6 * (syl / words) : null;
  const grade = latin && words ? 0.39 * wps + 11.8 * (syl / words) - 15.59 : null;
  return {
    words,
    uniqueWords: new Set(spans.map((s) => s.word.toLowerCase())).size,
    characters: graphemeCount(text),
    charactersNoSpaces: graphemeCount(text.replace(/\s+/g, "")),
    bytes: utf8Bytes(text),
    sentences: sents,
    paragraphs: paragraphs(text).length,
    lines: ls.length,
    blankLines: ls.filter((l) => !l.trim()).length,
    longestLine: longest,
    averageWordLength: words ? spans.reduce((n, s) => n + graphemeCount(s.word), 0) / words : 0,
    averageSentenceWords: sents ? words / sents : 0,
    readingSeconds: (words / wpm) * 60,
    speakingSeconds: (words / speakWpm) * 60,
    readingEase: ease == null ? null : Math.max(0, Math.min(121, ease)),
    gradeLevel: grade == null ? null : Math.max(0, grade),
    latin,
  };
}

/** What a Flesch reading-ease score means. */
export function easeLabel(score: number): string {
  if (score >= 90) return "Very easy";
  if (score >= 80) return "Easy";
  if (score >= 70) return "Fairly easy";
  if (score >= 60) return "Plain English";
  if (score >= 50) return "Fairly hard";
  if (score >= 30) return "Hard";
  return "Very hard";
}

/** "3 min 20 s", "45 s", "1 h 5 min". */
export function duration(seconds: number): string {
  const s = Math.round(seconds);
  if (s < 60) return `${s} s`;
  const m = Math.floor(s / 60);
  if (m < 60) return s % 60 ? `${m} min ${s % 60} s` : `${m} min`;
  return `${Math.floor(m / 60)} h ${m % 60} min`;
}

// ── Repetition ───────────────────────────────────────────────────────────

export const STOP_WORDS = new Set(
  "a about above after again against all am an and any are as at be because been before being below between both but by can could did do does doing down during each few for from further had has have having he her here hers herself him himself his how i if in into is it its itself just me more most my myself no nor not now of off on once only or other our ours ourselves out over own same she should so some such than that the their theirs them themselves then there these they this those through to too under until up very was we were what when where which while who whom why will with would you your yours yourself yourselves".split(
    " ",
  ),
);

export interface Double {
  word: string;
  index: number;
  line: number;
}

/** Accidental doubles: the same word twice in a row ("the the"), ignoring case. */
export function doubledWords(text: string): Double[] {
  const spans = wordSpans(text);
  const out: Double[] = [];
  for (let i = 1; i < spans.length; i++) {
    const a = spans[i - 1];
    const b = spans[i];
    const between = text.slice(a.index + a.word.length, b.index);
    if (a.word.toLowerCase() === b.word.toLowerCase() && /^\s+$/.test(between) && !/^\d+$/.test(a.word)) {
      out.push({ word: b.word, index: b.index, line: text.slice(0, b.index).split("\n").length });
    }
  }
  return out;
}

export interface Frequency {
  word: string;
  count: number;
  share: number;
}

/** Words used more than once, most used first. Common words ("the", "and") are left out unless asked for. */
export function wordFrequency(text: string, { includeCommon = false, minCount = 2 } = {}): Frequency[] {
  const spans = wordSpans(text);
  const counts = new Map<string, number>();
  for (const { word } of spans) {
    const w = word.toLowerCase();
    if (/^\d+$/.test(w) || (!includeCommon && STOP_WORDS.has(w))) continue;
    counts.set(w, (counts.get(w) ?? 0) + 1);
  }
  return [...counts]
    .filter(([, c]) => c >= minCount)
    .map(([word, count]) => ({ word, count, share: spans.length ? count / spans.length : 0 }))
    .sort((a, b) => b.count - a.count || a.word.localeCompare(b.word));
}

export interface Phrase {
  phrase: string;
  words: number;
  count: number;
}

/**
 * Phrases of 2–8 words used more than once, within sentences. A phrase that
 * only ever appears inside a longer repeated one is left out ("the end of"
 * when "at the end of the day" repeats as often).
 */
export function repeatedPhrases(text: string, { minWords = 3, maxWords = 8, minCount = 2 } = {}): Phrase[] {
  const counts = new Map<string, number>();
  for (const s of sentences(text)) {
    const ws = wordSpans(s).map((w) => w.word.toLowerCase());
    for (let n = minWords; n <= maxWords; n++) {
      for (let i = 0; i + n <= ws.length; i++) {
        const gram = ws.slice(i, i + n);
        // A phrase of only common words ("it is in the") isn't worth flagging.
        if (gram.every((w) => STOP_WORDS.has(w))) continue;
        const key = gram.join(" ");
        counts.set(key, (counts.get(key) ?? 0) + 1);
      }
    }
  }
  const repeated = [...counts].filter(([, c]) => c >= minCount).map(([phrase, count]) => ({ phrase, count, words: phrase.split(" ").length }));
  const kept = repeated.filter((p) => !repeated.some((q) => q.words > p.words && q.count >= p.count && ` ${q.phrase} `.includes(` ${p.phrase} `)));
  return kept.sort((a, b) => b.count * b.words - a.count * a.words || b.words - a.words);
}

// ── AI tokens ────────────────────────────────────────────────────────────

/**
 * A quick token estimate for large language models, without downloading a
 * tokenizer: about 4 characters of English per token, closer to one token per
 * character for other scripts. It is an estimate; exact counts differ by model.
 */
export function estimateTokens(text: string): number {
  if (!text) return 0;
  let ascii = 0;
  let other = 0;
  for (const ch of text) {
    if (ch.charCodeAt(0) < 128) ascii++;
    else other++;
  }
  return Math.max(1, Math.round(ascii / 4 + other * 0.75));
}
