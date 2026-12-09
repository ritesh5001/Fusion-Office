"use client";

/** Encoders and decoders (lib/tools/engines/encode.ts). Each page opens in its own direction; the switch flips it. */
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { FileUp, X } from "lucide-react";
import * as E from "@/lib/tools/engines/encode";
import { formatBytes } from "@/lib/tools/files";
import { NumberField, Segmented, Select } from "../controls";
import type { TextOutput, TextToolSpec } from "../shells/TextShell";
import { DownloadButton } from "../shells/parts";
import { Check, ItemTable, n, plural, preset, textWidget } from "./kit";

type Dir = "encode" | "decode";

/** Turns a DecodeError into the shell's error (with "Show me where" when there's an offset). */
function guard(fn: () => TextOutput): TextOutput {
  try {
    return fn();
  } catch (e) {
    if (e instanceof E.DecodeError) return { output: "", error: { message: e.message, offset: e.offset } };
    throw e;
  }
}

const DirSwitch = ({ value, onChange, labels }: { value: Dir; onChange: (d: Dir) => void; labels: [string, string] }) => (
  <Segmented<Dir>
    label="Direction"
    value={value}
    onChange={onChange}
    options={[
      { value: "encode", label: labels[0] },
      { value: "decode", label: labels[1] },
    ]}
  />
);

const bytesStat = (text: string) => `${n(E.utf8(text).length)} bytes`;

// ── JSON string ──────────────────────────────────────────────────────────

const jsonString = (dir: Dir): TextToolSpec<{ dir: Dir; quotes: boolean; ascii: boolean }> => ({
  defaults: { dir, quotes: true, ascii: false },
  sample: dir === "encode" ? 'He said "hello"\n\tand left a path: C:\\Users\\asha\nPrice: ₹499 ✓' : '"He said \\"hello\\"\\n\\tand left a path: C:\\\\Users\\\\asha\\nPrice: \\u20b9499 \\u2713"',
  outputFilename: (o) => (o.dir === "encode" ? "escaped.txt" : "unescaped.txt"),
  Options: ({ options: o, set }) => (
    <>
      <DirSwitch value={o.dir} onChange={(d) => set({ dir: d })} labels={["Escape", "Unescape"]} />
      {o.dir === "encode" && <Check label="Wrap in quotes" checked={o.quotes} onChange={(quotes) => set({ quotes })} />}
      {o.dir === "encode" && <Check label="Escape non-ASCII as \\uXXXX" checked={o.ascii} onChange={(ascii) => set({ ascii })} />}
    </>
  ),
  transform: (input, o) => guard(() => (o.dir === "encode" ? { output: E.jsonEscape(input, { quotes: o.quotes, asciiOnly: o.ascii }) } : { output: E.jsonUnescape(input) })),
});

// ── Base64 ───────────────────────────────────────────────────────────────

interface PickedFile {
  name: string;
  type: string;
  bytes: Uint8Array;
}

interface B64 {
  dir: Dir;
  urlSafe: boolean;
  wrap: boolean;
  dataUrl: boolean;
  file: PickedFile | null;
}

function FilePick({ file, onPick }: { file: PickedFile | null; onPick: (f: PickedFile | null) => void }) {
  return (
    <div className="self-end">
      {file ? (
        <span className="inline-flex h-10 items-center gap-2 rounded-lg bg-sunken px-3 text-[13px] text-fg ring-1 ring-line-strong">
          <span className="max-w-[200px] truncate">{file.name}</span>
          <span className="text-fg-subtle">{formatBytes(file.bytes.length)}</span>
          <button type="button" onClick={() => onPick(null)} aria-label="Stop encoding this file" className="text-fg-muted hover:text-fg">
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </span>
      ) : (
        <label className="btn btn-secondary btn-sm h-10 cursor-pointer">
          <FileUp className="h-3.5 w-3.5" aria-hidden="true" /> Encode a file (image, PDF…)
          <input
            type="file"
            className="sr-only"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) onPick({ name: f.name, type: f.type || "application/octet-stream", bytes: new Uint8Array(await f.arrayBuffer()) });
            }}
          />
        </label>
      )}
    </div>
  );
}

