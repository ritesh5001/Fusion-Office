"use client";

/** JSON tools: one engine (lib/tools/engines/json.ts), one preset per tool page. */
import { processJson, type Indent, type JsonMode, type JsonOptions } from "@/lib/tools/engines/json";
import { flattenJson, unflattenJson, type FlattenOptions } from "@/lib/tools/engines/textMisc";
import { Segmented, TextInput } from "../controls";
import type { TextOutput, TextToolSpec } from "../shells/TextShell";
import { Check, n, plural, preset, StatGrid, textWidget } from "./kit";

type Json = Parameters<typeof flattenJson>[0];

const SAMPLE = `{"order":{"id":"FO-1042","placed":"2026-12-09T10:24:00+05:30","customer":{"name":"Asha Verma","city":"Pune"},"items":[{"sku":"PEN-BLU","qty":3,"price":20},{"sku":"NB-A5","qty":1,"price":145.5}],"paid":true,"coupon":null}}`;

const bytes = (s: string) => new Blob([s]).size;

const IndentPick = ({ value, onChange }: { value: Indent; onChange: (i: Indent) => void }) => (
  <Segmented<Indent>
    label="Indent"
    value={value}
    onChange={onChange}
    options={[
      { value: "2", label: "2 spaces" },
      { value: "4", label: "4 spaces" },
      { value: "tab", label: "Tab" },
    ]}
  />
);

const base = {
  sample: SAMPLE,
  accept: ".json,.geojson,.txt,application/json",
  outputType: "application/json",
  inputLabel: "JSON",
  placeholder: "Paste JSON here, or drop a .json file.",
};

/** Parses JSON, or returns the shell's error (with line, column and where to jump). */
function parse(input: string): { value: Json } | { fail: TextOutput } {
  const r = processJson(input, { mode: "minify", indent: "2", sortKeys: false });
  if (r.error) return { fail: { output: "", error: r.error } };
  return { value: JSON.parse(input.replace(/^﻿/, "")) as Json };
}

const space = (i: Indent) => (i === "tab" ? "\t" : Number(i));

const json = (defaults: JsonOptions, filename?: string): TextToolSpec<JsonOptions> => ({
  ...base,
  defaults,
  outputFilename: (o) => filename ?? (o.mode === "minify" ? "minified.json" : "formatted.json"),
  Options: ({ options: o, set }) => (
    <>
      <Segmented<JsonMode>
        label="Output"
        value={o.mode}
        onChange={(mode) => set({ mode })}
        options={[
          { value: "format", label: "Formatted" },
          { value: "minify", label: "Minified" },
        ]}
      />
      {o.mode === "format" && <IndentPick value={o.indent} onChange={(indent) => set({ indent })} />}
      <Check label="Sort keys A → Z" checked={o.sortKeys} onChange={(sortKeys) => set({ sortKeys })} />
    </>
  ),
  transform: (input, o) => {
    const r = processJson(input, o);
    if (r.error || !r.stats) return { output: r.output, error: r.error };
    const before = bytes(input);
    const after = bytes(r.output);
    return {
      output: r.output,
      stats: [
        "Valid JSON",
        plural(r.stats.keys, "key"),
        plural(r.stats.values, "value"),
        `depth ${r.stats.depth}`,
        `${n(before)} → ${n(after)} bytes${after < before ? ` (${Math.round((1 - after / before) * 100)}% smaller)` : ""}`,
      ],
    };
  },
});

const validator: TextToolSpec<object> = {
  ...base,
  defaults: {},
  sample: `{\n  "name": "Fusion Office",\n  "tools": ["pdf", "image", "text",],\n  "free": true\n}`,
  report: true,
  outputLabel: "Result",
  outputFilename: () => "json-check.txt",
  transform: (input) => {
    const r = processJson(input, { mode: "minify", indent: "2", sortKeys: false });
    if (r.error || !r.stats) return { output: r.output, error: r.error };
    const value = JSON.parse(input.replace(/^﻿/, "")) as unknown;
    const top = Array.isArray(value)
      ? `an array of ${plural(value.length, "item")}`
      : value && typeof value === "object"
        ? `an object with ${plural(Object.keys(value).length, "key")}`
        : `a single ${value === null ? "null" : typeof value} value`;
    return {
      output: `Valid JSON: ${top}, ${plural(r.stats.keys, "key")} in all, nested ${r.stats.depth} deep.`,
      stats: ["Valid JSON"],
      view: (
        <div className="space-y-4">
          <p className="text-[15px] font-semibold text-emerald-300">Valid JSON</p>
          <p className="text-[14px] text-fg-muted">The top level is {top}.</p>
          <StatGrid
            items={[
              { label: "Keys", value: n(r.stats.keys) },
              { label: "Values", value: n(r.stats.values) },
              { label: "Depth", value: n(r.stats.depth) },
              { label: "Size", value: `${n(bytes(input))} B`, hint: `${n(bytes(r.output))} B minified` },
            ]}
          />
        </div>
      ),
    };
  },
};

type FlatOpts = FlattenOptions & { indent: Indent };

const FlatOptions = ({ options: o, set }: { options: FlatOpts; set: (p: Partial<FlatOpts>) => void }) => (
  <>
    <TextInput label="Separator" value={o.separator} onChange={(separator) => set({ separator: separator || "." })} />
    <Segmented<FlattenOptions["arrays"]>
      label="Array items"
      value={o.arrays}
      onChange={(arrays) => set({ arrays })}
      options={[
        { value: "dot", label: "items.0.name" },
        { value: "brackets", label: "items[0].name" },
      ]}
    />
    <IndentPick value={o.indent} onChange={(indent) => set({ indent })} />
  </>
);

const flatten: TextToolSpec<FlatOpts> = {
  ...base,
  defaults: { separator: ".", arrays: "dot", indent: "2" },
  outputFilename: () => "flattened.json",
  Options: FlatOptions,
  transform: (input, o) => {
    const p = parse(input);
    if ("fail" in p) return p.fail;
    const flat = flattenJson(p.value, o);
    return { output: JSON.stringify(flat, null, space(o.indent)), stats: [plural(Object.keys(flat).length, "path")] };
  },
};

const unflatten: TextToolSpec<FlatOpts> = {
  ...base,
  defaults: { separator: ".", arrays: "dot", indent: "2" },
  sample: `{\n  "order.id": "FO-1042",\n  "order.customer.name": "Asha Verma",\n  "order.customer.city": "Pune",\n  "order.items.0.sku": "PEN-BLU",\n  "order.items.0.qty": 3,\n  "order.items.1.sku": "NB-A5",\n  "order.items.1.qty": 1,\n  "order.paid": true\n}`,
  placeholder: 'Paste a flat JSON object, like {"user.name": "Asha"}.',
  outputFilename: () => "nested.json",
  Options: FlatOptions,
  transform: (input, o) => {
    const p = parse(input);
    if ("fail" in p) return p.fail;
    const out = unflattenJson(p.value as Record<string, Json>, o);
    return { output: JSON.stringify(out, null, space(o.indent)), stats: ["Nested JSON"] };
  },
};

export default textWidget({
  "json-formatter": preset(json({ mode: "format", indent: "2", sortKeys: false })),
  "json-minifier": preset(json({ mode: "minify", indent: "2", sortKeys: false }, "minified.json")),
  "json-sort-keys": preset(json({ mode: "format", indent: "2", sortKeys: true }, "sorted.json")),
  "json-validator": preset(validator),
  "json-flatten": preset(flatten),
  "json-unflatten": preset(unflatten),
});
