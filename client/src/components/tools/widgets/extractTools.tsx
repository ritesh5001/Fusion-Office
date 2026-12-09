"use client";

/** Extractors (lib/tools/engines/extract.ts) and the text redactor (lib/tools/engines/textMisc.ts). */
import { extractEmails, extractHashtags, extractMarkdownLinks, extractMentions, extractNumbers, extractPhones, extractUrls, finish, makeRegex, regexMatches, type ListOptions } from "@/lib/tools/engines/extract";
import { REDACT_KINDS, redactText, type RedactStyle } from "@/lib/tools/engines/textMisc";
import type { PiiKind } from "@/lib/tools/pii";
import { Segmented, TextArea, TextInput } from "../controls";
import type { TextToolSpec } from "../shells/TextShell";
import { Check, ItemTable, listOutput, n, plural, preset, textWidget } from "./kit";
import { cn } from "@/lib/cn";

const MIXED = `Hi team! Our launch notes are at https://fusion.office/notes/launch-2026 (see also www.example.com/faq).
Write to asha.verma@example.co.in or support@fusionoffice.in — not to old@example.
Call Rahul on +91 98765 43210 or the office at 022-2345 6789. Order no. 1234567890123456.
The total was ₹1,25,000.50 for 3 licences, up 12.5% from last year.
#launch #ProductHunt @fusion_office @asha_v thanks for the help!`;

const listOpts = ({ options: o, set }: { options: ListOptions; set: (p: Partial<ListOptions>) => void }) => (
  <>
    <Check label="Remove duplicates" checked={o.unique} onChange={(unique) => set({ unique })} />
    <Check label="Sort A → Z" checked={o.sort} onChange={(sort) => set({ sort })} />
  </>
);

function lister(find: (text: string) => string[], noun: [string, string], extra: Partial<TextToolSpec<ListOptions>> = {}): TextToolSpec<ListOptions> {
  return {
    defaults: { unique: true, sort: false },
    sample: MIXED,
    mono: false,
    outputLabel: noun[1][0].toUpperCase() + noun[1].slice(1),
    placeholder: "Paste any text: emails, web pages, chats, documents.",
    outputFilename: () => `${noun[1].replace(/\s+/g, "-")}.txt`,
    emptyOutput: `No ${noun[1]} found.`,
    Options: listOpts,
    transform: (input, o) => {
      const all = find(input);
      return listOutput(finish(all, o), noun, all.length);
    },
    ...extra,
  };
}

// ── Phones and numbers, with more detail ─────────────────────────────────

interface PhoneOpts extends ListOptions {
  normalize: boolean;
}

const phones: TextToolSpec<PhoneOpts> = {
  defaults: { unique: true, sort: false, normalize: true },
  sample: MIXED + "\nUS office: +1 (415) 555-0199. London: +44 20 7946 0958.",
  mono: false,
  outputLabel: "Phone numbers",
  placeholder: "Paste text with phone numbers. Indian numbers are recognised with or without +91.",
  outputFilename: () => "phone-numbers.txt",
  emptyOutput: "No phone numbers found.",
  Options: ({ options: o, set }) => (
    <>
      <Check label="Write as +91XXXXXXXXXX" checked={o.normalize} onChange={(normalize) => set({ normalize })} />
      {listOpts({ options: o, set })}
    </>
  ),
  transform: (input, o) => {
    const found = extractPhones(input);
    const value = (p: (typeof found)[number]) => (o.normalize && p.e164 ? p.e164 : p.value);
    const list = finish(found.map(value), o, (v) => v.replace(/\D/g, ""));
    const kind = new Map(found.map((p) => [value(p), p.kind]));
    return {
      ...listOutput(list, ["phone number", "phone numbers"], found.length),
      view: list.length ? <ItemTable rows={list.map((v) => ({ key: v, cells: [v, kind.get(v) ?? ""] }))} empty="" /> : undefined,
    };
  },
};

interface NumOpts extends ListOptions {
  integers: boolean;
  plain: boolean;
}