/** Decoded bytes that aren't text: what they are, a preview for images, and a download. */
function BinaryResult({ bytes, mime }: { bytes: Uint8Array; mime?: string }) {
  const kind = E.sniffType(bytes);
  const type = mime && mime !== "application/octet-stream" ? mime : kind.mime;
  const url = useMemo(() => (type.startsWith("image/") ? URL.createObjectURL(new Blob([bytes as BlobPart], { type })) : null), [bytes, type]);
  useEffect(() => () => void (url && URL.revokeObjectURL(url)), [url]);
  return (
    <div className="space-y-3">
      <p className="text-[14px] text-fg">
        This decodes to a <strong>{kind.ext.toUpperCase()}</strong> file ({formatBytes(bytes.length)}), not text.
      </p>
      {url && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt="Decoded image" className="max-h-64 max-w-full rounded-lg border border-line bg-[repeating-conic-gradient(#2a2f3a_0_25%,#1c2029_0_50%)] bg-[length:16px_16px]" />
      )}
      <DownloadButton data={bytes} filename={`decoded.${kind.ext}`} type={type} label={`Download .${kind.ext}`} />
    </div>
  );
}

const base64 = (dir: Dir): TextToolSpec<B64> => ({
  defaults: { dir, urlSafe: false, wrap: false, dataUrl: false, file: null },
  sample: dir === "encode" ? "Fusion Office – free tools that run in your browser. नमस्ते 👋" : "RnVzaW9uIE9mZmljZSDigJMgZnJlZSB0b29scyB0aGF0IHJ1biBpbiB5b3VyIGJyb3dzZXIuIOCkqOCkruCkuOCljeCkpOClhyDwn5GL",
  outputFilename: (o) => (o.dir === "encode" ? "base64.txt" : "decoded.txt"),
  placeholder: dir === "encode" ? "Type or paste text to encode, or encode a file with the button above." : "Paste Base64 or a data: URL.",
  Options: ({ options: o, set }) => (
    <>
      <DirSwitch value={o.dir} onChange={(d) => set({ dir: d, file: null })} labels={["Encode", "Decode"]} />
      {o.dir === "encode" && <Check label="URL-safe (- and _, no =)" checked={o.urlSafe} onChange={(urlSafe) => set({ urlSafe })} />}
      {o.dir === "encode" && <Check label="Break lines every 76 characters" checked={o.wrap} onChange={(wrap) => set({ wrap })} />}
      {o.dir === "encode" && <Check label="As a data: URL" checked={o.dataUrl} onChange={(dataUrl) => set({ dataUrl })} />}
      {o.dir === "encode" && <FilePick file={o.file} onPick={(file) => set({ file })} />}
    </>
  ),
  transform: (input, o) =>
    guard(() => {
      if (o.dir === "encode") {
        const bytes = o.file?.bytes ?? E.utf8(input);
        const b = E.base64Encode(bytes, { urlSafe: o.urlSafe && !o.dataUrl, wrap: o.wrap && !o.dataUrl ? 76 : 0 });
        const output = o.dataUrl ? `data:${o.file?.type ?? "text/plain;charset=utf-8"};base64,${b}` : b;
        return { output, stats: [`${formatBytes(bytes.length)} → ${formatBytes(output.length)}`, o.file ? `from ${o.file.name}` : ""].filter(Boolean) };
      }
      const { bytes, mime } = E.base64Decode(input);
      const text = E.utf8Text(bytes);
      if (text != null && !/[\x00-\x08\x0e-\x1f]/.test(text)) return { output: text, stats: [`${formatBytes(bytes.length)} of text`] };
      return { output: "", view: <BinaryResult bytes={bytes} mime={mime} />, stats: [formatBytes(bytes.length)] };
    }),
});

