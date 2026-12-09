"use client";

/** Line, whitespace and clean-up tools (lib/tools/engines/lines.ts). */
import * as L from "@/lib/tools/engines/lines";
import { cryptoInt } from "@/lib/tools/engines/random";
import { NumberField, Segmented, Select, TextInput } from "../controls";
import type { TextToolSpec } from "../shells/TextShell";
import { Check, ItemTable, n, plural, preset, ReportHeading, textWidget } from "./kit";

const LIST = "Mumbai\nDelhi\nbengaluru\nPune\n  Chennai\nDelhi\nKolkata\n\nPune\nHyderabad\nAhmedabad\nmumbai";
const lineCount = (s: string) => (s ? L.splitLines(s.replace(/\r?\n$/, "")).length : 0);
const linesStat = (before: string, after: string) => {
  const a = lineCount(before);
  const b = lineCount(after);
  return [a === b ? plural(b, "line") : `${n(a)} → ${plural(b, "line")}`];
};

/** Uniform random numbers in [0, 1) from the browser's secure generator (for shuffling). */
const secureRandom = () => cryptoInt(2 ** 31) / 2 ** 31;

function simple<O>(defaults: O, run: (input: string, o: O) => string, sample: string, Options?: TextToolSpec<O>["Options"], filename = "lines.txt"): TextToolSpec<O> {
  return {
    defaults,
    sample,
    Options,
    outputFilename: () => filename,
    transform: (input, o) => {
      const output = run(input, o);
      return { output, stats: linesStat(input, output) };
    },
  };
}

// ── Sorting and order ────────────────────────────────────────────────────

const sortSpec: TextToolSpec<L.SortOptions> = simple<L.SortOptions>(
  { by: "natural", descending: false, caseSensitive: false, ignoreLeading: true, removeEmpty: true },
  (input, o) => L.sortLines(input, o, secureRandom),
  "item 10\nitem 2\nBanana\napple\n  cherry\nItem 1\n\ndate",
  ({ options: o, set }) => (
    <>
      <Select<L.SortBy>
        label="Sort by"
        value={o.by}
        onChange={(by) => set({ by })}
        options={[
          { value: "natural", label: "Natural (2 before 10)" },
          { value: "alpha", label: "Alphabetical" },
          { value: "length", label: "Line length" },
          { value: "number", label: "First number in the line" },
          { value: "random", label: "Random order" },
        ]}
      />
      <Segmented<"asc" | "desc">
        label="Order"
        value={o.descending ? "desc" : "asc"}
        onChange={(v) => set({ descending: v === "desc" })}
        options={[
          { value: "asc", label: "A → Z" },
          { value: "desc", label: "Z → A" },
        ]}
      />
      <Check label="Case-sensitive" checked={o.caseSensitive} onChange={(caseSensitive) => set({ caseSensitive })} />
      <Check label="Ignore leading spaces" checked={o.ignoreLeading} onChange={(ignoreLeading) => set({ ignoreLeading })} />
      <Check label="Remove empty lines" checked={o.removeEmpty} onChange={(removeEmpty) => set({ removeEmpty })} />
    </>
  ),
  "sorted.txt",
);

const reverseSpec = simple<object>({}, (input) => L.reverseLines(input), "First line\nSecond line\nThird line\nFourth line", undefined, "reversed.txt");

const shuffleSpec: TextToolSpec<{ round: number }> = {
  ...simple<{ round: number }>({ round: 0 }, (input) => L.shuffleLines(input, secureRandom), "Asha\nRahul\nPriya\nKaran\nMeera\nVikram\nAnjali\nRohan", undefined, "shuffled.txt"),
  Options: ({ options: o, set }) => (
    <div className="self-end">
      <button type="button" className="btn btn-secondary btn-sm h-10" onClick={() => set({ round: o.round + 1 })}>
        Shuffle again
      </button>
    </div>
  ),
};

// ── Duplicates and blanks ────────────────────────────────────────────────

const dedupeSpec: TextToolSpec<L.DedupeOptions> = {
  defaults: { caseSensitive: false, trim: true, keepBlank: false, removeAll: false },
  sample: LIST,
  outputFilename: () => "unique-lines.txt",
  Options: ({ options: o, set }) => (
    <>
      <Check label="Case-sensitive" hint="Off: Pune and pune are the same" checked={o.caseSensitive} onChange={(caseSensitive) => set({ caseSensitive })} />
      <Check label="Ignore spaces at the ends" checked={o.trim} onChange={(trim) => set({ trim })} />
      <Check label="Keep blank lines" checked={o.keepBlank} onChange={(keepBlank) => set({ keepBlank })} />
      <Check label="Remove every copy of repeated lines" hint="Keeps only lines that appear once" checked={o.removeAll} onChange={(removeAll) => set({ removeAll })} />
    </>
  ),
  transform: (input, o) => {
    const r = L.dedupeLines(input, o);
    return { output: r.output, stats: [`${plural(r.removed, "line")} removed`, ...linesStat(input, r.output)] };
  },
};

