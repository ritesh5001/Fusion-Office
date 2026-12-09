"use client";

/** Secure random generators (lib/tools/engines/random.ts). Passwords first; PINs, passphrases and IDs reuse this module. */
import {
  bytesTo,
  cryptoBytes,
  cryptoInt,
  entropyBits,
  generatePassword,
  hexToRgb,
  idsForOnePercentCollision,
  NANOID_ALPHABET,
  parseDice,
  pools,
  randomColor,
  randomFrom,
  randomName,
  randomNumbers,
  rollDice,
  SETS,
  shuffle,
  strength,
  usernameFor,
  uuidV4,
  uuidV7,
  uuidV7Time,
  type ColorMood,
  type NameRegion,
  type PasswordOptions,
} from "@/lib/tools/engines/random";
import { WORDS } from "@/lib/tools/engines/words";
import { lorem, type LoremOptions } from "@/lib/tools/engines/textMisc";
import type { ToolDef } from "@/lib/tools/registry";
import { NumberField, Segmented, Slider, TextArea, TextInput, Toggle } from "../controls";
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

// ── IDs, keys and strings ────────────────────────────────────────────────

const g = <O,>(spec: GeneratorSpec<O>) => spec as unknown as GeneratorSpec<never>;
const HowMany = ({ value, onChange, options = [1, 5, 10, 25] }: { value: number; onChange: (v: number) => void; options?: number[] }) => (
  <Segmented label="How many" value={value} onChange={onChange} options={options.map((n) => ({ value: n, label: String(n) }))} />
);
const Note = ({ children }: { children: React.ReactNode }) => <p className="text-[12.5px] leading-relaxed text-fg-muted">{children}</p>;
const clampInt = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Math.round(Number.isFinite(v) ? v : lo)));
const fmtBig = (n: number) => (n >= 1e15 ? n.toExponential(1).replace("e+", " × 10^") : Math.round(n).toLocaleString("en-IN"));

interface UuidOpts {
  version: "v4" | "v7";
  count: number;
  upper: boolean;
  hyphens: boolean;
}
const uuid: GeneratorSpec<UuidOpts> = {
  defaults: { version: "v4", count: 5, upper: false, hyphens: true },
  filename: "uuids.txt",
  generate: (o) =>
    Array.from({ length: o.count }, (_, i) => {
      // v7 IDs made in the same millisecond still sort in order.
      let id = o.version === "v7" ? uuidV7(Date.now() + i) : uuidV4();
      if (!o.hyphens) id = id.replace(/-/g, "");
      return o.upper ? id.toUpperCase() : id;
    }),
  Detail: ({ value, options: o }) => {
    if (o.version !== "v7") return null;
    const t = uuidV7Time(value.length === 32 ? `${value.slice(0, 8)}-${value.slice(8, 12)}-${value.slice(12, 16)}` : value);
    return t === null ? null : <p className="mt-1.5 text-[12px] text-fg-muted">Created {new Date(t).toISOString()}</p>;
  },
  Options: ({ options: o, set }) => (
    <>
      <Segmented
        label="Version"
        value={o.version}
        onChange={(version) => set({ version })}
        options={[
          { value: "v4", label: "v4 (random)", hint: "The usual choice" },
          { value: "v7", label: "v7 (time-ordered)", hint: "Sorts by creation time" },
        ]}
      />
      <HowMany value={o.count} onChange={(count) => set({ count })} options={[1, 5, 10, 50]} />
      <Toggle label="Hyphens" checked={o.hyphens} onChange={(hyphens) => set({ hyphens })} />
      <Toggle label="Uppercase" checked={o.upper} onChange={(upper) => set({ upper })} />
      <Note>{o.version === "v4" ? "122 random bits each. You'd need about 2.7 quintillion of them for even odds of one repeat." : "48 bits of Unix milliseconds, then 74 random bits. Good as database keys: new rows go at the end of the index."}</Note>
    </>
  ),
};

