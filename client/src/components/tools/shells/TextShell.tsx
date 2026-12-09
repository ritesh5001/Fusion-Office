"use client";

/**
 * Layout for text-in, text-out tools (formatters, encoders, converters):
 * options on top, input on the left, live output on the right. The output
 * updates as you type; nothing is sent anywhere.
 */
import { useDeferredValue, useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowLeftRight, CircleAlert, ClipboardPaste, FileUp, Loader2, Sparkles, X } from "lucide-react";
import { cn } from "@/lib/cn";
import { CopyButton, DownloadButton, Panel } from "./parts";

export interface TextIssue {
  message: string;
  line?: number;
  column?: number;
  /** 0-based character offset in the input, to put the cursor there. */
  offset?: number;
}

export interface TextOutput {
  output: string;
  error?: TextIssue;
  /** Short facts shown under the output ("12 keys", "Depth 3"). */
  stats?: string[];
  /**
   * Shown instead of the output box (a report, highlighted matches, a table).
   * `output` is still what Copy and Download use.
   */
  view?: ReactNode;
}

export interface TextToolSpec<O> {
  defaults: O;
  Options?: (p: { options: O; set: (patch: Partial<O>) => void }) => ReactNode;
  /** May return a Promise: heavy libraries (Prettier, SQL) are loaded on first use. */
  transform: (input: string, options: O) => TextOutput | Promise<TextOutput>;
  /** Example input for the "Try an example" button. */
  sample: string;
  inputLabel?: string;
  outputLabel?: string;
  placeholder?: string;
  outputFilename: (options: O) => string;
  outputType?: string;
  /** File types the "Open file" button accepts. */
  accept?: string;
  /** Use a monospaced font (code, data). */
  mono?: boolean;
  /** Message shown when the output is empty but the input isn't (e.g. "Valid JSON"). */
  emptyOutput?: string;
  /** The output is a report about the input (counts, matches), not new text: no "Use as input". */
  report?: boolean;
  /** What's shown while an async transform first loads ("Loading the SQL formatter…"). */
  loading?: string;
  /** Run even with an empty text box (e.g. a file was chosen in the options instead). */
  runEmpty?: (options: O) => boolean;
  /** Read once in the browser on load, e.g. from a link's #hash: starting input and options. */
  initial?: () => { input?: string; options?: Partial<O> } | null;
}

const failed = (e: unknown): TextOutput => ({ output: "", error: { message: e instanceof Error ? e.message : "Something went wrong with this input." } });

/** Biggest file the "Open file" button reads; larger text makes typing laggy on phones. */
const MAX_FILE = 8 * 1024 * 1024;