const emptySpec = simple<{ collapse: boolean; whitespaceOnly: boolean }>(
  { collapse: false, whitespaceOnly: true },
  (input, o) => L.removeEmptyLines(input, o),
  "Line one\n\n\nLine two\n   \nLine three\n\n\n\nLine four",
  ({ options: o, set }) => (
    <>
      <Check label="Keep one blank line between paragraphs" checked={o.collapse} onChange={(collapse) => set({ collapse })} />
      <Check label="Lines with only spaces count as empty" checked={o.whitespaceOnly} onChange={(whitespaceOnly) => set({ whitespaceOnly })} />
    </>
  ),
  "no-empty-lines.txt",
);

// ── Spaces ───────────────────────────────────────────────────────────────

const trimSpec = simple<{ where: "both" | "start" | "end" }>(
  { where: "both" },
  (input, o) => L.trimLines(input, o.where),
  "   indented line   \n\ttabbed line\t\ntrailing spaces here      \n  both sides  ",
  ({ options: o, set }) => (
    <Segmented<"both" | "start" | "end">
      label="Trim"
      value={o.where}
      onChange={(where) => set({ where })}
      options={[
        { value: "both", label: "Both ends" },
        { value: "start", label: "Start only" },
        { value: "end", label: "End only" },
      ]}
    />
  ),
  "trimmed.txt",
);

const extraSpacesSpec = simple<{ keepIndent: boolean }>(
  { keepIndent: false },
  (input, o) => L.collapseSpaces(input, o.keepIndent),
  "This   sentence    has    too many     spaces.\n    So\tdoes   this   one.",
  ({ options: o, set }) => <Check label="Keep indentation at the start of lines" checked={o.keepIndent} onChange={(keepIndent) => set({ keepIndent })} />,
  "single-spaced.txt",
);

// ── Line numbers ─────────────────────────────────────────────────────────

interface NumOpts extends L.NumberOptions {
  mode: "add" | "remove";
}

const numbersSpec: TextToolSpec<NumOpts> = {
  ...simple<NumOpts>(
    { mode: "add", start: 1, format: "{n}. ", pad: false, skipEmpty: false },
    (input, o) => (o.mode === "remove" ? L.removeLineNumbers(input) : L.addLineNumbers(input, o)),
    "Buy milk\nCall the bank\n\nSend the invoice\nBook train tickets",
    ({ options: o, set }) => (
      <>
        <Segmented<"add" | "remove">
          label="Line numbers"
          value={o.mode}
          onChange={(mode) => set({ mode })}
          options={[
            { value: "add", label: "Add" },
            { value: "remove", label: "Remove" },
          ]}
        />
        {o.mode === "add" && (
          <>
            <Select<string>
              label="Style"
              value={o.format}
              onChange={(format) => set({ format })}
              options={[
                { value: "{n}. ", label: "1. text" },
                { value: "{n}) ", label: "1) text" },
                { value: "{n}: ", label: "1: text" },
                { value: "{n}\t", label: "1 [tab] text" },
                { value: "[{n}] ", label: "[1] text" },
              ]}
            />
            <NumberField label="Start at" value={o.start} onChange={(v) => set({ start: Math.round(v) || 0 })} />
            <Check label="Line up numbers" checked={o.pad} onChange={(pad) => set({ pad })} />
            <Check label="Skip blank lines" checked={o.skipEmpty} onChange={(skipEmpty) => set({ skipEmpty })} />
          </>
        )}
      </>
    ),
    "numbered.txt",
  ),
};

// ── Find and replace ─────────────────────────────────────────────────────

const replaceSpec: TextToolSpec<L.ReplaceOptions> = {
  defaults: { find: "colour", replace: "color", regex: false, caseSensitive: false, wholeWord: true, multiline: true },
  sample: "Pick a colour for the logo. Colour matters: the colours you choose set the tone.\nWe'll finalise the colour palette on Friday.",
  outputFilename: () => "replaced.txt",
  Options: ({ options: o, set }) => (
    <>
      <TextInput label="Find" value={o.find} onChange={(find) => set({ find })} placeholder={o.regex ? "Pattern, e.g. (\\d{2})/(\\d{2})" : "Text to find"} />
      <TextInput label="Replace with" value={o.replace} onChange={(replace) => set({ replace })} placeholder={o.regex ? "$1, $2… insert groups" : "Leave empty to delete"} />
      <Check label="Match case" checked={o.caseSensitive} onChange={(caseSensitive) => set({ caseSensitive })} />
      <Check label="Whole words" checked={o.wholeWord} onChange={(wholeWord) => set({ wholeWord })} />
      <Check label="Regular expression" checked={o.regex} onChange={(regex) => set({ regex })} />
    </>
  ),
  transform: (input, o) => {
    const r = L.findReplace(input, o);
    return { output: r.output, stats: [o.find ? `${plural(r.count, "replacement")}` : "Enter something to find"] };
  },
};