// The encode page can take a file even with an empty text box: give the shell something to run on.
const base64Encode: TextToolSpec<B64> = { ...base64("encode"), runEmpty: (o) => !!o.file };

// ── URL ──────────────────────────────────────────────────────────────────

const url = (dir: Dir): TextToolSpec<{ dir: Dir; mode: E.UrlMode; plus: boolean }> => ({
  defaults: { dir, mode: "component", plus: true },
  sample: dir === "encode" ? "https://example.com/search?q=chai & samosa&city=Navi Mumbai&note=50% off!" : "https://example.com/search?q=chai%20%26%20samosa&city=Navi+Mumbai&note=50%25%20off%21",
  outputFilename: () => (dir === "encode" ? "encoded-url.txt" : "decoded-url.txt"),
  Options: ({ options: o, set }) => (
    <>
      <DirSwitch value={o.dir} onChange={(d) => set({ dir: d })} labels={["Encode", "Decode"]} />
      {o.dir === "encode" ? (
        <Select<E.UrlMode>
          label="Encode"
          value={o.mode}
          onChange={(mode) => set({ mode })}
          options={[
            { value: "component", label: "A value (encodeURIComponent)" },
            { value: "uri", label: "A whole URL (keeps : / ? & =)" },
            { value: "form", label: "Form data (spaces as +)" },
          ]}
        />
      ) : (
        <Check label="Read + as a space" checked={o.plus} onChange={(plus) => set({ plus })} />
      )}
    </>
  ),
  transform: (input, o) =>
    guard(() => {
      if (o.dir === "encode") return { output: E.urlEncode(input, o.mode), stats: [bytesStat(input)] };
      const output = E.urlDecode(input, o.plus);
      const params = E.queryParams(output.includes("?") || output.includes("=") ? input : "");
      if (!params.length) return { output };
      return {
        output,
        stats: [plural(params.length, "query parameter")],
        view: (
          <div className="space-y-4">
            <p className="whitespace-pre-wrap break-all font-mono text-[13px] text-fg">{output}</p>
            <ItemTable rows={params.map(([k, v], i) => ({ key: `${i}`, cells: [k, v || "(empty)"] }))} empty="" />
          </div>
        ),
      };
    }),
});

// ── HTML entities ────────────────────────────────────────────────────────

const entityCache = new Map<string, string | undefined>();
/** Resolves any of the 2,231 named entities using the browser's own parser (a <textarea> never runs or loads anything). */
function domEntity(name: string): string | undefined {
  if (entityCache.has(name)) return entityCache.get(name);
  let v: string | undefined = E.NAMED_ENTITIES[name];
  if (v == null && typeof document !== "undefined") {
    const t = document.createElement("textarea");
    t.innerHTML = `&${name};`;
    v = t.value === `&${name};` ? undefined : t.value;
  }
  entityCache.set(name, v);
  return v;
}

const html = (dir: Dir): TextToolSpec<{ dir: Dir; nonAscii: boolean; quotes: boolean }> => ({
  defaults: { dir, nonAscii: false, quotes: true },
  sample: dir === "encode" ? `<p class="note">Tom & Jerry's "best" episode — ₹99 only</p>` : "&lt;p class=&quot;note&quot;&gt;Tom &amp; Jerry&#39;s &ldquo;best&rdquo; episode &mdash; &#8377;99 only&lt;/p&gt;",
  outputFilename: () => (dir === "encode" ? "escaped.html" : "decoded.txt"),
  Options: ({ options: o, set }) => (
    <>
      <DirSwitch value={o.dir} onChange={(d) => set({ dir: d })} labels={["Encode", "Decode"]} />
      {o.dir === "encode" && <Check label="Escape quotes" checked={o.quotes} onChange={(quotes) => set({ quotes })} />}
      {o.dir === "encode" && <Check label="Escape non-ASCII (é, ₹, emoji) as &#x…;" checked={o.nonAscii} onChange={(nonAscii) => set({ nonAscii })} />}
    </>
  ),
  transform: (input, o) => (o.dir === "encode" ? { output: E.htmlEncode(input, { nonAscii: o.nonAscii, quotes: o.quotes }) } : { output: E.htmlDecode(input, domEntity) }),
});

