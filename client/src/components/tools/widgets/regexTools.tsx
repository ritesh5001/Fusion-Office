"use client";

/**
 * Regex tester, splitter and pattern library (lib/tools/engines/regex.ts).
 * Patterns run in a Web Worker that's stopped after a second, so a runaway
 * pattern never freezes the page.
 */
import { Fragment, type ReactNode } from "react";
import Link from "next/link";
import type { ToolDef } from "@/lib/tools/registry";
import { PATTERN_GROUPS, PATTERNS, RegexTimeout, regexError, runRegexInWorker, type Pattern, type RegexRun } from "@/lib/tools/engines/regex";
import { Segmented, TextInput } from "../controls";
import { ReferenceShell, type ReferenceSpec } from "../shells/ReferenceShell";
import { TextShell, type TextOutput, type TextToolSpec } from "../shells/TextShell";
import { CopyButton } from "../shells/parts";
import { Check, ItemTable, n, plural, ReportHeading } from "./kit";
import { cn } from "@/lib/cn";

interface Flags {
  i: boolean;
  m: boolean;
  s: boolean;
  u: boolean;
}

const flagString = (f: Flags) => `g${f.i ? "i" : ""}${f.m ? "m" : ""}${f.s ? "s" : ""}${f.u ? "u" : ""}`;

const FlagChecks = ({ options: o, set }: { options: Flags; set: (p: Partial<Flags>) => void }) => (
  <>
    <Check label="Ignore case (i)" checked={o.i} onChange={(i) => set({ i })} />
    <Check label="^ $ per line (m)" checked={o.m} onChange={(m) => set({ m })} />
    <Check label=". matches newlines (s)" checked={o.s} onChange={(s) => set({ s })} />
    <Check label="Unicode (u)" checked={o.u} onChange={(u) => set({ u })} />
  </>
);

/** Runs a job in the worker; turns syntax errors and timeouts into the shell's error box. */
async function run(job: Parameters<typeof runRegexInWorker>[0]): Promise<RegexRun | TextOutput> {
  const bad = regexError(job.pattern, job.flags);
  if (bad) return { output: "", error: { message: `The pattern isn't valid: ${bad}` } };
  try {
    return await runRegexInWorker(job, 1000);
  } catch (e) {
    if (e instanceof RegexTimeout) return { output: "", error: { message: e.message } };
    throw e;
  }
}

const MARKS = ["bg-amber-300/30 ring-amber-300/60", "bg-sky-400/30 ring-sky-400/60"];
const MAX_HIGHLIGHT = 200_000;

/** The test text with every match highlighted. */
function Highlighted({ text, r }: { text: string; r: RegexRun }) {
  const out: ReactNode[] = [];
  let at = 0;
  r.matches.forEach((m, i) => {
    if (!m.match || m.index < at || m.index > MAX_HIGHLIGHT) return;
    out.push(text.slice(at, m.index));
    out.push(
      <mark key={i} title={`Match ${i + 1}`} className={cn("rounded-[3px] text-fg ring-1 ring-inset", MARKS[i % 2])}>
        {m.match}
      </mark>,
    );
    at = m.index + m.match.length;
  });
  out.push(text.slice(at, Math.max(at, MAX_HIGHLIGHT)));
  return <pre className="whitespace-pre-wrap break-words font-mono text-[13px] leading-[1.7] text-fg-muted">{out.map((x, i) => <Fragment key={i}>{x}</Fragment>)}</pre>;
}

type TesterOpts = Flags & { pattern: string; mode: "find" | "replace"; replace: string };

const tester: TextToolSpec<TesterOpts> = {
  defaults: { pattern: "(?<user>[\\w.+-]+)@(?<domain>[\\w-]+(?:\\.[\\w-]+)+)", i: true, m: false, s: false, u: false, mode: "find", replace: "$<user> at $<domain>" },
  sample: "Write to asha.verma@example.co.in or support@fusion.example.com.\nNot an email: @handle, user@localhost, a@b",
  inputLabel: "Test text",
  report: true,
  loading: "Running the pattern…",
  placeholder: "Paste the text to test the pattern on.",
  outputFilename: (o) => (o.mode === "replace" ? "replaced.txt" : "matches.txt"),
  initial: () => {
    const h = new URLSearchParams(window.location.hash.slice(1));
    const pattern = h.get("pattern");
    if (!pattern) return null;
    const f = h.get("flags") ?? "";
    return { input: h.get("text") ?? undefined, options: { pattern, i: f.includes("i"), m: f.includes("m"), s: f.includes("s"), u: f.includes("u"), mode: "find" } };
  },
  Options: ({ options: o, set }) => (
    <>
      <div className="basis-full">
        <TextInput label="Pattern" value={o.pattern} onChange={(pattern) => set({ pattern })} placeholder="e.g. \d{6} for an Indian PIN code" />
      </div>
      <FlagChecks options={o} set={set} />
      <Segmented<TesterOpts["mode"]>
        label="Do"
        value={o.mode}
        onChange={(mode) => set({ mode })}
        options={[
          { value: "find", label: "Find matches" },
          { value: "replace", label: "Replace" },
        ]}
      />
      {o.mode === "replace" && <TextInput label="Replace with" hint="$1, $<name>, $& (the match)" value={o.replace} onChange={(replace) => set({ replace })} />}
    </>
  ),
  transform: async (input, o) => {
    if (!o.pattern) return { output: "", view: <p className="text-[14px] text-fg-muted">Type a pattern above.</p> };
    const r = await run({ pattern: o.pattern, flags: flagString(o), text: input, replace: o.mode === "replace" ? o.replace : null, split: false, limit: 5000 });
    if (!("matches" in r)) return r;
    const count = `${r.truncated ? "First " : ""}${plural(r.matches.length, "match", "matches")}`;
    if (o.mode === "replace") return { output: r.replaced ?? "", stats: [`${count} replaced`] };
    const names = r.groupNames;
    const groups = r.matches[0]?.groups.length ?? 0;
    return {
      output: r.matches.map((m) => m.match).join("\n"),
      stats: [count],
      view: (
        <div>
          <ReportHeading>{r.matches.length ? count : "No matches"}</ReportHeading>
          <Highlighted text={input} r={r} />
          {r.matches.length > 0 && (
            <>
              <ReportHeading>Matches{groups ? " and groups" : ""}</ReportHeading>
              <div className="overflow-x-auto">
                <ItemTable
                  empty=""
                  rows={r.matches.slice(0, 500).map((m, i) => ({
                    key: String(i),
                    cells: [
                      <span key="m" className="break-all">{m.match || <em className="text-fg-subtle">empty</em>}</span>,
                      ...m.groups.map((g, gi) => (
                        <span key={gi} className="break-all">
                          <span className="text-fg-subtle">{names[gi] ?? gi + 1}: </span>
                          {g ?? <em className="text-fg-subtle">none</em>}
                        </span>
                      )),
                      `at ${n(m.index)}`,
                    ],
                  }))}
                />
              </div>
              {r.matches.length > 500 && <p className="mt-2 text-[12.5px] text-fg-subtle">The table shows the first 500. Copy or Download has all {n(r.matches.length)}.</p>}
            </>
          )}
        </div>
      ),
    };
  },
};