const NANO_SETS: Record<string, string> = {
  url: NANOID_ALPHABET,
  alnum: SETS.digits + SETS.lower + SETS.upper,
  lower: SETS.digits + SETS.lower,
  hex: "0123456789abcdef",
  numbers: SETS.digits,
};
interface NanoOpts {
  size: number;
  set: string;
  custom: string;
  count: number;
}
const nanoAlphabet = (o: NanoOpts) => (o.set === "custom" ? [...new Set([...o.custom])].join("") : NANO_SETS[o.set]);
const nanoid: GeneratorSpec<NanoOpts> = {
  defaults: { size: 21, set: "url", custom: "abcdef123456", count: 5 },
  filename: "ids.txt",
  problem: (o) => (nanoAlphabet(o).length < 2 ? "Enter at least two different characters." : null),
  generate: (o) => Array.from({ length: o.count }, () => randomFrom(nanoAlphabet(o), o.size)),
  Options: ({ options: o, set }) => {
    const a = nanoAlphabet(o).length;
    return (
      <>
        <Slider label="Length" value={o.size} onChange={(size) => set({ size })} min={4} max={64} format={(v) => `${v} characters`} />
        <Segmented
          label="Alphabet"
          value={o.set}
          onChange={(v) => set({ set: v })}
          options={[
            { value: "url", label: "URL-safe (64)" },
            { value: "alnum", label: "A–Z a–z 0–9" },
            { value: "lower", label: "a–z 0–9" },
            { value: "hex", label: "Hex" },
            { value: "numbers", label: "Digits" },
            { value: "custom", label: "Custom" },
          ]}
        />
        {o.set === "custom" && <TextInput label="Characters to use" value={o.custom} onChange={(custom) => set({ custom })} />}
        <HowMany value={o.count} onChange={(count) => set({ count })} />
        {a > 1 && (
          <Note>
            {Math.round(o.size * Math.log2(a))} bits each. About {fmtBig(idsForOnePercentCollision(a, o.size))} IDs before a 1% chance that two match.
          </Note>
        )}
      </>
    );
  },
};

interface StringOpts {
  length: number;
  lower: boolean;
  upper: boolean;
  digits: boolean;
  symbols: boolean;
  extra: string;
  count: number;
}
const stringAlphabet = (o: StringOpts) => [...new Set([...(o.lower ? SETS.lower : ""), ...(o.upper ? SETS.upper : ""), ...(o.digits ? SETS.digits : ""), ...(o.symbols ? SETS.symbols : ""), ...o.extra])].join("");
const randomString: GeneratorSpec<StringOpts> = {
  defaults: { length: 24, lower: true, upper: true, digits: true, symbols: false, extra: "", count: 5 },
  filename: "random-strings.txt",
  problem: (o) => (stringAlphabet(o).length < 2 ? "Choose at least two characters to pick from." : null),
  generate: (o) => Array.from({ length: o.count }, () => randomFrom(stringAlphabet(o), o.length)),
  Options: ({ options: o, set }) => (
    <>
      <Slider label="Length" value={o.length} onChange={(length) => set({ length })} min={1} max={128} format={(v) => `${v} characters`} />
      <fieldset className="space-y-2.5">
        <legend className="mb-1 text-[13px] font-medium text-fg">Characters</legend>
        <Toggle label="Lowercase (a–z)" checked={o.lower} onChange={(lower) => set({ lower })} />
        <Toggle label="Uppercase (A–Z)" checked={o.upper} onChange={(upper) => set({ upper })} />
        <Toggle label="Numbers (0–9)" checked={o.digits} onChange={(digits) => set({ digits })} />
        <Toggle label="Symbols" checked={o.symbols} onChange={(symbols) => set({ symbols })} />
      </fieldset>
      <TextInput label="Also use these characters" value={o.extra} onChange={(extra) => set({ extra })} placeholder="e.g. _-" />
      <HowMany value={o.count} onChange={(count) => set({ count })} />
      <Note>
        {stringAlphabet(o).length} possible characters · {Math.round(entropyBits(stringAlphabet(o).length, o.length))} bits each
      </Note>
    </>
  ),
};

type Enc = "hex" | "base64" | "base64url";
interface KeyOpts {
  bytes: number;
  enc: Enc;
  count: number;
  env: string;
}
const keyOptions = (label: string) =>
  function KeyOptions({ options: o, set }: { options: KeyOpts; set: (p: Partial<KeyOpts>) => void }) {
    return (
      <>
        <Segmented
          label={label}
          value={o.bytes}
          onChange={(bytes) => set({ bytes })}
          options={[
            { value: 16, label: "128-bit", hint: "16 bytes" },
            { value: 32, label: "256-bit", hint: "32 bytes" },
            { value: 64, label: "512-bit", hint: "64 bytes" },
          ]}
        />
        <Segmented
          label="Write as"
          value={o.enc}
          onChange={(enc) => set({ enc })}
          options={[
            { value: "hex", label: "Hex" },
            { value: "base64", label: "Base64" },
            { value: "base64url", label: "Base64URL" },
          ]}
        />
        <TextInput label="As an .env line (optional)" value={o.env} onChange={(env) => set({ env: env.replace(/[^\w]/g, "").toUpperCase() })} placeholder="SECRET_KEY" />
        <HowMany value={o.count} onChange={(count) => set({ count })} options={[1, 3, 5, 10]} />
        <Note>From the browser&apos;s cryptographic generator (crypto.getRandomValues). Nothing is sent anywhere.</Note>
      </>
    );
  };