// ── HTML and quotes ──────────────────────────────────────────────────────

const stripHtmlSpec: TextToolSpec<{ links: boolean; bullets: boolean }> = {
  defaults: { links: false, bullets: true },
  sample: `<article><h1>Welcome</h1><p>Read our <a href="https://example.com/guide">getting started guide</a> &amp; enjoy&nbsp;the <b>free</b> tools.</p><ul><li>No sign-up</li><li>Works offline</li></ul><script>trackVisitor()</script></article>`,
  accept: ".html,.htm,.xml,.txt",
  mono: false,
  outputLabel: "Plain text",
  placeholder: "Paste HTML or open an .html file.",
  outputFilename: () => "plain-text.txt",
  Options: ({ options: o, set }) => (
    <>
      <Check label="Keep link addresses" checked={o.links} onChange={(links) => set({ links })} />
      <Check label="Bullets for list items" checked={o.bullets} onChange={(bullets) => set({ bullets })} />
    </>
  ),
  transform: (input, o) => {
    const output = L.stripHtml(input, { keepLinks: o.links, bullets: o.bullets });
    return { output, stats: [`${n(input.length)} → ${n(output.length)} characters`] };
  },
};

const quotesSpec: TextToolSpec<{ dir: "straight" | "curly"; dashes: boolean; ellipsis: boolean }> = {
  defaults: { dir: "straight", dashes: false, ellipsis: false },
  sample: "“It’s ready,” she said — “let’s ship it…”\n‘Single quotes’ and the 1990’s too.",
  mono: false,
  outputFilename: () => "quotes.txt",
  Options: ({ options: o, set }) => (
    <>
      <Segmented<"straight" | "curly">
        label="Convert to"
        value={o.dir}
        onChange={(dir) => set({ dir })}
        options={[
          { value: "straight", label: `Straight " '` },
          { value: "curly", label: "Curly “ ’" },
        ]}
      />
      {o.dir === "straight" && <Check label="Dashes – — → -" checked={o.dashes} onChange={(dashes) => set({ dashes })} />}
      {o.dir === "straight" && <Check label="… → ..." checked={o.ellipsis} onChange={(ellipsis) => set({ ellipsis })} />}
    </>
  ),
  transform: (input, o) => {
    if (o.dir === "curly") return { output: L.curlyQuotes(input) };
    const r = L.straightenQuotes(input, o);
    return { output: r.output, stats: [`${plural(r.count, "character")} replaced`] };
  },
};

// ── Hidden characters ────────────────────────────────────────────────────

const HIDDEN_SAMPLE = "Please review this​ draft. Thanks!\t\nSent from an AI chat﻿ with‍ hidden marks.";

const HiddenList = ({ input }: { input: string }) => {
  const h = L.hiddenChars(input);
  return (
    <>
      <ReportHeading>Unusual characters</ReportHeading>
      <ItemTable mono={false} empty="None: only ordinary spaces, tabs and line breaks." rows={h.map((c) => ({ key: c.char, cells: [c.name, `U+${c.char.codePointAt(0)!.toString(16).toUpperCase().padStart(4, "0")}`, `× ${c.count}`] }))} />
    </>
  );
};

const visualizerSpec: TextToolSpec<{ spaces: boolean }> = {
  defaults: { spaces: true },
  sample: HIDDEN_SAMPLE,
  report: true,
  outputLabel: "Whitespace shown",
  outputFilename: () => "whitespace.txt",
  placeholder: "Paste text to reveal spaces, tabs, line breaks and invisible characters.",
  Options: ({ options: o, set }) => <Check label="Show ordinary spaces as ·" checked={o.spaces} onChange={(spaces) => set({ spaces })} />,
  transform: (input, o) => {
    const output = L.visualizeWhitespace(input, o);
    const hidden = L.hiddenChars(input).filter((c) => c.char !== "\t" && c.char !== "\r");
    return {
      output,
      stats: [hidden.length ? `${plural(hidden.reduce((a, c) => a + c.count, 0), "hidden character")} found` : "No hidden characters"],
      view: (
        <div>
          <pre className="whitespace-pre-wrap break-words font-mono text-[13px] leading-[1.7] text-fg" style={{ tabSize: 4 }}>{output}</pre>
          <HiddenList input={input} />
        </div>
      ),
    };
  },
};

