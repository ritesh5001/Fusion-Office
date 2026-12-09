"use client";

/** Case converters and the slug generator (lib/tools/engines/case.ts). */
import { CASE_LABEL, CODE_CASES, convertCase, SLUG_DEFAULTS, slugifyLines, titleCase, sentenceCase, type CaseId, type SlugOptions } from "@/lib/tools/engines/case";
import { NumberField, Segmented, Select } from "../controls";
import type { TextToolSpec } from "../shells/TextShell";
import { CopyButton } from "../shells/parts";
import { Check, n, preset, textWidget } from "./kit";

const PROSE: CaseId[] = ["sentence", "title", "lower", "upper", "capitalized", "alternating", "inverse"];
const CASE_OPTIONS = [...PROSE.map((c) => ({ value: c, label: CASE_LABEL[c], group: "Writing" })), ...CODE_CASES.map((c) => ({ value: c, label: CASE_LABEL[c], group: "Code (one name per line)" }))];

const PROSE_SAMPLE = "the QUICK guide to writing better emails: a step-by-step plan for busy teams\nwhy i switched to plain text notes. it's faster than you think!";
const CODE_SAMPLE = "user first name\nGet HTTP Response Code\nmax_retry_count\norder-total-amount\nXMLHttpRequest";

interface CaseOpts {
  to: CaseId | "all";
  smart: boolean;
  keepAcronyms: boolean;
}

const stats = (input: string, output: string) => {
  const lines = output ? output.split("\n").length : 0;
  return [`${n([...input].length)} characters`, lines > 1 ? `${n(lines)} lines` : ""].filter(Boolean);
};

function caseSpec(to: CaseId | "all", code: boolean): TextToolSpec<CaseOpts> {
  const convert = (text: string, o: CaseOpts, c: CaseId) => {
    if (c === "title") return titleCase(text, { style: o.smart ? "smart" : "every", keepAcronyms: o.keepAcronyms });
    if (c === "sentence") return sentenceCase(text, o.keepAcronyms);
    return convertCase(text, c);
  };
  return {
    defaults: { to, smart: true, keepAcronyms: true },
    sample: code ? CODE_SAMPLE : PROSE_SAMPLE,
    mono: code,
    placeholder: code ? "Type or paste names, one per line: user first name, getUserName, max_retry_count…" : "Type or paste text to convert.",
    outputFilename: () => "converted.txt",
    Options: ({ options: o, set }) => (
      <>
        <Select<CaseId | "all"> label="Convert to" value={o.to} onChange={(t) => set({ to: t })} options={[...(to === "all" ? [{ value: "all" as const, label: "All cases at once", group: "Overview" }] : []), ...CASE_OPTIONS]} />
        {(o.to === "title" || o.to === "all") && <Check label="Keep small words lower case (a, of, the)" checked={o.smart} onChange={(smart) => set({ smart })} />}
        {(o.to === "title" || o.to === "sentence" || o.to === "all") && <Check label="Keep acronyms (NASA, iPhone)" checked={o.keepAcronyms} onChange={(keepAcronyms) => set({ keepAcronyms })} />}
      </>
    ),
    transform: (input, o) => {
      if (o.to !== "all") {
        const output = convert(input, o, o.to);
        return { output, stats: stats(input, output) };
      }
      const rows = ([...PROSE, ...CODE_CASES] as CaseId[]).map((c) => ({ c, value: convert(input, o, c) }));
      return {
        output: rows.map((r) => `${CASE_LABEL[r.c]}:\n${r.value}`).join("\n\n"),
        view: (
          <ul className="space-y-2.5">
            {rows.map((r) => (
              <li key={r.c} className="rounded-xl border border-line bg-surface px-3.5 py-2.5">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-[12px] font-semibold text-fg-muted">{CASE_LABEL[r.c]}</span>
                  <CopyButton text={r.value} />
                </div>
                <p className="mt-1 whitespace-pre-wrap break-words font-mono text-[13px] text-fg">{r.value || " "}</p>
              </li>
            ))}
          </ul>
        ),
      };
    },
  };
}

const slugSpec: TextToolSpec<SlugOptions> = {
  defaults: SLUG_DEFAULTS,
  sample: "10 Best Places to Visit in Kerala (2026 Guide)\nCrème Brûlée: A Beginner's Recipe\nQ&A with our CEO — what's next?",
  placeholder: "Type or paste titles, one per line.",
  outputFilename: () => "slugs.txt",
  Options: ({ options: o, set }) => (
    <>
      <Segmented<SlugOptions["separator"]>
        label="Separator"
        value={o.separator}
        onChange={(separator) => set({ separator })}
        options={[
          { value: "-", label: "Hyphen -" },
          { value: "_", label: "Underscore _" },
        ]}
      />
      <NumberField label="Max length (0 = none)" value={o.maxLength} min={0} max={200} onChange={(v) => set({ maxLength: Math.max(0, Math.min(200, Math.round(v) || 0)) })} />
      <Check label="Lower case" checked={o.lowercase} onChange={(lowercase) => set({ lowercase })} />
      <Check label="English letters only" hint="Off keeps Hindi and other scripts" checked={o.asciiOnly} onChange={(asciiOnly) => set({ asciiOnly })} />
      <Check label="& → and" checked={o.ampersand} onChange={(ampersand) => set({ ampersand })} />
      <Check label="Drop a, the, of…" checked={o.dropStopWords} onChange={(dropStopWords) => set({ dropStopWords })} />
    </>
  ),
  transform: (input, o) => {
    const output = slugifyLines(input, o);
    const longest = Math.max(0, ...output.split("\n").map((l) => l.length));
    return { output, stats: [`${n(output.split("\n").filter(Boolean).length)} slug${output.split("\n").filter(Boolean).length === 1 ? "" : "s"}`, `longest ${longest} characters`] };
  },
};

export default textWidget({
  "case-converter": preset(caseSpec("all", false)),
  lowercase: preset(caseSpec("lower", false)),
  uppercase: preset(caseSpec("upper", false)),
  "title-case": preset(caseSpec("title", false)),
  "sentence-case": preset(caseSpec("sentence", false)),
  "camel-case": preset(caseSpec("camel", true)),
  "pascal-case": preset(caseSpec("pascal", true)),
  "snake-case": preset(caseSpec("snake", true)),
  "kebab-case": preset(caseSpec("kebab", true)),
  "constant-case": preset(caseSpec("constant", true)),
  "dot-case": preset(caseSpec("dot", true)),
  "path-case": preset(caseSpec("path", true)),
  "slug-generator": preset(slugSpec),
});
