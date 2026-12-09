"use client";

/** Secure random generators (lib/tools/engines/random.ts). Passwords first; PINs, passphrases and IDs reuse this module. */
import { entropyBits, generatePassword, pools, strength, type PasswordOptions } from "@/lib/tools/engines/random";
import { lorem, type LoremOptions } from "@/lib/tools/engines/textMisc";
import type { ToolDef } from "@/lib/tools/registry";
import { Segmented, Slider, Toggle } from "../controls";
import { GeneratorShell, type GeneratorSpec } from "../shells/GeneratorShell";
import { cn } from "@/lib/cn";

type PwOpts = PasswordOptions & { count: number };

const METER = ["bg-rose-500", "bg-orange-400", "bg-amber-300", "bg-lime-300", "bg-emerald-400"];

const password: GeneratorSpec<PwOpts> = {
  defaults: { length: 16, lower: true, upper: true, digits: true, symbols: true, avoidAmbiguous: false, count: 1 },
  filename: "passwords.txt",
  problem: (o) => (pools(o).length ? null : "Choose at least one kind of character."),
  generate: (o) => Array.from({ length: o.count }, () => generatePassword(o)),
  Options: ({ options: o, set }) => (
    <>
      <Slider label="Length" value={o.length} onChange={(length) => set({ length })} min={6} max={64} format={(v) => `${v} characters`} />
      <fieldset className="space-y-2.5">
        <legend className="mb-1 text-[13px] font-medium text-fg">Use</legend>
        <Toggle label="Lowercase (a–z)" checked={o.lower} onChange={(lower) => set({ lower })} />
        <Toggle label="Uppercase (A–Z)" checked={o.upper} onChange={(upper) => set({ upper })} />
        <Toggle label="Numbers (0–9)" checked={o.digits} onChange={(digits) => set({ digits })} />
        <Toggle label="Symbols (!@#$…)" checked={o.symbols} onChange={(symbols) => set({ symbols })} />
      </fieldset>
      <Toggle label="Avoid look-alike characters" hint="Leaves out 0 O 1 l I and quotes, for passwords you'll read out or type by hand." checked={o.avoidAmbiguous} onChange={(avoidAmbiguous) => set({ avoidAmbiguous })} />
      <Segmented
        label="How many"
        value={o.count}
        onChange={(count) => set({ count })}
        options={[
          { value: 1, label: "1" },
          { value: 5, label: "5" },
          { value: 10, label: "10" },
        ]}
      />
    </>
  ),
  Detail: ({ value, options: o }) => {
    const s = strength(entropyBits(pools(o).join("").length, value.length));
    return (
      <div className="mt-2.5">
        <div className="flex gap-1" aria-hidden="true">
          {[0, 1, 2, 3, 4].map((i) => (
            <span key={i} className={cn("h-1.5 flex-1 rounded-full", i <= s.score ? METER[s.score] : "bg-line")} />
          ))}
        </div>
        <p className="mt-1.5 text-[12.5px] text-fg-muted">
          <span className="font-medium text-fg">{s.label}</span> · {Math.round(s.bits)} bits · {s.crackTime} to try every combination at 10 billion guesses a second
        </p>
      </div>
    );
  },
};

const LOREM_MAX: Record<LoremOptions["unit"], number> = { paragraphs: 20, sentences: 50, words: 500 };

const loremIpsum: GeneratorSpec<LoremOptions> = {
  defaults: { unit: "paragraphs", count: 3, startWithLorem: true, html: false },
  filename: "lorem-ipsum.txt",
  action: "New text",
  prose: true,
  mono: false,
  generate: (o) => [lorem(o)],
  Options: ({ options: o, set }) => (
    <>
      <Segmented<LoremOptions["unit"]>
        label="Make"
        value={o.unit}
        onChange={(unit) => set({ unit, count: Math.min(o.count, LOREM_MAX[unit]) })}
        options={[
          { value: "paragraphs", label: "Paragraphs" },
          { value: "sentences", label: "Sentences" },
          { value: "words", label: "Words" },
        ]}
      />
      <Slider label="How many" value={o.count} onChange={(count) => set({ count })} min={1} max={LOREM_MAX[o.unit]} format={(v) => `${v} ${o.unit === "paragraphs" ? (v === 1 ? "paragraph" : "paragraphs") : o.unit === "sentences" ? (v === 1 ? "sentence" : "sentences") : v === 1 ? "word" : "words"}`} />
      <Toggle label="Start with “Lorem ipsum dolor sit amet…”" checked={o.startWithLorem} onChange={(startWithLorem) => set({ startWithLorem })} />
      {o.unit !== "words" && <Toggle label="Wrap in <p> tags" hint="For pasting into HTML." checked={o.html} onChange={(html) => set({ html })} />}
    </>
  ),
};

const GENERATORS: Record<string, GeneratorSpec<never>> = {
  "password-generator": password as unknown as GeneratorSpec<never>,
  "lorem-ipsum": loremIpsum as unknown as GeneratorSpec<never>,
};

export default function RandomTools({ tool }: { tool: ToolDef }) {
  const spec = GENERATORS[tool.slug];
  return spec ? <GeneratorShell spec={spec} /> : null;
}