// ── Bytes as numbers ─────────────────────────────────────────────────────

interface NumOpts {
  dir: Dir;
  sep: "space" | "none" | "comma" | "newline";
  prefix: boolean;
  upper: boolean;
  unit: E.NumberUnit;
}
const SEP = { space: " ", none: "", comma: ", ", newline: "\n" } as const;
const PREFIX: Record<number, string> = { 16: "0x", 2: "0b", 8: "0o", 10: "" };
const NAME: Record<number, string> = { 16: "hex", 2: "binary", 8: "octal", 10: "decimal" };

const numbers = (base: 2 | 8 | 10 | 16, dir: Dir, unit: E.NumberUnit = "bytes"): TextToolSpec<NumOpts> => {
  const sample = "Hi! नमस्ते";
  return {
    defaults: { dir, sep: "space", prefix: false, upper: false, unit },
    sample: dir === "encode" ? sample : E.toNumbers(sample, { base, unit, separator: " ", pad: true, uppercase: false, prefix: "" }),
    outputFilename: (o) => (o.dir === "encode" ? `${NAME[base]}.txt` : "decoded.txt"),
    Options: ({ options: o, set }) => (
      <>
        <DirSwitch value={o.dir} onChange={(d) => set({ dir: d })} labels={[`Text → ${NAME[base]}`, `${NAME[base][0].toUpperCase()}${NAME[base].slice(1)} → text`]} />
        <Segmented<E.NumberUnit>
          label="Values for"
          value={o.unit}
          onChange={(u) => set({ unit: u })}
          options={[
            { value: "bytes", label: "UTF-8 bytes" },
            { value: "codepoints", label: "Characters" },
          ]}
        />
        {o.dir === "encode" && (
          <Select<NumOpts["sep"]>
            label="Separator"
            value={o.sep}
            onChange={(sep) => set({ sep })}
            options={[
              { value: "space", label: "Space" },
              { value: "none", label: "None" },
              { value: "comma", label: "Comma" },
              { value: "newline", label: "New line" },
            ]}
          />
        )}
        {o.dir === "encode" && PREFIX[base] && <Check label={`Prefix ${PREFIX[base]}`} checked={o.prefix} onChange={(prefix) => set({ prefix })} />}
        {o.dir === "encode" && base === 16 && <Check label="Upper case" checked={o.upper} onChange={(upper) => set({ upper })} />}
      </>
    ),
    transform: (input, o) =>
      guard(() => {
        if (o.dir === "decode") return { output: E.fromNumbers(input, base, o.unit) };
        const output = E.toNumbers(input, { base, unit: o.unit, separator: SEP[o.sep], pad: true, uppercase: o.upper, prefix: o.prefix ? PREFIX[base] : "" });
        return { output, stats: [o.unit === "bytes" ? bytesStat(input) : `${n([...input].length)} characters`] };
      }),
  };
};

// ── Unicode ──────────────────────────────────────────────────────────────

const unicodeEscape = (dir: Dir): TextToolSpec<{ dir: Dir; style: E.EscapeStyle; all: boolean }> => ({
  defaults: { dir, style: "js", all: false },
  sample: dir === "encode" ? "Café ₹ नमस्ते 👋" : "Caf\\u00E9 \\u20B9 \\u0928\\u092E\\u0938\\u094D\\u0924\\u0947 \\uD83D\\uDC4B",
  outputFilename: () => "unicode.txt",
  Options: ({ options: o, set }) => (
    <>
      <DirSwitch value={o.dir} onChange={(d) => set({ dir: d })} labels={["Text → escapes", "Escapes → text"]} />
      {o.dir === "encode" && (
        <Select<E.EscapeStyle>
          label="Style"
          value={o.style}
          onChange={(style) => set({ style })}
          options={[
            { value: "js", label: "JavaScript / JSON \\uXXXX" },
            { value: "es6", label: "Modern JavaScript \\u{X}" },
            { value: "python", label: "Python \\uXXXX / \\UXXXXXXXX" },
            { value: "css", label: "CSS \\XXXX" },
            { value: "html", label: "HTML &#xXXXX;" },
          ]}
        />
      )}
      {o.dir === "encode" && <Check label="Escape plain ASCII too" checked={o.all} onChange={(all) => set({ all })} />}
    </>
  ),
  transform: (input, o) => ({ output: o.dir === "encode" ? E.unicodeEscape(input, o.style, !o.all) : E.unicodeUnescape(input) }),
});