type SplitOpts = Flags & { pattern: string; trim: boolean; dropEmpty: boolean };

const splitter: TextToolSpec<SplitOpts> = {
  defaults: { pattern: "[,;|]\\s*", i: false, m: false, s: false, u: false, trim: true, dropEmpty: true },
  sample: "pens, notebooks;markers | staplers,, glue sticks;  scissors",
  loading: "Splitting…",
  placeholder: "Paste the text to split.",
  outputFilename: () => "split.txt",
  Options: ({ options: o, set }) => (
    <>
      <TextInput label="Split on (regex)" value={o.pattern} onChange={(pattern) => set({ pattern })} placeholder="e.g. [,;] or \s+" />
      <Check label="Ignore case (i)" checked={o.i} onChange={(i) => set({ i })} />
      <Check label="Trim each piece" checked={o.trim} onChange={(trim) => set({ trim })} />
      <Check label="Drop empty pieces" checked={o.dropEmpty} onChange={(dropEmpty) => set({ dropEmpty })} />
    </>
  ),
  transform: async (input, o) => {
    if (!o.pattern) return { output: input };
    const r = await run({ pattern: o.pattern, flags: flagString(o), text: input, replace: null, split: true, limit: 1 });
    if (!("matches" in r)) return r;
    let parts = (r.parts ?? []).map((p) => (p === undefined ? "" : p));
    if (o.trim) parts = parts.map((p) => p.trim());
    if (o.dropEmpty) parts = parts.filter((p) => p !== "");
    return { output: parts.join("\n"), stats: [plural(parts.length, "piece")] };
  },
};

// ── Library ──────────────────────────────────────────────────────────────

/** A link that opens the tester with this pattern and its examples. */
const testLink = (p: Pattern) => {
  const anchored = /^\^|\$$/.test(p.pattern) && !p.flags.includes("m");
  const h = new URLSearchParams({ pattern: p.pattern, flags: p.flags + (anchored ? "m" : ""), text: [...p.matches, ...p.rejects].join("\n") });
  return `/tools/regex-tester#${h.toString()}`;
};

const library: ReferenceSpec<Pattern> = {
  rows: PATTERNS,
  id: (p) => p.id,
  group: (p) => p.group,
  groups: PATTERN_GROUPS,
  placeholder: "Search a pattern, like email, PAN, date or hex colour",
  haystack: (p) => `${p.name} ${p.description} ${p.matches.join(" ")}`,
  Row: ({ row: p }) => (
    <div className="space-y-2">
      <div className="flex flex-wrap items-start gap-x-4 gap-y-2">
        <div className="min-w-0 flex-1">
          <h3 className="text-[15px] font-semibold text-fg">
            <a href={`#${p.id}`} className="hover:underline">
              {p.name}
            </a>
          </h3>
          <p className="mt-0.5 text-[14px] leading-relaxed text-fg-muted">{p.description}</p>
        </div>
        <div className="flex gap-2">
          <CopyButton text={p.pattern} label="Copy" />
          <Link href={testLink(p)} className="btn btn-secondary btn-sm">
            Test it
          </Link>
        </div>
      </div>
      <code className="block overflow-x-auto whitespace-pre rounded-lg bg-sunken px-3 py-2 font-mono text-[13px] text-fg">
        /{p.pattern}/{p.flags}
      </code>
      <p className="flex flex-wrap gap-x-4 gap-y-1 text-[12.5px]">
        <span className="text-emerald-300">Matches: {p.matches.map((m) => `“${m}”`).join(", ")}</span>
        {p.rejects.length > 0 && <span className="text-fg-subtle">Not: {p.rejects.map((m) => `“${m}”`).join(", ")}</span>}
      </p>
    </div>
  ),
};

const TESTERS: Record<string, TextToolSpec<never>> = {
  "regex-tester": tester as unknown as TextToolSpec<never>,
  "regex-splitter": splitter as unknown as TextToolSpec<never>,
};

export default function RegexTools({ tool }: { tool: ToolDef }) {
  if (tool.slug === "regex-library") return <ReferenceShell spec={library} />;
  const spec = TESTERS[tool.slug];
  return spec ? <TextShell spec={spec} /> : null;
}
