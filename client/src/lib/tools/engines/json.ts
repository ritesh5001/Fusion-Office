/**
 * JSON formatting, minifying and validation. Pure functions (tested in
 * tests/engines.test.mts); the JSON formatter page and later JSON tools
 * (sort keys, minify, validator) are presets of these.
 */
import { jsonErrorAt } from "../../viewer/text";

export type Indent = "2" | "4" | "tab";
export type JsonMode = "format" | "minify";

export interface JsonOptions {
  mode: JsonMode;
  indent: Indent;
  sortKeys: boolean;
}

export interface TextError {
  message: string;
  /** 1-based. */
  line: number;
  /** 1-based. */
  column: number;
  /** 0-based character offset. */
  offset: number;
}

export interface JsonResult {
  output: string;
  error?: TextError;
  stats?: { keys: number; depth: number; values: number };
}

/** Line and column (both 1-based) of a character offset. */
export function lineColumn(text: string, offset: number): { line: number; column: number } {
  const before = text.slice(0, offset);
  const line = before.split("\n").length;
  return { line, column: offset - before.lastIndexOf("\n") };
}

/** A short, plain description of what is wrong at `offset`. */
function describe(text: string, offset: number): string {
  if (offset >= text.trimEnd().length) return "The JSON ends too early. Check for a missing closing bracket, brace or quote.";
  const c = text[offset];
  if (c === "'") return "JSON strings need double quotes (\"), not single quotes.";
  if (c === "," || c === "}" || c === "]") {
    const prev = text.slice(0, offset).trimEnd().slice(-1);
    if (prev === ",") return "There's a trailing comma before this. JSON doesn't allow a comma after the last item.";
  }
  if (/[A-Za-z_$]/.test(c)) {
    const word = /^[A-Za-z_$][\w$]*/.exec(text.slice(offset))?.[0] ?? c;
    if (["true", "false", "null"].includes(word)) return `Unexpected “${word}” here. Is a comma or colon missing before it?`;
    return `Unexpected “${word}”. Keys and text values must be in double quotes.`;
  }
  if (c === "/") return "JSON doesn't allow comments.";
  return `Unexpected “${c}” here.`;
}

function sortDeep(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(sortDeep);
  if (v && typeof v === "object") {
    return Object.fromEntries(
      Object.keys(v as Record<string, unknown>)
        .sort((a, b) => a.localeCompare(b))
        .map((k) => [k, sortDeep((v as Record<string, unknown>)[k])]),
    );
  }
  return v;
}

function measure(v: unknown, depth = 0, acc = { keys: 0, depth: 0, values: 0 }) {
  acc.depth = Math.max(acc.depth, depth);
  if (Array.isArray(v)) v.forEach((x) => measure(x, depth + 1, acc));
  else if (v && typeof v === "object") {
    for (const x of Object.values(v as Record<string, unknown>)) {
      acc.keys++;
      measure(x, depth + 1, acc);
    }
  } else acc.values++;
  return acc;
}

/** Parse, then format or minify. Errors carry the line and column of the first problem. */
export function processJson(text: string, o: JsonOptions): JsonResult {
  // A byte-order mark (from some Windows editors) isn't part of the JSON.
  const src = text.replace(/^﻿/, "");
  if (!src.trim()) return { output: "" };
  let value: unknown;
  try {
    value = JSON.parse(src);
  } catch {
    const offset = Math.min(jsonErrorAt(src), src.length);
    return { output: "", error: { message: describe(src, offset), offset, ...lineColumn(src, offset) } };
  }
  const v = o.sortKeys ? sortDeep(value) : value;
  const space = o.mode === "minify" ? undefined : o.indent === "tab" ? "\t" : Number(o.indent);
  return { output: JSON.stringify(v, null, space), stats: measure(value) };
}