const CLEAN_DEFAULTS: L.CleanOptions = { invisible: true, normalizeSpaces: true, trimLines: true, collapseSpaces: true, collapseBlankLines: true, removeBlankLines: false, straightQuotes: false, joinBrokenLines: false, dedupe: false, sort: false };

const cleanerSpec: TextToolSpec<L.CleanOptions> = {
  defaults: CLEAN_DEFAULTS,
  sample: "  Quarterly   update​  \n\nRevenue grew 12% this quarter, driven by\nnew customers in Pune and\nBengaluru.\n\n\n\n“Thanks,” said the team.  \n  Quarterly   update  ",
  mono: false,
  outputLabel: "Clean text",
  outputFilename: () => "clean.txt",
  Options: ({ options: o, set }) => (
    <>
      <Check label="Remove invisible characters" checked={o.invisible} onChange={(invisible) => set({ invisible })} />
      <Check label="Normal spaces only" checked={o.normalizeSpaces} onChange={(normalizeSpaces) => set({ normalizeSpaces })} />
      <Check label="Collapse repeated spaces" checked={o.collapseSpaces} onChange={(collapseSpaces) => set({ collapseSpaces })} />
      <Check label="Trim lines" checked={o.trimLines} onChange={(trimLines) => set({ trimLines })} />
      <Check label="Join lines broken mid-sentence (PDF copy)" checked={o.joinBrokenLines} onChange={(joinBrokenLines) => set({ joinBrokenLines })} />
      <Check label="At most one blank line" checked={o.collapseBlankLines} onChange={(collapseBlankLines) => set({ collapseBlankLines })} />
      <Check label="Remove all blank lines" checked={o.removeBlankLines} onChange={(removeBlankLines) => set({ removeBlankLines })} />
      <Check label="Straight quotes" checked={o.straightQuotes} onChange={(straightQuotes) => set({ straightQuotes })} />
      <Check label="Remove duplicate lines" checked={o.dedupe} onChange={(dedupe) => set({ dedupe })} />
      <Check label="Sort lines" checked={o.sort} onChange={(sort) => set({ sort })} />
    </>
  ),
  transform: (input, o) => {
    const r = L.cleanText(input, o);
    return { output: r.output, stats: r.changes.length ? [r.changes.join(", ")] : ["Already clean"] };
  },
};

const promptSpec: TextToolSpec<{ quotes: boolean; markdown: boolean }> = {
  defaults: { quotes: true, markdown: false },
  sample: `**Summarise** this report​ in 3 bullet points. \n\n\n\nKeep it “friendly” — no jargon.${String.fromCodePoint(0xe0049, 0xe0067, 0xe006e, 0xe006f, 0xe0072, 0xe0065)}`,
  mono: false,
  outputLabel: "Clean prompt",
  outputFilename: () => "prompt.txt",
  Options: ({ options: o, set }) => (
    <>
      <Check label="Straight quotes" checked={o.quotes} onChange={(quotes) => set({ quotes })} />
      <Check label="Remove Markdown (**bold**, # headings)" checked={o.markdown} onChange={(markdown) => set({ markdown })} />
    </>
  ),
  transform: (input, o) => {
    const r = L.cleanPrompt(input, o);
    const tags = r.hidden.filter((h) => h.name.startsWith("Tag")).reduce((a, h) => a + h.count, 0);
    const total = r.hidden.reduce((a, h) => a + h.count, 0);
    return {
      output: r.output,
      stats: [total ? `removed ${plural(total, "hidden character")}` : "No hidden characters", tags ? `⚠ ${plural(tags, "tag character")}: hidden text that AI models can read` : ""].filter(Boolean),
    };
  },
};

export default textWidget({
  "sort-lines": preset(sortSpec),
  "reverse-lines": preset(reverseSpec),
  "shuffle-lines": preset(shuffleSpec),
  "remove-duplicate-lines": preset(dedupeSpec),
  "remove-empty-lines": preset(emptySpec),
  "trim-whitespace": preset(trimSpec),
  "remove-extra-spaces": preset(extraSpacesSpec),
  "line-numbers": preset(numbersSpec),
  "find-replace": preset(replaceSpec),
  "strip-html-tags": preset(stripHtmlSpec),
  "smart-quotes": preset(quotesSpec),
  "whitespace-visualizer": preset(visualizerSpec),
  "text-cleaner": preset(cleanerSpec),
  "prompt-cleaner": preset(promptSpec),
});
