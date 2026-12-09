"use client";

/** Counters and text analysis (lib/tools/engines/count.ts). The output is a report; Copy gives it as text. */
import type { ReactNode } from "react";
import { doubledWords, duration, easeLabel, estimateTokens, lines, paragraphs, READING_WPM, repeatedPhrases, sentences, SPEAKING_WPM, textStats, wordFrequency, wordSpans, type TextStats } from "@/lib/tools/engines/count";
import { NumberField, Segmented } from "../controls";
import type { TextToolSpec } from "../shells/TextShell";
import { Check, ItemTable, n, plural, preset, ReportHeading, StatGrid, textWidget } from "./kit";
import { cn } from "@/lib/cn";

const ESSAY = `Remote work changed how small teams write. Messages replaced meetings, and documents replaced hallway chats. That sounds simple, but it asks more of every sentence.

Clear writing starts with one idea per paragraph. Say what you need, why it matters, and by when. At the end of the day, a short message that answers those three questions saves an hour of back-and-forth.

Long messages are not the problem. Unclear ones are. Read your draft once more before you send it, and cut every word that doesn't help the reader. At the end of the day, the reader's time matters more than the the writer's.`;

const fmt1 = (v: number) => v.toLocaleString("en-IN", { maximumFractionDigits: 1 });

/** The plain-text version of a report, for Copy and Download. */
const asText = (rows: [string, string | number][]) => rows.map(([k, v]) => `${k}: ${typeof v === "number" ? n(v) : v}`).join("\n");

function readability(s: TextStats): { label: string; value: ReactNode; hint?: ReactNode }[] {
  if (s.readingEase == null || s.words < 30) return [];
  return [
    { label: "Reading ease", value: Math.round(s.readingEase), hint: `${easeLabel(s.readingEase)} (Flesch, English)` },
    { label: "Grade level", value: fmt1(s.gradeLevel ?? 0), hint: "Flesch–Kincaid, US school grade" },
  ];
}

interface Base {
  wpm: number;
}

function report<O extends object>(
  defaults: O,
  build: (input: string, o: O, s: TextStats) => { cards: { label: string; value: ReactNode; hint?: ReactNode; strong?: boolean }[]; text: [string, string | number][]; extra?: ReactNode; stats?: string[] },
  Options?: TextToolSpec<O>["Options"],
  sample = ESSAY,
): TextToolSpec<O> {
  return {
    defaults,
    sample,
    mono: false,
    report: true,
    outputLabel: "Report",
    placeholder: "Type or paste your text. Counts update as you type.",
    outputFilename: () => "text-report.txt",
    Options,
    transform: (input, o) => {
      const s = textStats(input, (o as Partial<Base>).wpm ?? READING_WPM);
      const r = build(input, o, s);
      return {
        output: asText(r.text),
        stats: r.stats,
        view: (
          <div>
            <StatGrid items={r.cards} />
            {r.extra}
          </div>
        ),
      };
    },
  };
}

const wpmOption: TextToolSpec<Base>["Options"] = ({ options: o, set }) => (
  <NumberField label="Reading speed" suffix="wpm" value={o.wpm} min={50} max={1000} step={10} onChange={(v) => set({ wpm: Math.max(50, Math.min(1000, v || READING_WPM)) })} />
);

// ── Pages ────────────────────────────────────────────────────────────────

function Density({ input }: { input: string }) {
  const top = wordFrequency(input).slice(0, 10);
  return (
    <>
      <ReportHeading>Most used words</ReportHeading>
      <ItemTable mono={false} empty="No word is used more than once yet." rows={top.map((f) => ({ key: f.word, cells: [f.word, `${(f.share * 100).toFixed(1)}%`, `× ${f.count}`] }))} />
    </>
  );
}