const keyGen = (defaults: KeyOpts, label: string, filename: string): GeneratorSpec<KeyOpts> => ({
  defaults,
  filename,
  generate: (o) => Array.from({ length: o.count }, () => (o.env ? `${o.env}=` : "") + bytesTo(cryptoBytes(o.bytes), o.enc)),
  Options: keyOptions(label),
});
const secret = keyGen({ bytes: 32, enc: "hex", count: 1, env: "" }, "Key size", "secret-keys.txt");
const randomBase64 = keyGen({ bytes: 32, enc: "base64", count: 5, env: "" }, "Random bytes", "random-bytes.txt");

interface HexOpts {
  length: number;
  prefix: boolean;
  upper: boolean;
  count: number;
}
const randomHex: GeneratorSpec<HexOpts> = {
  defaults: { length: 32, prefix: false, upper: false, count: 5 },
  filename: "random-hex.txt",
  generate: (o) =>
    Array.from({ length: o.count }, () => {
      const h = randomFrom("0123456789abcdef", o.length);
      return (o.prefix ? "0x" : "") + (o.upper ? h.toUpperCase() : h);
    }),
  Options: ({ options: o, set }) => (
    <>
      <Slider label="Length" value={o.length} onChange={(length) => set({ length })} min={2} max={128} step={2} format={(v) => `${v} hex digits (${v * 4} bits)`} />
      <Toggle label="Add 0x prefix" checked={o.prefix} onChange={(prefix) => set({ prefix })} />
      <Toggle label="Uppercase" checked={o.upper} onChange={(upper) => set({ upper })} />
      <HowMany value={o.count} onChange={(count) => set({ count })} />
    </>
  ),
};

interface PinOpts {
  length: number;
  count: number;
  avoidWeak: boolean;
}
/** Repeats (1111), runs (1234, 9876) and the most-used PINs. */
const weakPin = (p: string) => /^(\d)\1+$/.test(p) || "01234567890".includes(p) || "09876543210".includes(p) || ["1212", "6969", "1004", "2000", "2580", "0852", "1122", "7777", "4321"].includes(p) || /^(19|20)\d\d$/.test(p);
const pin: GeneratorSpec<PinOpts> = {
  defaults: { length: 4, count: 5, avoidWeak: true },
  filename: "pins.txt",
  generate: (o) =>
    Array.from({ length: o.count }, () => {
      for (;;) {
        const p = randomFrom(SETS.digits, o.length);
        if (!o.avoidWeak || !weakPin(p)) return p;
      }
    }),
  Options: ({ options: o, set }) => (
    <>
      <Segmented
        label="Digits"
        value={o.length}
        onChange={(length) => set({ length })}
        options={[4, 5, 6, 8, 10, 12].map((n) => ({ value: n, label: String(n) }))}
      />
      <HowMany value={o.count} onChange={(count) => set({ count })} />
      <Toggle label="Skip easy-to-guess PINs" hint="No repeats like 1111, runs like 1234 or 9876, years like 1998, or the most common PINs." checked={o.avoidWeak} onChange={(avoidWeak) => set({ avoidWeak })} />
      <Note>A {o.length}-digit PIN has {(10 ** o.length).toLocaleString("en-IN")} possibilities. PINs are safe only where a lockout stops repeated guessing.</Note>
    </>
  ),
};