const numbers: TextToolSpec<NumOpts> = {
  defaults: { unique: false, sort: false, integers: false, plain: false },
  sample: "Sales: ₹1,25,000.50 in March, 98,500 in April and 1,10,250 in May. Returns were -3.5% (12 orders). Model A4 and COVID19 aren't numbers here.",
  mono: false,
  outputLabel: "Numbers",
  placeholder: "Paste text containing numbers.",
  outputFilename: () => "numbers.txt",
  emptyOutput: "No numbers found.",
  Options: ({ options: o, set }) => (
    <>
      <Check label="Whole numbers only" checked={o.integers} onChange={(integers) => set({ integers })} />
      <Check label="Remove commas (1,000 → 1000)" checked={o.plain} onChange={(plain) => set({ plain })} />
      {listOpts({ options: o, set })}
    </>
  ),
  transform: (input, o) => {
    const found = extractNumbers(input, { integersOnly: o.integers });
    let list = found.map((f) => (o.plain ? String(f.number) : f.value));
    if (o.unique) list = [...new Set(list)];
    if (o.sort) list = [...list].sort((a, b) => Number(a.replace(/,/g, "")) - Number(b.replace(/,/g, "")));
    const sum = found.reduce((s, f) => s + f.number, 0);
    return {
      output: list.join("\n"),
      stats: found.length ? [plural(found.length, "number"), `sum ${sum.toLocaleString("en-IN", { maximumFractionDigits: 4 })}`, `average ${(sum / found.length).toLocaleString("en-IN", { maximumFractionDigits: 4 })}`] : [],
    };
  },
};

// ── Markdown links ───────────────────────────────────────────────────────

type MdKind = "all" | "link" | "image";
const mdLinks: TextToolSpec<{ show: MdKind; urlsOnly: boolean; unique: boolean }> = {
  defaults: { show: "all", urlsOnly: false, unique: false },
  sample: "# Release notes\n\nRead the [guide](https://fusion.office/guides/start \"Start here\") and the [FAQ][faq].\n\n![Screenshot](/img/screen.png)\n\nQuestions? <mailto:help@fusion.office> or <https://fusion.office/contact>.\n\n```md\n[not a link](inside-code)\n```\n\n[faq]: https://fusion.office/faq",
  outputLabel: "Links",
  placeholder: "Paste Markdown (README, docs, notes).",
  outputFilename: () => "markdown-links.txt",
  emptyOutput: "No links found.",
  Options: ({ options: o, set }) => (
    <>
      <Segmented<MdKind>
        label="Show"
        value={o.show}
        onChange={(show) => set({ show })}
        options={[
          { value: "all", label: "Everything" },
          { value: "link", label: "Links" },
          { value: "image", label: "Images" },
        ]}
      />
      <Check label="URLs only" checked={o.urlsOnly} onChange={(urlsOnly) => set({ urlsOnly })} />
      <Check label="Remove duplicates" checked={o.unique} onChange={(unique) => set({ unique })} />
    </>
  ),
  transform: (input, o) => {
    let links = extractMarkdownLinks(input).filter((l) => (o.show === "all" ? l.type !== "definition" : o.show === "image" ? l.type === "image" : l.type !== "image" && l.type !== "definition"));
    if (o.unique) links = links.filter((l, i) => links.findIndex((m) => m.url === l.url) === i);
    return {
      output: links.map((l) => (o.urlsOnly ? l.url : `${l.text}\t${l.url}`)).join("\n"),
      stats: [plural(links.length, "link")],
      view: links.length ? <ItemTable rows={links.map((l, i) => ({ key: `${i}`, cells: [<span key="t" className="font-sans">{l.text}</span>, <span key="u" className="break-all">{l.url}</span>, `${l.type} · line ${l.line}`] }))} empty="" /> : undefined,
    };
  },
};

// ── Regex matches ────────────────────────────────────────────────────────

const regexExtract: TextToolSpec<{ pattern: string; flags: string; group: number; unique: boolean }> = {
  defaults: { pattern: "INV-\\d{4}-(\\d+)", flags: "i", group: 0, unique: false },
  sample: "Paid INV-2026-0042 and INV-2026-0107 today. inv-2025-0999 is overdue; INV-2026-0042 was sent twice.",
  outputLabel: "Matches",
  placeholder: "Paste the text to search.",
  outputFilename: () => "matches.txt",
  emptyOutput: "No matches.",
  Options: ({ options: o, set }) => (
    <>
      <TextInput label="Pattern" value={o.pattern} onChange={(pattern) => set({ pattern })} placeholder="e.g. \\b[A-Z]{3}-\\d+\\b" />
      <TextInput label="Flags" value={o.flags} onChange={(flags) => set({ flags: flags.replace(/[^dgimsuvy]/g, "") })} placeholder="i, m, s, u" />
      <Segmented<number>
        label="Return"
        value={o.group}
        onChange={(group) => set({ group })}
        options={[
          { value: 0, label: "Whole match" },
          { value: 1, label: "Group 1" },
          { value: 2, label: "Group 2" },
        ]}
      />
      <Check label="Remove duplicates" checked={o.unique} onChange={(unique) => set({ unique })} />
    </>
  ),
  transform: (input, o) => {
    if (!o.pattern) return { output: "", stats: ["Enter a pattern"] };
    let re: RegExp;
    try {
      re = makeRegex(o.pattern, o.flags);
    } catch (e) {
      return { output: "", error: { message: e instanceof Error ? e.message : "Invalid pattern" } };
    }
    const ms = regexMatches(input, re, 20000);
    let list = ms.map((m) => (o.group ? (m.groups[o.group - 1] ?? "") : m.match)).filter((v) => v !== "");
    if (o.unique) list = [...new Set(list)];
    return { output: list.join("\n"), stats: [plural(ms.length, "match", "matches"), o.unique && list.length !== ms.length ? `${n(list.length)} unique` : ""].filter(Boolean) };
  },
};