export function TextShell<O>({ spec }: { spec: TextToolSpec<O> }) {
  const [options, setOptions] = useState<O>(spec.defaults);
  const [input, setInput] = useState("");
  const [caret, setCaret] = useState({ line: 1, column: 1 });
  const [fileNote, setFileNote] = useState<string | null>(null);
  const area = useRef<HTMLTextAreaElement>(null);
  const picker = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const init = spec.initial?.();
    if (init?.options) setOptions((o) => ({ ...o, ...init.options }));
    if (init?.input) setInput(init.input);
  }, [spec]);

  // Typing stays instant; the transform follows as a lower-priority update.
  const deferred = useDeferredValue(input);
  const deferredOptions = useDeferredValue(options);
  const [result, setResult] = useState<TextOutput>({ output: "" });
  const [pending, setPending] = useState(false);
  const run = useRef(0);
  useEffect(() => {
    const id = ++run.current;
    if (!deferred && !spec.runEmpty?.(deferredOptions)) {
      setResult({ output: "" });
      setPending(false);
      return;
    }
    let r: TextOutput | Promise<TextOutput>;
    try {
      r = spec.transform(deferred, deferredOptions);
    } catch (e) {
      setResult(failed(e));
      setPending(false);
      return;
    }
    if (!(r instanceof Promise)) {
      setResult(r);
      setPending(false);
      return;
    }
    // Only the latest run may show its result: an older, slower one is dropped.
    setPending(true);
    r.then(
      (v) => id === run.current && (setResult(v), setPending(false)),
      (e) => id === run.current && (setResult(failed(e)), setPending(false)),
    );
  }, [deferred, deferredOptions, spec]);
  const stale = pending || deferred !== input || deferredOptions !== options;

  const set = (patch: Partial<O>) => setOptions((o) => ({ ...o, ...patch }));

  const trackCaret = () => {
    const el = area.current;
    if (!el) return;
    const before = el.value.slice(0, el.selectionStart);
    setCaret({ line: before.split("\n").length, column: el.selectionStart - before.lastIndexOf("\n") });
  };

  const goTo = (offset: number) => {
    const el = area.current;
    if (!el) return;
    el.focus();
    el.setSelectionRange(offset, Math.min(offset + 1, el.value.length));
    // Scroll the line into view: roughly line height × line number.
    const line = el.value.slice(0, offset).split("\n").length;
    const lh = parseFloat(getComputedStyle(el).lineHeight) || 20;
    el.scrollTop = Math.max(0, (line - 4) * lh);
    trackCaret();
  };

  const loadFile = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > MAX_FILE) {
      setFileNote(`${file.name} is larger than 8 MB. Open a smaller file, or paste part of it.`);
      return;
    }
    setInput(await file.text());
    setFileNote(`Opened ${file.name}`);
  };

  const paste = async () => {
    try {
      setInput(await navigator.clipboard.readText());
      setFileNote(null);
    } catch {
      area.current?.focus();
      setFileNote("Your browser blocked reading the clipboard. Press Ctrl+V (⌘V on Mac) in the box instead.");
    }
  };

  const err = result.error;
  const mono = spec.mono ?? true;
  const field = cn(
    "block h-[clamp(280px,52vh,560px)] w-full resize-y bg-transparent px-4 py-3 text-[13.5px] leading-[1.6] text-fg outline-none placeholder:text-fg-subtle",
    mono && "font-mono text-[13px]",
  );

  return (
    <div className="space-y-4">
      {spec.Options && (
        <div className="card flex flex-wrap items-end gap-x-6 gap-y-4 px-4 py-3.5 [&>*]:min-w-[180px]">
          <spec.Options options={options} set={set} />
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel
          title={spec.inputLabel ?? "Input"}
          bodyClassName="p-0"
          actions={
            <>
              <button type="button" onClick={() => (setInput(spec.sample), setFileNote(null))} className="btn btn-ghost btn-sm">
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" /> Example
              </button>
              <button type="button" onClick={paste} className="btn btn-ghost btn-sm">
                <ClipboardPaste className="h-3.5 w-3.5" aria-hidden="true" /> Paste
              </button>
              <button type="button" onClick={() => picker.current?.click()} className="btn btn-ghost btn-sm">
                <FileUp className="h-3.5 w-3.5" aria-hidden="true" /> Open file
              </button>
              {input && (
                <button type="button" onClick={() => (setInput(""), setFileNote(null), area.current?.focus())} className="btn btn-ghost btn-sm" aria-label="Clear input">
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
              <input ref={picker} type="file" accept={spec.accept} className="hidden" onChange={(e) => (loadFile(e.target.files?.[0]), (e.target.value = ""))} />
            </>
          }
        >
          <textarea
            ref={area}
            value={input}
            onChange={(e) => {
              setInput(e.target.value);
              trackCaret();
            }}
            onSelect={trackCaret}
            onKeyUp={trackCaret}
            onClick={trackCaret}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              const file = e.dataTransfer.files?.[0];
              if (file) {
                e.preventDefault();
                loadFile(file);
              }
            }}
            placeholder={spec.placeholder ?? "Paste or type here, or drop a file."}
            spellCheck={false}
            autoCapitalize="off"
            autoCorrect="off"
            aria-label={spec.inputLabel ?? "Input"}
            aria-invalid={err ? true : undefined}
            aria-describedby={err ? "text-tool-error" : undefined}
            className={field}
          />
          <p className="flex flex-wrap justify-between gap-2 border-t border-line px-4 py-2 text-[12px] tabular-nums text-fg-subtle">
            <span>
              Ln {caret.line}, Col {caret.column}
            </span>
            <span>{fileNote ?? `${input.length.toLocaleString("en-IN")} characters`}</span>
          </p>
        </Panel>

        <Panel
          title={spec.outputLabel ?? "Output"}
          bodyClassName="p-0"
          actions={
            <>
              <CopyButton text={result.output} disabled={!result.output} />
              <DownloadButton data={result.output} filename={spec.outputFilename(options)} type={spec.outputType} disabled={!result.output} />
              {!spec.report && (
                <button type="button" onClick={() => setInput(result.output)} disabled={!result.output} className="btn btn-ghost btn-sm" title="Use the output as the new input">
                  <ArrowLeftRight className="h-3.5 w-3.5" aria-hidden="true" /> Use as input
                </button>
              )}
            </>
          }
        >
          {err ? (
            <div id="text-tool-error" role="alert" className="flex h-[clamp(280px,52vh,560px)] flex-col items-start gap-3 px-4 py-4">
              <p className="flex items-start gap-2 text-[14px] text-fg">
                <CircleAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" aria-hidden="true" />
                <span>
                  {err.line != null && (
                    <span className="font-semibold">
                      Line {err.line}, column {err.column}:{" "}
                    </span>
                  )}
                  {err.message}
                </span>
              </p>
              {err.offset != null && (
                <button type="button" onClick={() => goTo(err.offset!)} className="btn btn-secondary btn-sm">
                  Show me where
                </button>
              )}
            </div>
          ) : pending && !result.output && !result.view ? (
            <p className="flex h-[clamp(280px,52vh,560px)] items-start gap-2 px-4 py-4 text-[14px] text-fg-muted" role="status">
              <Loader2 className="mt-0.5 h-4 w-4 animate-spin" aria-hidden="true" /> {spec.loading ?? "Working…"}
            </p>
          ) : result.view && (input || spec.runEmpty?.(options)) ? (
            <div aria-busy={stale} className={cn("thin-scroll h-[clamp(280px,52vh,560px)] overflow-auto px-4 py-3", stale && "opacity-70")}>
              {result.view}
            </div>
          ) : (
            <textarea
              readOnly
              value={result.output}
              placeholder={input ? (spec.emptyOutput ?? "") : "The result appears here as you type."}
              spellCheck={false}
              aria-label={spec.outputLabel ?? "Output"}
              aria-busy={stale}
              className={cn(field, stale && "opacity-70")}
            />
          )}
          <p className="min-h-[33px] border-t border-line px-4 py-2 text-[12px] tabular-nums text-fg-subtle" aria-live="polite">
            {!err && result.stats?.join(" · ")}
          </p>
        </Panel>
      </div>
    </div>
  );
}