interface PhraseOpts {
  words: number;
  sep: string;
  caps: boolean;
  number: boolean;
  count: number;
}
const WORD_BITS = Math.log2(WORDS.length);
const passphrase: GeneratorSpec<PhraseOpts> = {
  defaults: { words: 5, sep: "-", caps: false, number: false, count: 5 },
  filename: "passphrases.txt",
  generate: (o) =>
    Array.from({ length: o.count }, () => {
      const ws = Array.from({ length: o.words }, () => WORDS[cryptoInt(WORDS.length)]).map((w) => (o.caps ? w[0].toUpperCase() + w.slice(1) : w));
      if (o.number) ws[cryptoInt(ws.length)] += String(cryptoInt(10));
      return ws.join(o.sep);
    }),
  Detail: ({ options: o }) => {
    const bits = o.words * WORD_BITS + (o.number ? Math.log2(10 * o.words) : 0);
    const s = strength(bits);
    return (
      <div className="mt-2.5">
        <div className="flex gap-1" aria-hidden="true">
          {[0, 1, 2, 3, 4].map((i) => (
            <span key={i} className={cn("h-1.5 flex-1 rounded-full", i <= s.score ? METER[s.score] : "bg-line")} />
          ))}
        </div>
        <p className="mt-1.5 text-[12.5px] text-fg-muted">
          <span className="font-medium text-fg">{s.label}</span> · {Math.round(bits)} bits, even if someone knows the word list
        </p>
      </div>
    );
  },
  Options: ({ options: o, set }) => (
    <>
      <Slider label="Words" value={o.words} onChange={(words) => set({ words })} min={3} max={10} format={(v) => `${v} words`} />
      <Segmented
        label="Between words"
        value={o.sep}
        onChange={(sep) => set({ sep })}
        options={[
          { value: "-", label: "Hyphen" },
          { value: " ", label: "Space" },
          { value: ".", label: "Dot" },
          { value: "_", label: "Underscore" },
          { value: "", label: "None" },
        ]}
      />
      <Toggle label="Capitalise each word" checked={o.caps} onChange={(caps) => set({ caps })} />
      <Toggle label="Add a digit" hint="For sites that insist on a number." checked={o.number} onChange={(number) => set({ number })} />
      <HowMany value={o.count} onChange={(count) => set({ count })} options={[1, 5, 10]} />
      <Note>
        {WORDS.length} words, so each adds {WORD_BITS.toFixed(1)} bits. Five words is a good master password; six for anything critical.
      </Note>
    </>
  ),
};

// ── Numbers, colours, names, picks and dice ──────────────────────────────

interface NumOpts {
  min: number;
  max: number;
  count: number;
  unique: boolean;
  sort: boolean;
  decimals: number;
}
const randomNumber: GeneratorSpec<NumOpts> = {
  defaults: { min: 1, max: 100, count: 1, unique: true, sort: false, decimals: 0 },
  filename: "random-numbers.txt",
  separator: ", ",
  problem: (o) => {
    if (![o.min, o.max, o.count].every(Number.isFinite)) return "Enter numbers for the range.";
    const r = randomNumbers({ ...o, count: Math.min(o.count, 1) });
    if ("error" in r) return r.error;
    const size = Math.floor(Math.max(o.min, o.max) * 10 ** o.decimals) - Math.ceil(Math.min(o.min, o.max) * 10 ** o.decimals) + 1;
    return o.unique && o.count > size ? `There are only ${size.toLocaleString("en-IN")} different numbers in that range.` : null;
  },
  generate: (o) => {
    const r = randomNumbers({ ...o, count: clampInt(o.count, 1, 10000) });
    if ("error" in r) return [];
    const out = r.map((n) => n.toLocaleString("en-US", { useGrouping: false, minimumFractionDigits: o.decimals, maximumFractionDigits: o.decimals }));
    return out.length > 1 ? [out.join(", ")] : out;
  },
  Options: ({ options: o, set }) => (
    <>
      <div className="grid grid-cols-2 gap-3">
        <NumberField label="From" value={o.min} onChange={(min) => set({ min })} />
        <NumberField label="To" value={o.max} onChange={(max) => set({ max })} />
      </div>
      <NumberField label="How many" value={o.count} min={1} max={10000} onChange={(count) => set({ count: clampInt(count, 1, 10000) })} />
      <Segmented
        label="Decimals"
        value={o.decimals}
        onChange={(decimals) => set({ decimals })}
        options={[0, 1, 2, 4].map((n) => ({ value: n, label: n === 0 ? "Whole" : String(n) }))}
      />
      <Toggle label="No repeats" checked={o.unique} onChange={(unique) => set({ unique })} />
      <Toggle label="Sort" checked={o.sort} onChange={(sort) => set({ sort })} />
      <Note>Both ends are included, and every number has the same chance.</Note>
    </>
  ),
};