const codePoints = (dir: Dir): TextToolSpec<{ dir: Dir; style: E.CodePointStyle }> => ({
  defaults: { dir, style: "U+" },
  sample: dir === "encode" ? "A₹é👋" : "U+0041 U+20B9 U+00E9 U+1F44B",
  outputFilename: () => "code-points.txt",
  Options: ({ options: o, set }) => (
    <>
      <DirSwitch value={o.dir} onChange={(d) => set({ dir: d })} labels={["Text → code points", "Code points → text"]} />
      {o.dir === "encode" && (
        <Segmented<E.CodePointStyle>
          label="Notation"
          value={o.style}
          onChange={(style) => set({ style })}
          options={[
            { value: "U+", label: "U+0041" },
            { value: "0x", label: "0x0041" },
            { value: "decimal", label: "65" },
          ]}
        />
      )}
    </>
  ),
  transform: (input, o) => guard(() => ({ output: o.dir === "encode" ? E.toCodePoints(input, o.style) : E.fromCodePoints(input) })),
});

const inspector: TextToolSpec<object> = {
  defaults: {},
  sample: "Hello\u00a0world\u200b — café 👍🏽 नमस्ते",
  report: true,
  outputLabel: "Characters",
  outputFilename: () => "characters.tsv",
  placeholder: "Paste text to see every character, including invisible ones.",
  transform: (input) => {
    const all = E.inspectChars(input);
    const chars = all.slice(0, 2000);
    const hidden = all.filter((c) => c.hidden).length;
    return {
      output: ["Character\tCode points\tType\tScript\tUTF-8\tName", ...all.map((c) => [c.char, c.codePoints, c.category, c.script, c.utf8, c.name ?? ""].join("\t"))].join("\n"),
      stats: [plural(all.length, "character"), hidden ? `${plural(hidden, "hidden character")} found` : "no hidden characters", all.length > 2000 ? "showing the first 2,000" : ""].filter(Boolean),
      view: (
        <table className="w-full text-left text-[12.5px]">
          <thead className="text-fg-subtle">
            <tr>
              <th className="pb-2 pr-3 font-medium">Char</th>
              <th className="pb-2 pr-3 font-medium">Code point</th>
              <th className="pb-2 pr-3 font-medium">Type</th>
              <th className="pb-2 font-medium">UTF-8</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {chars.map((c, i) => (
              <tr key={i} className={c.hidden ? "bg-amber-500/[0.07]" : undefined}>
                <td className="py-1.5 pr-3 text-[16px] text-fg">{c.hidden || /\s/.test(c.char) ? <span className="text-[11px] text-amber-300">{c.name}</span> : c.char}</td>
                <td className="py-1.5 pr-3 font-mono text-fg-muted">{c.codePoints}</td>
                <td className="py-1.5 pr-3 text-fg-muted">
                  {c.category}
                  <span className="text-fg-subtle"> · {c.script}</span>
                </td>
                <td className="py-1.5 font-mono text-fg-muted">{c.utf8}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ),
    };
  },
};

// ── Base32, ciphers, Morse, regex ────────────────────────────────────────

const base32: TextToolSpec<{ dir: Dir; padding: boolean }> = {
  defaults: { dir: "encode", padding: true },
  sample: "Hello, Base32!",
  outputFilename: () => "base32.txt",
  Options: ({ options: o, set }) => (
    <>
      <DirSwitch value={o.dir} onChange={(d) => set({ dir: d })} labels={["Encode", "Decode"]} />
      {o.dir === "encode" && <Check label="Pad with =" checked={o.padding} onChange={(padding) => set({ padding })} />}
    </>
  ),
  transform: (input, o) =>
    guard(() => {
      if (o.dir === "encode") return { output: E.base32Encode(E.utf8(input), o.padding), stats: [bytesStat(input)] };
      const bytes = E.base32Decode(input);
      const text = E.utf8Text(bytes);
      if (text == null) return { output: [...bytes].map((b) => b.toString(16).padStart(2, "0")).join(" "), stats: ["Not text: shown as hex bytes"] };
      return { output: text };
    }),
};

const rot: TextToolSpec<{ kind: "rot13" | "rot47" | "caesar"; shift: number }> = {
  defaults: { kind: "rot13", shift: 3 },
  sample: "Why did the chicken cross the road? Gb trg gb gur bgure fvqr!",
  outputFilename: () => "rotated.txt",
  Options: ({ options: o, set }) => (
    <>
      <Segmented<"rot13" | "rot47" | "caesar">
        label="Cipher"
        value={o.kind}
        onChange={(kind) => set({ kind })}
        options={[
          { value: "rot13", label: "ROT13" },
          { value: "rot47", label: "ROT47" },
          { value: "caesar", label: "Caesar shift" },
        ]}
      />
      {o.kind === "caesar" && <NumberField label="Shift by" value={o.shift} min={-25} max={25} onChange={(v) => set({ shift: Math.round(v) || 0 })} />}
    </>
  ),
  transform: (input, o) => ({ output: o.kind === "rot47" ? E.rot47(input) : E.rotate(input, o.kind === "caesar" ? o.shift : 13) }),
};

const morse: TextToolSpec<{ dir: Dir | "auto" }> = {
  defaults: { dir: "auto" },
  sample: "SOS - send help at 10:30",
  outputFilename: () => "morse.txt",
  Options: ({ options: o, set }) => (
    <Segmented<Dir | "auto">
      label="Direction"
      value={o.dir}
      onChange={(dir) => set({ dir })}
      options={[
        { value: "auto", label: "Detect" },
        { value: "encode", label: "Text → Morse" },
        { value: "decode", label: "Morse → text" },
      ]}
    />
  ),
  transform: (input, o) => {
    const decode = o.dir === "decode" || (o.dir === "auto" && /^[\s.\-·•−–—_/|]+$/.test(input));
    if (decode) {
      const r = E.fromMorse(input);
      return { output: r.output, stats: ["Morse → text", r.unknown.length ? `unknown codes: ${r.unknown.join(" ")}` : ""].filter(Boolean) };
    }
    const r = E.toMorse(input);
    return { output: r.output, stats: ["Text → Morse", "/ separates words", r.skipped.length ? `skipped: ${r.skipped.join(" ")}` : ""].filter(Boolean) };
  },
};

const regexEscape: TextToolSpec<{ alternation: boolean }> = {
  defaults: { alternation: false },
  sample: "price: $5.00 (approx.)\nC++ [beta]\nfile*.txt",
  outputFilename: () => "escaped-regex.txt",
  Options: ({ options: o, set }) => <Check label="Combine lines into one pattern: (?:a|b|c)" checked={o.alternation} onChange={(alternation) => set({ alternation })} />,
  transform: (input, o) => ({ output: o.alternation ? E.regexAlternation(input) : E.regexEscape(input) }),
};

// ── Number bases ─────────────────────────────────────────────────────────

interface BaseOpts {
  from: "auto" | "2" | "8" | "10" | "16" | "36";
  to: number;
  group: boolean;
}

const numberBase: TextToolSpec<BaseOpts> = {
  defaults: { from: "auto", to: 2, group: true },
  sample: "255\n0xFF\n0b1010\n123456789012345678901234567890",
  report: true,
  outputLabel: "Converted",
  placeholder: "One number per line. 0x, 0b and 0o prefixes are read automatically.",
  outputFilename: () => "converted-numbers.txt",
  Options: ({ options: o, set }) => (
    <>
      <Select<BaseOpts["from"]>
        label="Numbers are in"
        value={o.from}
        onChange={(from) => set({ from })}
        options={[
          { value: "auto", label: "Detect (decimal, 0x, 0b, 0o)" },
          { value: "2", label: "Binary (base 2)" },
          { value: "8", label: "Octal (base 8)" },
          { value: "10", label: "Decimal (base 10)" },
          { value: "16", label: "Hex (base 16)" },
          { value: "36", label: "Base 36" },
        ]}
      />
      <NumberField label="Also convert to base" value={o.to} min={2} max={36} onChange={(v) => set({ to: Math.max(2, Math.min(36, Math.round(v) || 2)) })} />
      <Check label="Group digits" checked={o.group} onChange={(group) => set({ group })} />
    </>
  ),
  transform: (input, o) => {
    const rows = input
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean)
      .slice(0, 500)
      .map((line) => {
        try {
          const v = E.parseBigInt(line, o.from === "auto" ? "auto" : Number(o.from));
          const g = (base: number, size: number) => E.formatBigInt(v, base, o.group ? size : 0);
          return { line, cells: [g(2, 4), g(8, 3), g(10, 3), g(16, 4).toUpperCase(), g(o.to, 4)] as string[], error: null };
        } catch (e) {
          return { line, cells: [] as string[], error: e instanceof Error ? e.message : "Not a number" };
        }
      });
    const heads = ["Binary", "Octal", "Decimal", "Hex", `Base ${o.to}`];
    const view: ReactNode = (
      <div className="space-y-3">
        {rows.map((r, i) => (
          <div key={i} className="rounded-xl border border-line bg-surface px-3.5 py-2.5">
            <p className="font-mono text-[13px] font-semibold text-fg">{r.line}</p>
            {r.error ? (
              <p className="mt-1 text-[13px] text-rose-300">{r.error}</p>
            ) : (
              <dl className="mt-1.5 grid gap-x-4 gap-y-1 text-[12.5px] sm:grid-cols-[80px_1fr]">
                {heads.map((h, j) => (
                  <div key={h} className="contents">
                    <dt className="text-fg-subtle">{h}</dt>
                    <dd className="break-all font-mono text-fg">{r.cells[j]}</dd>
                  </div>
                ))}
              </dl>
            )}
          </div>
        ))}
      </div>
    );
    return { output: rows.map((r) => (r.error ? `${r.line}: ${r.error}` : `${r.line} → ${r.cells[4]} (base ${o.to})`)).join("\n"), view, stats: [plural(rows.length, "number")] };
  },
};

export default textWidget({
  "json-escape": preset(jsonString("encode")),
  "json-unescape": preset(jsonString("decode")),
  base64: preset(base64Encode),
  "base64-decode": preset(base64("decode")),
  "url-encoder": preset(url("encode")),
  "url-decoder": preset(url("decode")),
  "html-entities": preset(html("encode")),
  "html-decode": preset(html("decode")),
  "hex-encoder": preset(numbers(16, "encode")),
  "hex-decoder": preset(numbers(16, "decode")),
  "binary-converter": preset(numbers(2, "encode")),
  "ascii-converter": preset(numbers(10, "encode", "codepoints")),
  "octal-converter": preset(numbers(8, "encode")),
  "unicode-converter": preset(unicodeEscape("encode")),
  "code-point-converter": preset(codePoints("encode")),
  "unicode-inspector": preset(inspector),
  "base32-encoder": preset(base32),
  rot13: preset(rot),
  "morse-code": preset(morse),
  "regex-escape": preset(regexEscape),
  "number-base-converter": preset(numberBase),
});