// ── Redactor ─────────────────────────────────────────────────────────────

interface RedactOpts {
  kinds: PiiKind[];
  custom: string;
  style: RedactStyle;
}

const redactor: TextToolSpec<RedactOpts> = {
  defaults: { kinds: ["email", "phone", "aadhaar", "pan", "card", "gstin", "ifsc", "iban"], custom: "", style: "label" },
  sample: "Hi, I'm Asha Verma (asha.verma@example.com, +91 98765 43210). My PAN is ABCPE1234F and card 4111 1111 1111 1111. Please refund to IFSC HDFC0001234. Project Falcon launches Monday.",
  mono: false,
  outputLabel: "Redacted text",
  placeholder: "Paste text to hide emails, phone numbers, Aadhaar, PAN, card numbers and your own words.",
  outputFilename: () => "redacted.txt",
  Options: ({ options: o, set }) => (
    <>
      <Segmented<RedactStyle>
        label="Replace with"
        value={o.style}
        onChange={(style) => set({ style })}
        options={[
          { value: "label", label: "[EMAIL]" },
          { value: "block", label: "█████" },
          { value: "mask", label: "••••3210" },
        ]}
      />
      <fieldset className="min-w-[260px] flex-1">
        <legend className="mb-1.5 text-[13px] font-medium text-fg">Find</legend>
        <div className="flex flex-wrap gap-1.5">
          {REDACT_KINDS.map(({ kind, label }) => {
            const on = o.kinds.includes(kind);
            return (
              <button
                key={kind}
                type="button"
                aria-pressed={on}
                onClick={() => set({ kinds: on ? o.kinds.filter((k) => k !== kind) : [...o.kinds, kind] })}
                className={cn("rounded-full px-2.5 py-1 text-[12.5px] ring-1 ring-inset", on ? "bg-brand-500/15 text-fg ring-brand-400/50" : "text-fg-muted ring-line hover:text-fg")}
              >
                {label}
              </button>
            );
          })}
        </div>
      </fieldset>
      <TextArea label="Also hide these words or names (one per line)" value={o.custom} onChange={(custom) => set({ custom })} rows={2} placeholder={"Asha Verma\nProject Falcon"} />
    </>
  ),
  transform: (input, o) => {
    const r = redactText(input, { kinds: o.kinds, custom: o.custom, style: o.style });
    const total = Object.values(r.counts).reduce((a, b) => a + (b ?? 0), 0);
    return { output: r.output, stats: total ? [`${plural(total, "item")} hidden`, ...Object.entries(r.counts).map(([k, v]) => `${v} ${k === "custom" ? "custom" : REDACT_KINDS.find((x) => x.kind === k)?.label.toLowerCase()}`)] : ["Nothing found to hide"] };
  },
};

export default textWidget({
  "extract-urls": preset(lister((t) => extractUrls(t).map((f) => f.value), ["URL", "URLs"])),
  "extract-emails": preset(lister((t) => extractEmails(t).map((f) => f.value), ["email address", "email addresses"])),
  "extract-hashtags": preset(lister((t) => extractHashtags(t).map((f) => f.value), ["hashtag", "hashtags"])),
  "extract-mentions": preset(lister((t) => extractMentions(t).map((f) => f.value), ["mention", "mentions"])),
  "extract-phone-numbers": preset(phones),
  "extract-numbers": preset(numbers),
  "markdown-link-extractor": preset(mdLinks),
  "regex-match-extractor": preset(regexExtract),
  "text-redactor": preset(redactor),
});