interface ColorOpts {
  mood: ColorMood;
  count: number;
}
const toHsl = (hex: string) => {
  const [r, g2, b] = hexToRgb(hex).map((x) => x / 255);
  const max = Math.max(r, g2, b);
  const min = Math.min(r, g2, b);
  const l = (max + min) / 2;
  const d = max - min;
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  let h = 0;
  if (d) h = max === r ? ((g2 - b) / d) % 6 : max === g2 ? (b - r) / d + 2 : (r - g2) / d + 4;
  return `hsl(${Math.round((h * 60 + 360) % 360)} ${Math.round(s * 100)}% ${Math.round(l * 100)}%)`;
};
const randomColorSpec: GeneratorSpec<ColorOpts> = {
  defaults: { mood: "any", count: 6 },
  filename: "colors.txt",
  generate: (o) => Array.from({ length: o.count }, () => randomColor(o.mood).hex.toUpperCase()),
  Detail: ({ value }) => {
    const [r, g2, b] = hexToRgb(value);
    const rgb = `rgb(${r} ${g2} ${b})`;
    return (
      <div className="mt-2.5 flex items-center gap-3">
        <span className="h-12 w-20 shrink-0 rounded-lg ring-1 ring-line-strong" style={{ background: value }} aria-hidden="true" />
        <p className="font-mono text-[12.5px] leading-relaxed text-fg-muted">
          {rgb}
          <br />
          {toHsl(value)}
        </p>
      </div>
    );
  },
  Options: ({ options: o, set }) => (
    <>
      <Segmented
        label="Style"
        value={o.mood}
        onChange={(mood) => set({ mood })}
        options={[
          { value: "any", label: "Anything" },
          { value: "pastel", label: "Pastel" },
          { value: "vivid", label: "Vivid" },
          { value: "dark", label: "Dark" },
          { value: "muted", label: "Muted" },
        ]}
      />
      <HowMany value={o.count} onChange={(count) => set({ count })} options={[1, 3, 6, 12]} />
    </>
  ),
};

interface NameOpts {
  region: NameRegion;
  count: number;
  username: boolean;
  email: boolean;
}
const randomNameSpec: GeneratorSpec<NameOpts> = {
  defaults: { region: "mixed", count: 10, username: false, email: false },
  filename: "names.txt",
  mono: false,
  generate: (o) =>
    Array.from({ length: o.count }, () => {
      const n = randomName(o.region);
      const u = usernameFor(n);
      return [`${n.first} ${n.last}`, o.username && u, o.email && `${u}@example.com`].filter(Boolean).join(", ");
    }),
  Options: ({ options: o, set }) => (
    <>
      <Segmented
        label="Names from"
        value={o.region}
        onChange={(region) => set({ region })}
        options={[
          { value: "mixed", label: "Everywhere" },
          { value: "indian", label: "India" },
          { value: "western", label: "UK & US" },
          { value: "global", label: "Worldwide" },
        ]}
      />
      <HowMany value={o.count} onChange={(count) => set({ count })} options={[1, 10, 25, 50]} />
      <Toggle label="Add a username" checked={o.username} onChange={(username) => set({ username })} />
      <Toggle label="Add an email" hint="On example.com, a domain kept for examples, so no one gets mail." checked={o.email} onChange={(email) => set({ email })} />
      <Note>Made-up combinations of common names, for test data and placeholders. Any match with a real person is chance.</Note>
    </>
  ),
};

interface PickOpts {
  list: string;
  mode: "pick" | "shuffle" | "teams";
  count: number;
  teams: number;
}
const items = (o: PickOpts) => o.list.split(/\n/).map((x) => x.trim()).filter(Boolean);
const picker: GeneratorSpec<PickOpts> = {
  defaults: { list: "Asha\nBen\nChitra\nDev\nElena\nFaisal\nGita\nHugo", mode: "pick", count: 1, teams: 2 },
  filename: "picks.txt",
  mono: false,
  action: "Pick again",
  problem: (o) => {
    const n = items(o).length;
    if (n < 2) return "Enter at least two items, one a line.";
    if (o.mode === "pick" && o.count > n) return `There are only ${n} items to pick from.`;
    if (o.mode === "teams" && o.teams > n) return `There aren't enough items for ${o.teams} teams.`;
    return null;
  },
  generate: (o) => {
    const mixed = shuffle(items(o));
    if (o.mode === "pick") return mixed.slice(0, o.count);
    if (o.mode === "shuffle") return [mixed.map((x, i) => `${i + 1}. ${x}`).join("\n")];
    const teams: string[][] = Array.from({ length: o.teams }, () => []);
    mixed.forEach((x, i) => teams[i % o.teams].push(x));
    return teams.map((t, i) => `Team ${i + 1}: ${t.join(", ")}`);
  },
  Options: ({ options: o, set }) => (
    <>
      <TextArea label="Items, one a line" value={o.list} onChange={(list) => set({ list })} rows={8} hint={`${items(o).length} items`} />
      <Segmented
        label="Do"
        value={o.mode}
        onChange={(mode) => set({ mode })}
        options={[
          { value: "pick", label: "Pick" },
          { value: "shuffle", label: "Shuffle" },
          { value: "teams", label: "Make teams" },
        ]}
      />
      {o.mode === "pick" && <NumberField label="How many winners" value={o.count} min={1} onChange={(count) => set({ count: clampInt(count, 1, 1000) })} />}
      {o.mode === "teams" && <NumberField label="Teams" value={o.teams} min={2} onChange={(teams) => set({ teams: clampInt(teams, 2, 100) })} />}
      <Note>Every item has the same chance, using the browser&apos;s cryptographic generator. Winners are never picked twice.</Note>
    </>
  ),
};