const wordCounter = report<Base>(
  { wpm: READING_WPM },
  (input, _o, s) => ({
    cards: [
      { label: "Words", value: n(s.words), strong: true },
      { label: "Characters", value: n(s.characters), hint: `${n(s.charactersNoSpaces)} without spaces` },
      { label: "Sentences", value: n(s.sentences) },
      { label: "Paragraphs", value: n(s.paragraphs) },
      { label: "Reading time", value: duration(s.readingSeconds) },
      { label: "Unique words", value: n(s.uniqueWords) },
    ],
    text: [["Words", s.words], ["Characters", s.characters], ["Characters without spaces", s.charactersNoSpaces], ["Sentences", s.sentences], ["Paragraphs", s.paragraphs], ["Reading time", duration(s.readingSeconds)]],
    extra: <Density input={input} />,
  }),
  wpmOption,
);

/** Common limits people count characters for. */
const LIMITS: [string, number][] = [
  ["X (Twitter) post", 280],
  ["Meta description", 160],
  ["Title tag", 60],
  ["SMS (one message)", 160],
  ["Instagram bio", 150],
  ["LinkedIn headline", 220],
  ["YouTube title", 100],
];

const characterCounter = report<{ custom: number }>(
  { custom: 0 },
  (input, o, s) => {
    const limits: [string, number][] = o.custom > 0 ? [[`Your limit`, o.custom], ...LIMITS] : LIMITS;
    return {
      cards: [
        { label: "Characters", value: n(s.characters), strong: true },
        { label: "Without spaces", value: n(s.charactersNoSpaces) },
        { label: "Bytes (UTF-8)", value: n(s.bytes), hint: s.bytes !== s.characters ? "Some characters take more than one byte" : undefined },
        { label: "Words", value: n(s.words) },
        { label: "Lines", value: n(s.lines) },
        { label: "Letters", value: n(input.match(/\p{L}/gu)?.length ?? 0) },
      ],
      text: [["Characters", s.characters], ["Characters without spaces", s.charactersNoSpaces], ["Bytes (UTF-8)", s.bytes], ["Words", s.words]],
      extra: (
        <>
          <ReportHeading>Fits within</ReportHeading>
          <ul className="space-y-2">
            {limits.map(([label, max]) => {
              const over = s.characters > max;
              return (
                <li key={label} className="text-[13px]">
                  <div className="flex justify-between gap-3">
                    <span className="text-fg">{label}</span>
                    <span className={cn("tabular-nums", over ? "text-rose-300" : "text-fg-muted")}>{over ? `${n(s.characters - max)} over` : `${n(max - s.characters)} left`} · {n(max)}</span>
                  </div>
                  <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-sunken">
                    <div className={cn("h-full rounded-full", over ? "bg-rose-400" : "bg-accent")} style={{ width: `${Math.min(100, (s.characters / max) * 100)}%` }} />
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      ),
    };
  },
  ({ options: o, set }) => <NumberField label="Your own limit (optional)" value={o.custom} min={0} max={100000} onChange={(v) => set({ custom: Math.max(0, Math.round(v) || 0) })} />,
);

const readingTime = report<{ wpm: number; speak: number }>(
  { wpm: READING_WPM, speak: SPEAKING_WPM },
  (_input, o, s) => {
    const speak = (s.words / o.speak) * 60;
    return {
      cards: [
        { label: "Reading time", value: duration(s.readingSeconds), hint: `at ${n(o.wpm)} words a minute`, strong: true },
        { label: "Speaking time", value: duration(speak), hint: `at ${n(o.speak)} words a minute` },
        { label: "Words", value: n(s.words) },
        { label: "Skimming", value: duration((s.words / 700) * 60), hint: "at 700 words a minute" },
        { label: "Slow, careful reading", value: duration((s.words / 150) * 60), hint: "at 150 words a minute" },
        { label: "Paragraphs", value: n(s.paragraphs) },
      ],
      text: [["Words", s.words], ["Reading time", duration(s.readingSeconds)], ["Speaking time", duration(speak)]],
    };
  },
  ({ options: o, set }) => (
    <>
      <NumberField label="Reading speed" suffix="wpm" value={o.wpm} min={50} max={1000} step={10} onChange={(v) => set({ wpm: Math.max(50, Math.min(1000, v || READING_WPM)) })} />
      <NumberField label="Speaking speed" suffix="wpm" value={o.speak} min={50} max={400} step={5} onChange={(v) => set({ speak: Math.max(50, Math.min(400, v || SPEAKING_WPM)) })} />
    </>
  ),
);

const textAnalyzer = report<Base>(
  { wpm: READING_WPM },
  (input, _o, s) => ({
    cards: [
      { label: "Words", value: n(s.words), strong: true },
      { label: "Characters", value: n(s.characters), hint: `${n(s.charactersNoSpaces)} without spaces` },
      { label: "Sentences", value: n(s.sentences), hint: s.sentences ? `${fmt1(s.averageSentenceWords)} words each on average` : undefined },
      { label: "Paragraphs", value: n(s.paragraphs) },
      { label: "Lines", value: n(s.lines), hint: s.blankLines ? `${n(s.blankLines)} blank` : undefined },
      { label: "Unique words", value: n(s.uniqueWords), hint: s.words ? `${Math.round((s.uniqueWords / s.words) * 100)}% of all words` : undefined },
      { label: "Average word", value: `${fmt1(s.averageWordLength)}`, hint: "characters" },
      { label: "Reading time", value: duration(s.readingSeconds) },
      { label: "Speaking time", value: duration(s.speakingSeconds) },
      ...readability(s),
    ],
    text: [
      ["Words", s.words],
      ["Characters", s.characters],
      ["Sentences", s.sentences],
      ["Paragraphs", s.paragraphs],
      ["Lines", s.lines],
      ["Unique words", s.uniqueWords],
      ["Reading time", duration(s.readingSeconds)],
      ...(s.readingEase != null && s.words >= 30 ? ([["Reading ease (Flesch)", Math.round(s.readingEase)]] as [string, number][]) : []),
    ],
    extra: <Density input={input} />,
  }),
  wpmOption,
);

const sentenceCounter = report<object>({}, (input, _o, s) => {
  const list = sentences(input).map((t) => ({ t, w: wordSpans(t).length }));
  const longest = [...list].sort((a, b) => b.w - a.w).slice(0, 5);
  return {
    cards: [
      { label: "Sentences", value: n(s.sentences), strong: true },
      { label: "Average length", value: fmt1(s.averageSentenceWords), hint: "words per sentence" },
      { label: "Longest", value: n(longest[0]?.w ?? 0), hint: "words" },
      { label: "Over 25 words", value: n(list.filter((x) => x.w > 25).length), hint: "worth splitting" },
      ...readability(s),
    ],
    text: [["Sentences", s.sentences], ["Average words per sentence", fmt1(s.averageSentenceWords)]],
    extra: (
      <>
        <ReportHeading>Longest sentences</ReportHeading>
        <ItemTable mono={false} empty="No sentences yet." rows={longest.map((x, i) => ({ key: `${i}`, cells: [x.t, `${x.w} words`] }))} />
      </>
    ),
  };
});

const paragraphCounter = report<object>({}, (input, _o, s) => {
  const ps = paragraphs(input).map((p) => wordSpans(p).length);
  return {
    cards: [
      { label: "Paragraphs", value: n(s.paragraphs), strong: true },
      { label: "Average", value: ps.length ? fmt1(ps.reduce((a, b) => a + b, 0) / ps.length) : "0", hint: "words per paragraph" },
      { label: "Longest", value: n(Math.max(0, ...ps)), hint: "words" },
      { label: "Shortest", value: n(ps.length ? Math.min(...ps) : 0), hint: "words" },
      { label: "Words", value: n(s.words) },
      { label: "Sentences", value: n(s.sentences) },
    ],
    text: [["Paragraphs", s.paragraphs], ...ps.map((w, i): [string, number] => [`Paragraph ${i + 1} words`, w])],
    extra: (
      <>
        <ReportHeading>Words in each paragraph</ReportHeading>
        <ItemTable mono={false} empty="Paragraphs are separated by a blank line." rows={paragraphs(input).map((p, i) => ({ key: `${i}`, cells: [`${i + 1}. ${p.trim().slice(0, 90)}${p.trim().length > 90 ? "…" : ""}`, `${ps[i]} words`] }))} />
      </>
    ),
  };
});

const lineCounter = report<object>(
  {},
  (input, _o, s) => {
    const ls = lines(input);
    return {
      cards: [
        { label: "Lines", value: n(s.lines), strong: true },
        { label: "With text", value: n(s.lines - s.blankLines) },
        { label: "Blank", value: n(s.blankLines) },
        { label: "Longest line", value: n(s.longestLine.length), hint: s.longestLine.number ? `characters, on line ${n(s.longestLine.number)}` : undefined },
        { label: "Average length", value: ls.length ? fmt1(ls.reduce((a, l) => a + l.length, 0) / ls.length) : "0", hint: "characters" },
        { label: "Unique lines", value: n(new Set(ls.filter((l) => l.trim())).size) },
      ],
      text: [["Lines", s.lines], ["Lines with text", s.lines - s.blankLines], ["Blank lines", s.blankLines], ["Longest line", `${s.longestLine.length} characters (line ${s.longestLine.number})`]],
    };
  },
  undefined,
  "apples\nbananas\n\ncherries\napples\n  dates with spaces  \nelderberry",
);

const duplicateWords = report<{ common: boolean }>(
  { common: false },
  (input, o, s) => {
    const doubles = doubledWords(input);
    const freq = wordFrequency(input, { includeCommon: o.common });
    return {
      cards: [
        { label: "Doubled words", value: n(doubles.length), hint: "like “the the”", strong: true },
        { label: "Words used 2+ times", value: n(freq.length) },
        { label: "Words", value: n(s.words) },
      ],
      text: [...doubles.map((d): [string, string] => [`Doubled “${d.word}”`, `line ${d.line}`]), ...freq.map((f): [string, number] => [f.word, f.count])],
      stats: doubles.length ? [`${plural(doubles.length, "doubled word")} to fix`] : ["No accidental doubles"],
      extra: (
        <>
          <ReportHeading>Accidental doubles</ReportHeading>
          <ItemTable mono={false} empty="None found." rows={doubles.map((d, i) => ({ key: `${i}`, cells: [`${d.word} ${d.word}`, `line ${n(d.line)}`] }))} />
          <ReportHeading>Most repeated words</ReportHeading>
          <ItemTable mono={false} empty="No word is used more than once." rows={freq.slice(0, 40).map((f) => ({ key: f.word, cells: [f.word, `${(f.share * 100).toFixed(1)}%`, `× ${f.count}`] }))} />
        </>
      ),
    };
  },
  ({ options: o, set }) => <Check label="Include common words (the, and, is…)" checked={o.common} onChange={(common) => set({ common })} />,
);

const repeatedPhraseFinder = report<{ min: number }>(
  { min: 3 },
  (input, o) => {
    const ps = repeatedPhrases(input, { minWords: o.min });
    return {
      cards: [
        { label: "Repeated phrases", value: n(ps.length), strong: true },
        { label: "Most repeated", value: ps[0] ? `× ${ps[0].count}` : "—", hint: ps[0]?.phrase },
      ],
      text: ps.map((p): [string, number] => [p.phrase, p.count]),
      extra: (
        <>
          <ReportHeading>Phrases used more than once</ReportHeading>
          <ItemTable mono={false} empty="No phrase of this length repeats." rows={ps.slice(0, 60).map((p) => ({ key: p.phrase, cells: [`“${p.phrase}”`, `${p.words} words`, `× ${p.count}`] }))} />
        </>
      ),
    };
  },
  ({ options: o, set }) => (
    <Segmented<number>
      label="Shortest phrase"
      value={o.min}
      onChange={(min) => set({ min })}
      options={[
        { value: 2, label: "2 words" },
        { value: 3, label: "3 words" },
        { value: 4, label: "4 words" },
        { value: 5, label: "5 words" },
      ]}
    />
  ),
);

// ── AI tokens ────────────────────────────────────────────────────────────

interface TokenOpts {
  exact: boolean;
  price: number;
  outputTokens: number;
  outputPrice: number;
}

const tokenCounter: TextToolSpec<TokenOpts> = {
  defaults: { exact: false, price: 0, outputTokens: 0, outputPrice: 0 },
  sample: "You are a helpful assistant for a small accounting firm in Pune. Summarise the attached invoice in three bullet points, list any GST amounts separately, and flag anything that looks unusual. Keep the tone friendly and avoid jargon.",
  mono: false,
  report: true,
  outputLabel: "Report",
  loading: "Loading the GPT tokenizer (about 1 MB, once)…",
  placeholder: "Paste a prompt, document or chat to estimate its tokens.",
  outputFilename: () => "token-count.txt",
  Options: ({ options: o, set }) => (
    <>
      <Check label="Exact GPT count" hint="Downloads OpenAI's o200k tokenizer (about 1 MB) the first time" checked={o.exact} onChange={(exact) => set({ exact })} />
      <NumberField label="Input price per 1M tokens" suffix="$" value={o.price} min={0} step={0.05} onChange={(v) => set({ price: Math.max(0, v || 0) })} />
      <NumberField label="Expected reply tokens" value={o.outputTokens} min={0} step={100} onChange={(v) => set({ outputTokens: Math.max(0, Math.round(v) || 0) })} />
      <NumberField label="Output price per 1M tokens" suffix="$" value={o.outputPrice} min={0} step={0.05} onChange={(v) => set({ outputPrice: Math.max(0, v || 0) })} />
    </>
  ),
  transform: async (input, o) => {
    const estimate = estimateTokens(input);
    let exact: number | null = null;
    if (o.exact) {
      const { countTokens } = await import("gpt-tokenizer/encoding/o200k_base");
      exact = countTokens(input);
    }
    const tokens = exact ?? estimate;
    const cost = (tokens * o.price + o.outputTokens * o.outputPrice) / 1e6;
    const s = textStats(input);
    const usd = (v: number) => `$${v < 0.01 && v > 0 ? v.toFixed(5) : v.toFixed(4)}`;
    return {
      output: asText([
        ["Tokens", `${n(tokens)}${exact == null ? " (estimate)" : " (GPT o200k)"}`],
        ["Words", s.words],
        ["Characters", s.characters],
        ...(o.price || o.outputPrice ? ([["Estimated cost", usd(cost)]] as [string, string][]) : []),
      ]),
      view: (
        <div>
          <StatGrid
            items={[
              { label: exact == null ? "Tokens (estimate)" : "Tokens (GPT, exact)", value: n(tokens), strong: true, hint: exact == null ? "Turn on “Exact GPT count” for OpenAI models" : "o200k tokenizer: GPT-4o and newer OpenAI models" },
              { label: "Words", value: n(s.words), hint: s.words ? `${fmt1(tokens / s.words)} tokens per word` : undefined },
              { label: "Characters", value: n(s.characters) },
              ...(o.price || o.outputPrice ? [{ label: "Estimated cost", value: usd(cost), hint: `${n(tokens)} in${o.outputTokens ? ` + ${n(o.outputTokens)} out` : ""}` }] : []),
            ]}
          />
          <p className="mt-4 text-[12.5px] leading-relaxed text-fg-muted">
            Each model family splits text its own way, so Claude, Gemini and Llama counts differ from GPT's. English averages about four characters per token; Hindi and other scripts use more tokens for the same text. Enter your model's current price to estimate cost.
          </p>
        </div>
      ),
    };
  },
};

export default textWidget({
  "word-counter": preset(wordCounter),
  "character-counter": preset(characterCounter),
  "reading-time": preset(readingTime),
  "text-analyzer": preset(textAnalyzer),
  "sentence-counter": preset(sentenceCounter),
  "paragraph-counter": preset(paragraphCounter),
  "line-counter": preset(lineCounter),
  "duplicate-word-finder": preset(duplicateWords),
  "repeated-phrase-finder": preset(repeatedPhraseFinder),
  "ai-token-counter": preset(tokenCounter),
});
