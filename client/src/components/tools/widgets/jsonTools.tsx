"use client";

/** JSON tools: one engine (lib/tools/engines/json.ts), one preset per tool page. */
import { processJson, type Indent, type JsonMode, type JsonOptions } from "@/lib/tools/engines/json";
import type { ToolDef } from "@/lib/tools/registry";
import { Segmented, Toggle } from "../controls";
import { TextShell, type TextToolSpec } from "../shells/TextShell";

const SAMPLE = `{"order":{"id":"FO-1042","placed":"2026-12-09T10:24:00+05:30","customer":{"name":"Asha Verma","city":"Pune"},"items":[{"sku":"PEN-BLU","qty":3,"price":20},{"sku":"NB-A5","qty":1,"price":145.5}],"paid":true,"coupon":null}}`;

const plural = (n: number, w: string) => `${n.toLocaleString("en-IN")} ${w}${n === 1 ? "" : "s"}`;

const json = (defaults: JsonOptions): TextToolSpec<JsonOptions> => ({
  defaults,
  sample: SAMPLE,
  accept: ".json,.geojson,.txt,application/json",
  outputType: "application/json",
  outputFilename: (o) => (o.mode === "minify" ? "minified.json" : "formatted.json"),
  inputLabel: "JSON",
  placeholder: "Paste JSON here, or drop a .json file.",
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
      {o.mode === "format" && (
        <Segmented<Indent>
          label="Indent"
          value={o.indent}
          onChange={(indent) => set({ indent })}
          options={[
            { value: "2", label: "2 spaces" },
            { value: "4", label: "4 spaces" },
            { value: "tab", label: "Tab" },
          ]}
        />
      )}
      <div className="self-center pt-5">
        <Toggle label="Sort keys A → Z" checked={o.sortKeys} onChange={(sortKeys) => set({ sortKeys })} />
      </div>
    </>
  ),
  transform: (input, o) => {
    const r = processJson(input, o);
    if (r.error || !r.stats) return { output: r.output, error: r.error };
    const before = new Blob([input]).size;
    const after = new Blob([r.output]).size;
    return {
      output: r.output,
      stats: ["Valid JSON", plural(r.stats.keys, "key"), plural(r.stats.values, "value"), `depth ${r.stats.depth}`, `${before.toLocaleString("en-IN")} → ${after.toLocaleString("en-IN")} bytes`],
    };
  },
});

const PRESETS: Record<string, TextToolSpec<JsonOptions>> = {
  "json-formatter": json({ mode: "format", indent: "2", sortKeys: false }),
};

export default function JsonTools({ tool }: { tool: ToolDef }) {
  const spec = PRESETS[tool.slug];
  return spec ? <TextShell spec={spec} /> : null;
}