interface DiceOpts {
  mode: "dice" | "coin";
  dice: string;
  times: number;
}
const dice: GeneratorSpec<DiceOpts> = {
  defaults: { mode: "dice", dice: "2d6", times: 1 },
  filename: "rolls.txt",
  mono: false,
  action: "Roll again",
  problem: (o) => (o.mode === "dice" && !parseDice(o.dice) ? "Write dice like 2d6, d20 or 3d8+2 (up to 100 dice with 2 to 1,000 sides)." : null),
  generate: (o) => {
    if (o.mode === "coin") {
      const flips = Array.from({ length: o.times }, () => (cryptoInt(2) ? "Heads" : "Tails"));
      if (flips.length === 1) return flips;
      const h = flips.filter((f) => f === "Heads").length;
      return [`${flips.join(", ")}\n${h} heads, ${flips.length - h} tails`];
    }
    const d = parseDice(o.dice)!;
    return Array.from({ length: o.times }, () => {
      const r = rollDice(d);
      const mod = d.mod ? ` ${d.mod > 0 ? "+" : "−"} ${Math.abs(d.mod)}` : "";
      return r.rolls.length === 1 && !d.mod ? String(r.total) : `${r.total}   (${r.rolls.join(" + ")}${mod})`;
    });
  },
  Options: ({ options: o, set }) => (
    <>
      <Segmented
        label="Roll"
        value={o.mode}
        onChange={(mode) => set({ mode })}
        options={[
          { value: "dice", label: "Dice" },
          { value: "coin", label: "Coin" },
        ]}
      />
      {o.mode === "dice" && (
        <>
          <div className="flex flex-wrap gap-1.5">
            {["d4", "d6", "2d6", "d8", "d10", "d12", "d20", "d100", "4d6", "3d8+2"].map((x) => (
              <button key={x} type="button" aria-pressed={o.dice === x} onClick={() => set({ dice: x })} className={cn("rounded-md px-2.5 py-1 text-[13px] ring-1", o.dice === x ? "bg-brand-500/15 text-brand-300 ring-brand-500" : "bg-sunken text-fg ring-line-strong")}>
                {x}
              </button>
            ))}
          </div>
          <TextInput label="Or write your own" value={o.dice} onChange={(v) => set({ dice: v.replace(/\s/g, "") })} placeholder="3d6+2" />
        </>
      )}
      <Segmented label={o.mode === "coin" ? "Flips" : "Rolls"} value={o.times} onChange={(times) => set({ times })} options={[1, 3, 5, 10].map((n) => ({ value: n, label: String(n) }))} />
    </>
  ),
};

const GENERATORS: Record<string, GeneratorSpec<never>> = {
  "password-generator": g(password),
  "lorem-ipsum": g(loremIpsum),
  "uuid-generator": g(uuid),
  "nanoid-generator": g(nanoid),
  "random-string": g(randomString),
  "secret-generator": g(secret),
  "random-base64": g(randomBase64),
  "random-hex": g(randomHex),
  "pin-generator": g(pin),
  "passphrase-generator": g(passphrase),
  "random-number": g(randomNumber),
  "random-color": g(randomColorSpec),
  "random-name": g(randomNameSpec),
  "random-picker": g(picker),
  "dice-roller": g(dice),
};

export default function RandomTools({ tool }: { tool: ToolDef }) {
  const spec = GENERATORS[tool.slug];
  return spec ? <GeneratorShell spec={spec} /> : null;
}
