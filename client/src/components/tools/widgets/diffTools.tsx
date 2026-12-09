"use client";

/**
 * Compare two texts (lib/tools/engines/diff.ts): two inputs side by side, then
 * a line diff with word-level highlights, or a list of JSON changes by path.
 */
import { useDeferredValue, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { ArrowLeftRight, CircleAlert, FileUp, Sparkles, X } from "lucide-react";
import type { ToolDef } from "@/lib/tools/registry";
import { diffJson, diffText, sortKeys, unifiedDiff, type DiffOptions, type DiffResult, type JsonChange, type Part, type Row } from "@/lib/tools/engines/diff";
import { processJson } from "@/lib/tools/engines/json";
import { Segmented } from "../controls";
import { CopyButton, DownloadButton, Panel } from "../shells/parts";
import { Check, n, plural } from "./kit";
import { cn } from "@/lib/cn";

type Json = Parameters<typeof sortKeys>[0];

interface Opts extends DiffOptions {
  view: "split" | "inline";
  /** Markdown: compare the words, not the # * _ [ ] marks. */
  plain: boolean;
  /** JSON: arrays as sets. */
  ignoreArrayOrder: boolean;
}

interface Preset {
  kind: "text" | "json";
  defaults: Opts;
  sample: [string, string];
  mono: boolean;
  accept: string;
  markdown?: boolean;
}

const OPTS: Opts = { ignoreCase: false, ignoreWhitespace: false, ignoreBlankLines: false, view: "split", plain: false, ignoreArrayOrder: false };

/** One Markdown line as plain words: heading, quote and list marks and inline formatting removed. */
const plainLine = (l: string) =>
  l
    .replace(/^\s{0,3}(#{1,6}\s+|>\s?|[-*+]\s+(\[[ xX]\]\s+)?|\d+[.)]\s+)/, "")
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/`([^`]*)`/g, "$1")
    .replace(/(\*\*|__)(.+?)\1/g, "$2")
    .replace(/(\*|_)(.+?)\1/g, "$2")
    .replace(/~~(.+?)~~/g, "$1");

const CODE_A = `function total(items) {
  let sum = 0;
  for (const item of items) {
    sum += item.price * item.qty;
  }
  return sum;
}

export default total;`;
const CODE_B = `function total(items, taxRate = 0) {
  let sum = 0;
  for (const item of items) {
    sum += item.price * item.qty;
  }
  return Math.round(sum * (1 + taxRate) * 100) / 100;
}

export default total;`;

const PRESETS: Record<string, Preset> = {
  "diff-checker": { kind: "text", defaults: OPTS, sample: [CODE_A, CODE_B], mono: true, accept: ".txt,.md,.json,.js,.ts,.tsx,.jsx,.py,.java,.c,.cpp,.cs,.go,.rs,.rb,.php,.html,.css,.xml,.yaml,.yml,.sql,.csv,.log,.ini,.env" },
  "text-diff": {
    kind: "text",
    defaults: { ...OPTS, ignoreWhitespace: true },
    sample: [
      "Dear Asha,\nThank you for your order of 3 pens and 1 notebook.\nIt will be shipped within 5 working days.\n\nRegards,\nFusion Traders",
      "Dear Asha,\nThank you for your order of 3 pens and 2 notebooks.\nIt will be shipped within 2 working days by courier.\n\nWarm regards,\nFusion Traders",
    ],
    mono: false,
    accept: ".txt,.md,.csv,.log",
  },
  "markdown-diff": {
    kind: "text",
    markdown: true,
    defaults: OPTS,
    sample: [
      "# Release notes\n\n## Version 2.3\n\n- Faster *PDF merge*\n- New [image tools](/image-tools)\n\nSee the **FAQ** for help.",
      "# Release notes\n\n## Version 2.4\n\n- Faster **PDF merge**\n- New [image tools](/image-tools)\n- 100+ text tools\n\nSee the **FAQ** for help.",
    ],
    mono: true,
    accept: ".md,.markdown,.txt",
  },
  "json-diff": {
    kind: "json",
    defaults: OPTS,
    sample: [
      `{"id":"FO-1042","status":"paid","customer":{"name":"Asha Verma","city":"Pune"},"items":[{"sku":"PEN-BLU","qty":3},{"sku":"NB-A5","qty":1}],"tags":["new"]}`,
      `{"status":"shipped","id":"FO-1042","customer":{"name":"Asha Verma","city":"Mumbai","phone":"+91 98765 43210"},"items":[{"sku":"PEN-BLU","qty":3},{"sku":"NB-A5","qty":2}],"tags":["new","priority"],"courier":null}`,
    ],
    mono: true,
    accept: ".json,.geojson,.txt,application/json",
  },
};

const MAX_FILE = 8 * 1024 * 1024;

/** Phones are too narrow for two columns of code: they always get the inline view. */
const NARROW = "(max-width: 639px)";
const useNarrow = () =>
  useSyncExternalStore(
    (cb) => {
      const m = window.matchMedia(NARROW);
      m.addEventListener("change", cb);
      return () => m.removeEventListener("change", cb);
    },
    () => window.matchMedia(NARROW).matches,
    () => false,
  );

/** One of the two input boxes. */
function Side({ label, value, onChange, accept, mono, error }: { label: string; value: string; onChange: (v: string) => void; accept: string; mono: boolean; error?: string }) {
  const picker = useRef<HTMLInputElement>(null);
  const [note, setNote] = useState<string | null>(null);
  const load = async (f: File | undefined) => {
    if (!f) return;
    if (f.size > MAX_FILE) return setNote(`${f.name} is larger than 8 MB.`);
    onChange(await f.text());
    setNote(`Opened ${f.name}`);
  };
  return (
    <Panel
      title={label}
      bodyClassName="p-0"
      actions={
        <>
          <button type="button" onClick={() => picker.current?.click()} className="btn btn-ghost btn-sm">
            <FileUp className="h-3.5 w-3.5" aria-hidden="true" /> Open file
          </button>
          {value && (
            <button type="button" onClick={() => (onChange(""), setNote(null))} className="btn btn-ghost btn-sm" aria-label={`Clear ${label.toLowerCase()}`}>
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
          <input ref={picker} type="file" accept={accept} className="hidden" onChange={(e) => (load(e.target.files?.[0]), (e.target.value = ""))} />
        </>
      }
    >
      <textarea
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          const f = e.dataTransfer.files?.[0];
          if (f) {
            e.preventDefault();
            load(f);
          }
        }}
        spellCheck={false}
        autoCapitalize="off"
        autoCorrect="off"
        aria-label={label}
        aria-invalid={error ? true : undefined}
        placeholder="Paste or type here, or drop a file."
        className={cn("block h-[clamp(200px,34vh,380px)] w-full resize-y bg-transparent px-4 py-3 text-[13.5px] leading-[1.6] text-fg outline-none placeholder:text-fg-subtle", mono && "font-mono text-[13px]")}
      />
      <p className={cn("border-t border-line px-4 py-2 text-[12px] tabular-nums", error ? "text-rose-300" : "text-fg-subtle")}>{error ?? note ?? `${n(value ? value.split("\n").length : 0)} lines`}</p>
    </Panel>
  );
}

const TONE = {
  del: "bg-rose-500/[0.09]",
  add: "bg-emerald-500/[0.09]",
  partDel: "rounded-[2px] bg-rose-500/30 text-fg",
  partAdd: "rounded-[2px] bg-emerald-500/30 text-fg",
};

const Parts = ({ parts, text, side }: { parts?: Part[]; text: string; side: "del" | "add" }) =>
  parts ? (
    <>
      {parts.map((p, i) => (p.kind === "same" ? <span key={i}>{p.text}</span> : <span key={i} className={side === "del" ? TONE.partDel : TONE.partAdd}>{p.text}</span>))}
    </>
  ) : (
    <>{text || " "}</>
  );

const Num = ({ v }: { v?: number }) => <td className="w-0 select-none whitespace-nowrap border-r border-line px-2 text-right align-top text-[11.5px] tabular-nums text-fg-subtle">{v ?? ""}</td>;
const Sign = ({ c }: { c: string }) => <td className="w-0 select-none px-1 align-top text-fg-subtle">{c}</td>;
const Cell = ({ children, className }: { children: ReactNode; className?: string }) => <td className={cn("whitespace-pre-wrap break-all px-2 align-top", className)}>{children}</td>;

/** Long stretches of unchanged lines fold away, keeping a few lines of context around each change. */
function fold(rows: Row[], context = 3): (Row | { skip: number; from: number })[] {
  const out: (Row | { skip: number; from: number })[] = [];
  let i = 0;
  while (i < rows.length) {
    if (rows[i].kind !== "same") {
      out.push(rows[i++]);
      continue;
    }
    let j = i;
    while (j < rows.length && rows[j].kind === "same") j++;
    const head = i === 0 ? 0 : context;
    const tail = j === rows.length ? 0 : context;
    if (j - i > head + tail + 2) {
      out.push(...rows.slice(i, i + head), { skip: j - i - head - tail, from: i + head }, ...rows.slice(j - tail, j));
    } else out.push(...rows.slice(i, j));
    i = j;
  }
  return out;
}

const NONE = new Set<number>();

function DiffView({ r, view, mono }: { r: DiffResult; view: Opts["view"]; mono: boolean }) {
  // Unfolded stretches belong to one result: a new diff starts folded again.
  const [unfolded, setUnfolded] = useState<{ r: DiffResult; s: Set<number> }>({ r, s: new Set() });
  const open = unfolded.r === r ? unfolded.s : NONE;
  const items = useMemo(() => fold(r.rows), [r]);
  const body: ReactNode[] = [];
  items.forEach((it, k) => {
    if ("skip" in it) {
      if (open.has(it.from)) {
        r.rows.slice(it.from, it.from + it.skip).forEach((row, i) => body.push(rowFor(row, `${k}-${i}`)));
      } else {
        body.push(
          <tr key={k}>
            <td colSpan={view === "split" ? 6 : 4} className="border-y border-line bg-sunken/60 px-2 py-1 text-center">
              <button type="button" className="text-[12px] text-fg-muted hover:text-fg hover:underline" onClick={() => setUnfolded((u) => ({ r, s: new Set(u.r === r ? u.s : []).add(it.from) }))}>
                Show {plural(it.skip, "unchanged line")}
              </button>
            </td>
          </tr>,
        );
      }
    } else body.push(rowFor(it, String(k)));
  });

  function rowFor(row: Row, key: string) {
    const L = row.left;
    const R = row.right;
    if (view === "split") {
      const lt = row.kind === "del" || row.kind === "change";
      const rt = row.kind === "add" || row.kind === "change";
      return (
        <tr key={key}>
          <Num v={L?.n} />
          <Sign c={lt ? "−" : ""} />
          <Cell className={cn("w-1/2 border-r border-line", lt && TONE.del, !L && "bg-sunken/50")}>{L && <Parts parts={L.parts} text={L.text} side="del" />}</Cell>
          <Num v={R?.n} />
          <Sign c={rt ? "+" : ""} />
          <Cell className={cn("w-1/2", rt && TONE.add, !R && "bg-sunken/50")}>{R && <Parts parts={R.parts} text={R.text} side="add" />}</Cell>
        </tr>
      );
    }
    const lines: ReactNode[] = [];
    if (row.kind === "same")
      lines.push(
        <tr key={key}>
          <Num v={L?.n} />
          <Num v={R?.n} />
          <Sign c="" />
          <Cell>{L?.text || " "}</Cell>
        </tr>,
      );
    if (L && row.kind !== "same")
      lines.push(
        <tr key={`${key}d`} className={TONE.del}>
          <Num v={L.n} />
          <Num />
          <Sign c="−" />
          <Cell>
            <Parts parts={L.parts} text={L.text} side="del" />
          </Cell>
        </tr>,
      );
    if (R && row.kind !== "same")
      lines.push(
        <tr key={`${key}a`} className={TONE.add}>
          <Num />
          <Num v={R.n} />
          <Sign c="+" />
          <Cell>
            <Parts parts={R.parts} text={R.text} side="add" />
          </Cell>
        </tr>,
      );
    return lines;
  }

  return (
    <div className="thin-scroll max-h-[70vh] overflow-auto rounded-lg border border-line">
      <table className={cn("w-full border-collapse text-[13px] leading-[1.6] text-fg-muted", mono ? "font-mono text-[12.5px]" : "text-[14px]")}>
        <tbody>{body}</tbody>
      </table>
    </div>
  );
}

const show = (v: unknown) => {
  const s = JSON.stringify(v);
  return s === undefined ? "" : s.length > 120 ? `${s.slice(0, 117)}…` : s;
};

const KIND: Record<JsonChange["kind"], { label: string; tone: string }> = {
  added: { label: "Added", tone: "bg-emerald-500/10 text-emerald-300" },
  removed: { label: "Removed", tone: "bg-rose-500/10 text-rose-300" },
  changed: { label: "Changed", tone: "bg-amber-500/10 text-amber-300" },
  type: { label: "Type changed", tone: "bg-violet-500/10 text-violet-300" },
};

function JsonChanges({ changes }: { changes: JsonChange[] }) {
  return (
    <ul className="divide-y divide-line rounded-lg border border-line">
      {changes.slice(0, 1000).map((c, i) => (
        <li key={i} className="flex flex-wrap items-start gap-x-3 gap-y-1 px-3 py-2 text-[13px]">
          <span className={cn("shrink-0 rounded-md px-1.5 py-0.5 text-[11.5px] font-medium", KIND[c.kind].tone)}>{KIND[c.kind].label}</span>
          <code className="min-w-0 break-all font-mono text-fg">{c.path}</code>
          <span className="basis-full break-all pl-0.5 font-mono text-[12.5px] text-fg-muted sm:basis-auto sm:flex-1 sm:text-right">
            {c.kind === "added" ? show(c.after) : c.kind === "removed" ? <s>{show(c.before)}</s> : (
              <>
                <s className="text-rose-300/80">{show(c.before)}</s> → <span className="text-emerald-300">{show(c.after)}</span>
              </>
            )}
          </span>
        </li>
      ))}
    </ul>
  );
}

const jsonReport = (changes: JsonChange[]) => changes.map((c) => `${KIND[c.kind].label.padEnd(12)} ${c.path}${c.kind === "added" ? ` = ${show(c.after)}` : c.kind === "removed" ? ` (was ${show(c.before)})` : `: ${show(c.before)} → ${show(c.after)}`}`).join("\n");

function parseSide(text: string): { value?: Json; error?: string } {
  if (!text.trim()) return {};
  const r = processJson(text, { mode: "minify", indent: "2", sortKeys: false });
  if (r.error) return { error: `Line ${r.error.line}, column ${r.error.column}: ${r.error.message}` };
  return { value: JSON.parse(text.replace(/^﻿/, "")) as Json };
}

function DiffShell({ preset: p }: { preset: Preset }) {
  const [a, setA] = useState("");
  const [b, setB] = useState("");
  const [o, setO] = useState<Opts>(p.defaults);
  const set = (patch: Partial<Opts>) => setO((x) => ({ ...x, ...patch }));
  const narrow = useNarrow();
  const view = narrow ? "inline" : o.view;
  const da = useDeferredValue(a);
  const db = useDeferredValue(b);
  const dop = useDeferredValue(o);
  const stale = da !== a || db !== b || dop !== o;

  const result = useMemo(() => {
    if (p.kind === "json") {
      const A = parseSide(da);
      const B = parseSide(db);
      if (A.error || B.error || A.value === undefined || B.value === undefined) return { kind: "json" as const, errA: A.error, errB: B.error, changes: null };
      return { kind: "json" as const, changes: diffJson(A.value, B.value, { ignoreArrayOrder: dop.ignoreArrayOrder }) };
    }
    if (!da && !db) return null;
    const prep = (s: string) => (p.markdown && dop.plain ? s.split(/\r\n?|\n/).map(plainLine).join("\n") : s);
    return { kind: "text" as const, diff: diffText(prep(da), prep(db), dop) };
  }, [p, da, db, dop]);

  const text = !result ? "" : result.kind === "json" ? (result.changes ? jsonReport(result.changes) : "") : unifiedDiff(result.diff);
  const summary = !result
    ? null
    : result.kind === "json"
      ? result.changes && (result.changes.length ? plural(result.changes.length, "difference") : "No differences: the two JSON documents are equal (key order doesn't count).")
      : result.diff.identical
        ? "No differences."
        : [result.diff.added && `${plural(result.diff.added, "line")} added`, result.diff.removed && `${plural(result.diff.removed, "line")} removed`, result.diff.changed && `${plural(result.diff.changed, "line")} changed`].filter(Boolean).join(" · ");

  return (
    <div className="space-y-4">
      <div className="card flex flex-wrap items-end gap-x-6 gap-y-4 px-4 py-3.5">
        {p.kind === "text" ? (
          <>
            {!narrow && (
              <Segmented<Opts["view"]>
                label="View"
                value={o.view}
                onChange={(view) => set({ view })}
                options={[
                  { value: "split", label: "Side by side" },
                  { value: "inline", label: "Inline" },
                ]}
              />
            )}
            <Check label="Ignore case" checked={o.ignoreCase} onChange={(ignoreCase) => set({ ignoreCase })} />
            <Check label="Ignore spaces" checked={o.ignoreWhitespace} onChange={(ignoreWhitespace) => set({ ignoreWhitespace })} />
            <Check label="Ignore blank lines" checked={o.ignoreBlankLines} onChange={(ignoreBlankLines) => set({ ignoreBlankLines })} />
            {p.markdown && <Check label="Compare words only" hint="Ignores # * _ [ ] and other Markdown marks." checked={o.plain} onChange={(plain) => set({ plain })} />}
          </>
        ) : (
          <Check label="Ignore array order" hint="Compares arrays as sets of values." checked={o.ignoreArrayOrder} onChange={(ignoreArrayOrder) => set({ ignoreArrayOrder })} />
        )}
        <div className="ml-auto flex gap-2">
          <button type="button" onClick={() => (setA(p.sample[0]), setB(p.sample[1]))} className="btn btn-ghost btn-sm">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" /> Example
          </button>
          <button type="button" onClick={() => (setA(b), setB(a))} disabled={!a && !b} className="btn btn-ghost btn-sm">
            <ArrowLeftRight className="h-3.5 w-3.5" aria-hidden="true" /> Swap
          </button>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Side label="Original" value={a} onChange={setA} accept={p.accept} mono={p.mono} error={result?.kind === "json" ? result.errA : undefined} />
        <Side label="Changed" value={b} onChange={setB} accept={p.accept} mono={p.mono} error={result?.kind === "json" ? result.errB : undefined} />
      </div>

      <Panel
        title="Differences"
        actions={
          <>
            <CopyButton text={text} disabled={!text} />
            <DownloadButton data={text} filename={p.kind === "json" ? "json-changes.txt" : "changes.diff"} type="text/x-diff" disabled={!text} />
          </>
        }
      >
        <div aria-busy={stale} className={cn(stale && "opacity-70")}>
          {!result ? (
            <p className="text-[14px] text-fg-muted">Paste the original on the left and the changed version on the right. The differences appear here.</p>
          ) : result.kind === "json" && !result.changes ? (
            <p className="flex items-start gap-2 text-[14px] text-fg-muted">
              {(result.errA || result.errB) && <CircleAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" aria-hidden="true" />}
              {result.errA || result.errB ? `Fix the JSON in the ${result.errA ? "original" : "changed"} box to compare: ${result.errA ?? result.errB}` : "Paste JSON in both boxes to compare them."}
            </p>
          ) : (
            <div className="space-y-3">
              <p className="text-[14px] font-medium text-fg" aria-live="polite">
                {summary}
              </p>
              {result.kind === "json" ? result.changes!.length > 0 && <JsonChanges changes={result.changes!} /> : !result.diff.identical && <DiffView r={result.diff} view={view} mono={p.mono} />}
            </div>
          )}
        </div>
      </Panel>
    </div>
  );
}

export default function DiffTools({ tool }: { tool: ToolDef }) {
  const p = PRESETS[tool.slug];
  return p ? <DiffShell preset={p} /> : null;
}
