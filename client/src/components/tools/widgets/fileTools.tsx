"use client";

/**
 * File tools that read raw bytes on the device: hex viewer, file inspector,
 * ZIP maker, type detector, size analyzer, duplicate finder, file compare
 * and folder inspector. Nothing is uploaded.
 */
import { useMemo, useRef, useState, type ReactNode } from "react";
import { FileArchive, FileSearch, Files, FolderOpen, FolderTree, GitCompare, Search } from "lucide-react";
import type { ToolDef } from "@/lib/tools/registry";
import {
  compareBytes,
  detectType,
  duplicateGroups,
  entropy,
  entropyLabel,
  extOf,
  findBytes,
  hexOffset,
  hexRows,
  sizeCandidates,
  summarize,
  textFacts,
  textRatio,
  toHex,
  type DuplicateGroup,
  type FileEntry,
} from "@/lib/tools/engines/files";
import { downloadFile, formatBytes } from "@/lib/tools/files";
import { useHandedFiles } from "@/lib/tools/handoff";
import { Segmented, TextInput } from "../controls";
import { InspectorShell, type Report } from "../shells/InspectorShell";
import { DataTable, DownloadButton, Donut, Panel, type Slice } from "../shells/parts";
import { ErrorNote, MediaDrop, Note, Progress, Working } from "./mediaKit";
import { StatGrid } from "./kit";
import { cn } from "@/lib/cn";

const n = (v: number) => v.toLocaleString("en-IN");
const date = (t: number) => new Date(t).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
const sha256 = async (b: Uint8Array) => toHex(await crypto.subtle.digest("SHA-256", b as Uint8Array<ArrayBuffer>));
const PALETTE = ["#7f5af0", "#2cb67d", "#ff8906", "#3da9fc", "#ef4565", "#f9c74f", "#94a1b2", "#e16162"];

// ── Picking files and folders ───────────────────────────────────────────

interface Picked {
  file: File;
  /** Path inside the dropped folder, with "/" separators. */
  path: string;
}

type FsEntry = { isFile: boolean; isDirectory: boolean; name: string; fullPath: string; file?: (cb: (f: File) => void, err: (e: unknown) => void) => void; createReader?: () => { readEntries: (cb: (e: FsEntry[]) => void, err: (e: unknown) => void) => void } };

async function walkEntry(entry: FsEntry, out: Picked[]) {
  if (entry.isFile && entry.file) {
    const file = await new Promise<File>((res, rej) => entry.file!(res, rej));
    out.push({ file, path: entry.fullPath.replace(/^\//, "") });
  } else if (entry.isDirectory && entry.createReader) {
    const reader = entry.createReader();
    // readEntries returns at most ~100 at a time: keep reading until empty.
    for (;;) {
      const batch = await new Promise<FsEntry[]>((res, rej) => reader.readEntries(res, rej));
      if (!batch.length) break;
      for (const e of batch) await walkEntry(e, out);
    }
  }
}

/** A drop area that takes files and whole folders (with their paths). */
function FolderDrop({ onPick, label, hint, folder = true, compact, icon }: { onPick: (files: Picked[]) => void; label: string; hint: string; folder?: boolean; compact?: boolean; icon: ReactNode }) {
  const files = useRef<HTMLInputElement>(null);
  const dir = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const [reading, setReading] = useState(false);
  const fromInput = (list: FileList | null) => [...(list ?? [])].map((file) => ({ file, path: (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name }));
  useHandedFiles(true, (list) => onPick(list.map((file) => ({ file, path: file.name }))), compact);
  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={async (e) => {
        e.preventDefault();
        setOver(false);
        const items = [...e.dataTransfer.items];
        const entries = items.map((i) => (i as { webkitGetAsEntry?: () => unknown }).webkitGetAsEntry?.() as unknown as FsEntry | null).filter((x): x is FsEntry => !!x);
        if (entries.length) {
          setReading(true);
          const out: Picked[] = [];
          for (const en of entries) await walkEntry(en, out).catch(() => undefined);
          setReading(false);
          if (out.length) onPick(out);
        } else if (e.dataTransfer.files.length) onPick(fromInput(e.dataTransfer.files));
      }}
      className={cn("flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed text-center transition-colors", compact ? "px-4 py-4" : "px-6 py-10", over ? "border-brand-400 bg-brand-500/10" : "border-line-strong bg-sunken")}
    >
      {!compact && icon}
      <div className="flex flex-wrap justify-center gap-2">
        {folder && (
          <button type="button" className={cn("btn app-hide", compact ? "btn-secondary btn-sm" : "btn-primary")} onClick={() => dir.current?.click()}>
            <FolderOpen className="h-4 w-4" aria-hidden="true" /> Choose a folder
          </button>
        )}
        <button type="button" className={cn("btn", folder || compact ? "btn-secondary" : "btn-primary", compact && "btn-sm")} onClick={() => files.current?.click()}>
          {label}
        </button>
      </div>
      {!compact && <p className="max-w-[52ch] text-[12.5px] leading-relaxed text-fg-muted">{hint}</p>}
      {reading && <Working label="Reading the folder…" />}
      <input ref={files} type="file" multiple className="sr-only" tabIndex={-1} onChange={(e) => (onPick(fromInput(e.target.files)), (e.target.value = ""))} />
      {/* @ts-expect-error webkitdirectory is a non-standard attribute every current browser supports */}
      <input ref={dir} type="file" webkitdirectory="" directory="" multiple className="sr-only" tabIndex={-1} onChange={(e) => (onPick(fromInput(e.target.files)), (e.target.value = ""))} />
    </div>
  );
}

const bar = (part: number, total: number) => (
  <span className="flex items-center gap-2">
    <span className="h-1.5 w-20 overflow-hidden rounded-full bg-line" aria-hidden="true">
      <span className="block h-full bg-brand-500" style={{ width: `${total ? Math.max(2, (part / total) * 100) : 0}%` }} />
    </span>
    <span className="tabular-nums">{total ? `${((part / total) * 100).toFixed(1)}%` : "–"}</span>
  </span>
);

// ── Hex viewer ──────────────────────────────────────────────────────────

const ROWS = 32;

function HexViewer() {
  const [file, setFile] = useState<{ name: string; bytes: Uint8Array } | null>(null);
  const [start, setStart] = useState(0);
  const [query, setQuery] = useState("");
  const [mode, setMode] = useState<"hex" | "text">("text");
  const [hits, setHits] = useState<number[] | null>(null);
  const [hit, setHit] = useState(-1);
  const [jump, setJump] = useState("");
  const [width, setWidth] = useState(16);
  const [error, setError] = useState("");

  const open = async ([f]: File[]) => {
    if (!f) return;
    if (f.size > 1024 * 1024 * 1024) return setError("Files over 1 GB are too big to open in a browser tab.");
    setError("");
    setFile({ name: f.name, bytes: new Uint8Array(await f.arrayBuffer()) });
    setStart(0);
    setHits(null);
  };
  const det = useMemo(() => (file ? detectType(file.bytes.subarray(0, 65536), file.name) : null), [file]);
  const rows = useMemo(() => (file ? hexRows(file.bytes, start, ROWS, width) : []), [file, start, width]);
  const span = ROWS * width;
  const sel = hit >= 0 && hits ? hits[hit] : -1;
  const selLen = query ? (mode === "hex" ? query.replace(/0x/gi, "").replace(/[^0-9a-f]/gi, "").length / 2 : new TextEncoder().encode(query).length) : 0;
  const goTo = (off: number) => file && setStart(Math.max(0, Math.min(Math.floor(off / width) * width, Math.max(0, file.bytes.length - 1))));

  if (!file)
    return (
      <div className="space-y-3">
        <MediaDrop accept="*/*" onFiles={open} label="Choose a file" hint="Any file: see every byte as hex and text, search for bytes, and jump to an offset." icon={<FileSearch className="h-9 w-9 text-fg-subtle" aria-hidden="true" />} />
        {error && <ErrorNote>{error}</ErrorNote>}
      </div>
    );

  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_300px]">
      <Panel
        title={
          <span className="flex min-w-0 items-center gap-2">
            <span className="truncate">{file.name}</span>
            <span className="text-[12px] font-normal text-fg-muted">
              {formatBytes(file.bytes.length)} · {det?.type.label}
            </span>
          </span>
        }
        actions={
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setFile(null)}>
            Close
          </button>
        }
        bodyClassName="p-0"
      >
        <div className="overflow-x-auto">
          <table className="w-full font-mono text-[12.5px] leading-[1.6]">
            <thead className="sticky top-0 bg-surface text-fg-subtle">
              <tr>
                <th className="px-3 py-1.5 text-left font-normal">Offset</th>
                <th className="px-3 py-1.5 text-left font-normal">{[...Array(width).keys()].map((i) => i.toString(16).toUpperCase().padStart(2, "0")).join(" ")}</th>
                <th className="px-3 py-1.5 text-left font-normal">Text</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.offset} className="hover:bg-sunken">
                  <td className="whitespace-nowrap px-3 text-fg-subtle">{hexOffset(r.offset)}</td>
                  <td className="whitespace-pre px-3 text-fg">
                    {r.bytes.map((b, i) => {
                      const at = r.offset + i;
                      const on = sel >= 0 && at >= sel && at < sel + selLen;
                      return (
                        <span key={i} className={cn(on && "rounded-sm bg-amber-400/40", b === 0 && !on && "text-fg-subtle")}>
                          {b.toString(16).toUpperCase().padStart(2, "0")}
                          {i < r.bytes.length - 1 ? " " : ""}
                        </span>
                      );
                    })}
                  </td>
                  <td className="whitespace-pre px-3 text-fg-muted">{r.text}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="flex flex-wrap items-center gap-2 border-t border-line px-3 py-2 text-[12.5px]">
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => goTo(0)} disabled={start === 0}>
            Start
          </button>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => goTo(start - span)} disabled={start === 0}>
            Previous
          </button>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => goTo(start + span)} disabled={start + span >= file.bytes.length}>
            Next
          </button>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => goTo(file.bytes.length - span)}>
            End
          </button>
          <span className="ml-auto text-fg-muted">
            {hexOffset(start)}–{hexOffset(Math.min(file.bytes.length, start + span) - 1)} of {hexOffset(file.bytes.length)}
          </span>
        </div>
      </Panel>
      <div className="space-y-4">
        <Panel title="Find" bodyClassName="space-y-3">
          <Segmented label="Search for" value={mode} onChange={(m) => (setMode(m), setHits(null))} options={[{ value: "text", label: "Text" }, { value: "hex", label: "Hex bytes" }]} />
          <TextInput label={mode === "hex" ? "Bytes, like FF D8 FF" : "Text"} value={query} onChange={(q) => (setQuery(q), setHits(null))} placeholder={mode === "hex" ? "50 4B 03 04" : "PDF"} />
          <button
            type="button"
            className="btn btn-primary btn-sm w-full"
            onClick={() => {
              const h = findBytes(file.bytes, query, mode);
              setHits(h);
              setHit(h.length ? 0 : -1);
              if (h.length) goTo(h[0]);
            }}
          >
            <Search className="h-3.5 w-3.5" aria-hidden="true" /> Find
          </button>
          {hits && (
            <div className="flex items-center gap-2 text-[13px]">
              <span className="text-fg-muted">{hits.length ? `Match ${hit + 1} of ${hits.length}${hits.length >= 1000 ? "+" : ""}` : "No matches."}</span>
              {hits.length > 1 && (
                <>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => setHit((h) => { const k = (h - 1 + hits.length) % hits.length; goTo(hits[k]); return k; })}>
                    Previous
                  </button>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => setHit((h) => { const k = (h + 1) % hits.length; goTo(hits[k]); return k; })}>
                    Next
                  </button>
                </>
              )}
            </div>
          )}
        </Panel>
        <Panel title="Go to offset" bodyClassName="space-y-3">
          <TextInput label="Offset (hex like 0x1F40, or decimal)" value={jump} onChange={setJump} placeholder="0x200" />
          <button type="button" className="btn btn-secondary btn-sm w-full" onClick={() => goTo(/^0x/i.test(jump.trim()) || /[a-f]/i.test(jump) ? parseInt(jump.replace(/^0x/i, ""), 16) || 0 : Number(jump) || 0)}>
            Go
          </button>
          <Segmented label="Bytes per row" value={width} onChange={(w) => (setWidth(w), setStart((s) => Math.floor(s / w) * w))} options={[{ value: 8, label: "8" }, { value: 16, label: "16" }, { value: 32, label: "32" }]} />
        </Panel>
      </div>
    </div>
  );
}

// ── File inspector ──────────────────────────────────────────────────────

async function inspectFile(file: File): Promise<Report> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const det = detectType(bytes.subarray(0, 65536), file.name);
  const [s256, s1, { md5 }] = await Promise.all([sha256(bytes), crypto.subtle.digest("SHA-1", bytes as Uint8Array<ArrayBuffer>).then(toHex), import("@/lib/tools/hash")]);
  const h = entropy(bytes.subarray(0, 4 * 1024 * 1024));
  const isText = det.by === "text" || textRatio(bytes) > 0.95;
  const facts = isText ? textFacts(bytes.subarray(0, 8 * 1024 * 1024)) : null;
  const alerts: Report["alerts"] = [];
  if (det.mismatch) alerts.push({ tone: "warn", text: `The name ends in .${det.ext}, but the content is a ${det.type.label} (.${det.type.ext[0]}). Renaming it to .${det.type.ext[0]} may make it open.` });
  if (det.type.family === "executable") alerts.push({ tone: "warn", text: "This is a program. Only run it if you trust where it came from." });
  if (!alerts.length) alerts.push({ tone: "ok", text: `${det.type.label}${det.by === "signature" ? ", recognised from its first bytes" : det.by === "text" ? ", recognised from its text" : ""}.` });
  return {
    alerts,
    sections: [
      {
        title: "File",
        rows: [
          ["Name", file.name],
          ["Size", `${formatBytes(file.size)} (${n(file.size)} bytes)`],
          ["Type", det.type.label],
          ["MIME type", det.type.mime],
          ["Usual extensions", det.type.ext.map((e) => `.${e}`).join(", ") || "–"],
          ["Browser's guess", file.type || "–"],
          ["Last modified", file.lastModified ? date(file.lastModified) : "–"],
        ],
      },
      {
        title: "Content",
        rows: [
          ["Entropy", `${h.toFixed(2)} bits per byte · ${entropyLabel(h)}`],
          ["Looks like", isText ? "Text" : "Binary"],
          ...(facts ? ([["Encoding", facts.encoding], ["Line endings", facts.endings], ["Lines", n(facts.lines)]] as [string, string][]) : []),
          ["First 16 bytes", hexRows(bytes, 0, 1)[0]?.hex ?? "–"],
        ],
      },
      { title: "Checksums", mono: true, rows: [["SHA-256", s256], ["SHA-1", s1], ["MD5", md5(bytes)]] },
    ],
  };
}

// ── ZIP maker ───────────────────────────────────────────────────────────

function ZipCreate() {
  const [items, setItems] = useState<Picked[]>([]);
  const [level, setLevel] = useState<0 | 6 | 9>(6);
  const [name, setName] = useState("archive");
  const [busy, setBusy] = useState<number | null>(null);
  const [out, setOut] = useState<{ bytes: Uint8Array; ms: number } | null>(null);
  const [error, setError] = useState("");
  const total = items.reduce((s, i) => s + i.file.size, 0);

  const add = (list: Picked[]) => {
    setOut(null);
    setItems((cur) => {
      const seen = new Set(cur.map((c) => c.path));
      return [...cur, ...list.filter((l) => !seen.has(l.path))];
    });
  };

  const make = async () => {
    if (!items.length) return setError("Add files or a folder first.");
    if (total > 1.5 * 1024 * 1024 * 1024) return setError("More than 1.5 GB is too much to zip in a browser tab. Split it into smaller ZIPs.");
    setError("");
    setBusy(0);
    const t0 = performance.now();
    try {
      const { zip } = await import("fflate");
      const entries: Record<string, [Uint8Array, { level: 0 | 6 | 9; mtime: Date }]> = {};
      for (const [k, it] of items.entries()) {
        setBusy(k / items.length / 2);
        // Already-compressed formats don't shrink: store them to save time.
        const stored = /\.(jpe?g|png|gif|webp|avif|heic|mp4|mov|mkv|webm|mp3|m4a|aac|ogg|opus|flac|zip|rar|7z|gz|xz|zst|docx|xlsx|pptx|pdf|woff2?)$/i.test(it.path);
        entries[it.path] = [new Uint8Array(await it.file.arrayBuffer()), { level: stored ? 0 : level, mtime: new Date(it.file.lastModified || Date.now()) }];
      }
      setBusy(0.5);
      const bytes = await new Promise<Uint8Array>((res, rej) => zip(entries as never, { level }, (err, data) => (err ? rej(err) : res(data))));
      setOut({ bytes, ms: performance.now() - t0 });
    } catch (e) {
      setError((e as Error).message || "The ZIP couldn't be made.");
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
      <Panel title={items.length ? `${n(items.length)} files · ${formatBytes(total)}` : "Files"} actions={items.length ? <button type="button" className="btn btn-ghost btn-sm" onClick={() => (setItems([]), setOut(null))}>Clear</button> : undefined} bodyClassName="space-y-3">
        <FolderDrop onPick={add} label="Choose files" hint="Add files or whole folders; folders keep their structure inside the ZIP. Nothing is uploaded." compact={items.length > 0} icon={<FileArchive className="h-9 w-9 text-fg-subtle" aria-hidden="true" />} />
        {items.length > 0 && (
          <ul className="max-h-[360px] divide-y divide-line overflow-y-auto rounded-xl ring-1 ring-line">
            {items.slice(0, 500).map((it, i) => (
              <li key={it.path} className="flex items-center gap-3 px-3 py-1.5 text-[13px]">
                <span className="min-w-0 flex-1 truncate font-mono text-[12.5px] text-fg">{it.path}</span>
                <span className="text-fg-muted">{formatBytes(it.file.size)}</span>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => (setItems((cur) => cur.filter((_, k) => k !== i)), setOut(null))} aria-label={`Remove ${it.path}`}>
                  ×
                </button>
              </li>
            ))}
            {items.length > 500 && <li className="px-3 py-1.5 text-[12.5px] text-fg-muted">…and {n(items.length - 500)} more</li>}
          </ul>
        )}
      </Panel>
      <Panel title="ZIP" bodyClassName="space-y-4">
        <TextInput label="File name" value={name} onChange={setName} placeholder="archive" />
        <Segmented label="Compression" value={level} onChange={(l) => (setLevel(l), setOut(null))} options={[{ value: 0, label: "None", hint: "Fastest" }, { value: 6, label: "Normal" }, { value: 9, label: "Maximum", hint: "Smallest" }]} />
        <Note>Photos, videos, PDFs and Office files are already compressed, so they&apos;re stored as they are.</Note>
        <button type="button" className="btn btn-primary w-full" onClick={make} disabled={busy !== null}>
          Create ZIP
        </button>
        {busy !== null && <Progress value={busy} label="Compressing…" />}
        {error && <ErrorNote>{error}</ErrorNote>}
        {out && (
          <div className="space-y-2 rounded-xl bg-emerald-500/[0.07] p-3 ring-1 ring-emerald-400/30 text-[13px]">
            <p className="text-fg">
              {name || "archive"}.zip · {formatBytes(out.bytes.length)}
              {total > 0 && <span className="text-fg-muted"> ({out.bytes.length < total ? `${Math.round((1 - out.bytes.length / total) * 100)}% smaller` : "about the same size"})</span>}
            </p>
            <button type="button" className="btn btn-primary btn-sm" onClick={() => downloadFile({ name: `${(name || "archive").replace(/\.zip$/i, "")}.zip`, bytes: out.bytes, type: "application/zip" })}>
              Download ZIP
            </button>
          </div>
        )}
      </Panel>
    </div>
  );
}

// ── Type detector ───────────────────────────────────────────────────────

interface Detected {
  name: string;
  size: number;
  label: string;
  mime: string;
  ext: string;
  expected: string;
  status: "ok" | "mismatch" | "unknown";
}

function TypeDetector() {
  const [rows, setRows] = useState<Detected[]>([]);
  const [busy, setBusy] = useState(false);
  const add = async (files: File[]) => {
    setBusy(true);
    const out: Detected[] = [];
    for (const f of files) {
      const head = new Uint8Array(await f.slice(0, 65536).arrayBuffer());
      const d = detectType(head, f.name);
      out.push({ name: f.name, size: f.size, label: d.type.label, mime: d.type.mime, ext: d.ext ? `.${d.ext}` : "–", expected: d.type.ext.map((e) => `.${e}`).join(" ") || "–", status: d.by === "unknown" ? "unknown" : d.mismatch ? "mismatch" : "ok" });
    }
    setRows((cur) => [...out, ...cur]);
    setBusy(false);
  };
  const bad = rows.filter((r) => r.status === "mismatch").length;
  return (
    <div className="space-y-4">
      <MediaDrop accept="*/*" multiple onFiles={add} label="Choose files" hint="Reads only the first 64 KB of each file to find its real type, whatever its name says." icon={<Files className="h-9 w-9 text-fg-subtle" aria-hidden="true" />} compact={rows.length > 0} />
      {busy && <Working label="Checking…" />}
      {rows.length > 0 && (
        <>
          <StatGrid items={[{ label: "Files", value: n(rows.length) }, { label: "Wrong extension", value: n(bad), strong: bad > 0 }, { label: "Unknown", value: n(rows.filter((r) => r.status === "unknown").length) }]} />
          <DataTable
            caption="Detected file types"
            csvName="file-types.csv"
            initialRows={25}
            rows={rows}
            columns={[
              { label: "File", value: (r) => r.name },
              { label: "Size", value: (r) => r.size, render: (r) => formatBytes(r.size), align: "right" },
              { label: "Real type", value: (r) => r.label },
              { label: "MIME", value: (r) => r.mime, render: (r) => <span className="font-mono text-[12px]">{r.mime}</span> },
              { label: "Extension", value: (r) => r.ext },
              {
                label: "Check",
                value: (r) => r.status,
                render: (r) => (r.status === "ok" ? <span className="text-emerald-300">Matches</span> : r.status === "mismatch" ? <span className="text-amber-300">Should be {r.expected}</span> : <span className="text-fg-muted">Unknown</span>),
              },
            ]}
          />
        </>
      )}
    </div>
  );
}

// ── Size analyzer and folder inspector ──────────────────────────────────

function useEntries() {
  const [entries, setEntries] = useState<(FileEntry & { file: File })[]>([]);
  const add = (list: Picked[]) =>
    setEntries((cur) => {
      const seen = new Set(cur.map((c) => c.path));
      return [...cur, ...list.filter((l) => !seen.has(l.path)).map((p) => ({ path: p.path, size: p.file.size, modified: p.file.lastModified, file: p.file }))];
    });
  return { entries, add, clear: () => setEntries([]) };
}

function Breakdown({ files, folders }: { files: FileEntry[]; folders: boolean }) {
  const s = useMemo(() => summarize(files), [files]);
  const top = s.byExt.slice(0, 7);
  const rest = s.byExt.slice(7).reduce((a, b) => a + b.bytes, 0);
  const slices: Slice[] = [...top.map((b, i) => ({ label: b.key === "(none)" ? "no extension" : `.${b.key}`, value: b.bytes, color: PALETTE[i] })), ...(rest ? [{ label: "Other", value: rest, color: PALETTE[7] }] : [])];
  return (
    <div className="space-y-4">
      <StatGrid
        items={[
          { label: "Files", value: n(s.count) },
          { label: "Total size", value: formatBytes(s.total), strong: true },
          ...(folders ? [{ label: "Folders", value: n(s.folders) }, { label: "Deepest level", value: n(s.depth) }] : [{ label: "Average file", value: formatBytes(s.count ? Math.round(s.total / s.count) : 0) }, { label: "Empty files", value: n(s.empty) }]),
        ]}
      />
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="By file type">
          <Donut slices={slices} format={formatBytes} label="Space used by each file type" />
        </Panel>
        <Panel title="By size" bodyClassName="py-1">
          <table className="w-full text-[13px]">
            <tbody>
              {s.byBand.map((b) => (
                <tr key={b.key} className="border-b border-line last:border-0">
                  <td className="py-1.5 text-fg">{b.key}</td>
                  <td className="py-1.5 text-right tabular-nums text-fg-muted">{n(b.count)}</td>
                  <td className="py-1.5 pl-3 text-right tabular-nums text-fg-muted">{formatBytes(b.bytes)}</td>
                  <td className="py-1.5 pl-3">{bar(b.bytes, s.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>
      </div>
      {folders && s.byFolder.length > 1 && (
        <DataTable
          caption="Biggest folders"
          csvName="folders.csv"
          rows={s.byFolder}
          columns={[
            { label: "Folder", value: (b) => b.key },
            { label: "Files", value: (b) => b.count, align: "right" },
            { label: "Size", value: (b) => b.bytes, render: (b) => formatBytes(b.bytes), align: "right" },
            { label: "Share", value: (b) => b.bytes, render: (b) => bar(b.bytes, s.total) },
          ]}
        />
      )}
      <DataTable
        caption="Largest files"
        csvName="largest-files.csv"
        rows={s.largest}
        columns={[
          { label: "File", value: (f) => f.path, render: (f) => <span className="font-mono text-[12.5px]">{f.path}</span> },
          { label: "Size", value: (f) => f.size, render: (f) => formatBytes(f.size), align: "right" },
          { label: "Share", value: (f) => f.size, render: (f) => bar(f.size, s.total) },
        ]}
      />
      <DataTable
        caption="File types"
        csvName="file-types.csv"
        rows={s.byExt}
        columns={[
          { label: "Extension", value: (b) => (b.key === "(none)" ? "(none)" : `.${b.key}`) },
          { label: "Files", value: (b) => b.count, align: "right" },
          { label: "Size", value: (b) => b.bytes, render: (b) => formatBytes(b.bytes), align: "right" },
          { label: "Share", value: (b) => b.bytes, render: (b) => bar(b.bytes, s.total) },
        ]}
      />
      {folders && (s.oldest || s.newest) && (
        <p className="text-[13px] text-fg-muted">
          Oldest change {s.oldest ? date(s.oldest) : "–"} · newest {s.newest ? date(s.newest) : "–"}
          {s.empty ? ` · ${n(s.empty)} empty file${s.empty === 1 ? "" : "s"}` : ""}
        </p>
      )}
    </div>
  );
}

function SizeAnalyzer({ folders }: { folders: boolean }) {
  const { entries, add, clear } = useEntries();
  const listing = () => ["path,size_bytes,modified", ...entries.map((e) => `"${e.path.replace(/"/g, '""')}",${e.size},${e.modified ? new Date(e.modified).toISOString() : ""}`)].join("\n");
  return (
    <div className="space-y-4">
      <FolderDrop
        onPick={add}
        folder
        label="Choose files"
        hint={folders ? "Choose a folder to see how many files and folders it holds, what types they are, and where the space goes. Only names and sizes are read." : "Drop files or a folder to see which types and which files take the most space. Only sizes are read, not contents."}
        compact={entries.length > 0}
        icon={folders ? <FolderTree className="h-9 w-9 text-fg-subtle" aria-hidden="true" /> : <Files className="h-9 w-9 text-fg-subtle" aria-hidden="true" />}
      />
      {entries.length > 0 && (
        <>
          <div className="flex flex-wrap gap-2">
            <DownloadButton data={listing} filename="file-list.csv" type="text/csv" label="Save the list as CSV" />
            <button type="button" className="btn btn-ghost btn-sm" onClick={clear}>
              Start again
            </button>
          </div>
          <Breakdown files={entries} folders={folders} />
        </>
      )}
    </div>
  );
}

// ── Duplicate finder ────────────────────────────────────────────────────

function DuplicateFiles() {
  const { entries, add, clear } = useEntries();
  const [groups, setGroups] = useState<DuplicateGroup[] | null>(null);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [minSize, setMinSize] = useState<0 | 1024 | 102400>(1024);

  const scan = async () => {
    const pool = sizeCandidates(entries.filter((e) => e.size >= Math.max(1, minSize)));
    setGroups(null);
    setProgress({ done: 0, total: pool.length });
    const hashed: FileEntry[] = [];
    for (const [i, e] of pool.entries()) {
      const f = entries.find((x) => x.path === e.path)!.file;
      // Hash the first 64 KB first; only files that still match get a full hash.
      const head = await sha256(new Uint8Array(await f.slice(0, 65536).arrayBuffer()));
      hashed.push({ ...e, hash: head });
      setProgress({ done: i + 1, total: pool.length });
    }
    const maybe = new Set(duplicateGroups(hashed).flatMap((g) => g.files.map((f) => f.path)));
    const full: FileEntry[] = [];
    for (const e of hashed) {
      if (!maybe.has(e.path)) continue;
      const f = entries.find((x) => x.path === e.path)!.file;
      full.push({ ...e, hash: f.size <= 65536 ? e.hash : await sha256(new Uint8Array(await f.arrayBuffer())) });
    }
    setGroups(duplicateGroups(full));
    setProgress(null);
  };

  const wasted = groups?.reduce((s, g) => s + g.wasted, 0) ?? 0;
  const report = () => ["group,path,size_bytes,sha256", ...(groups ?? []).flatMap((g, i) => g.files.map((f) => `${i + 1},"${f.path.replace(/"/g, '""')}",${f.size},${g.hash}`))].join("\n");

  return (
    <div className="space-y-4">
      <FolderDrop onPick={(l) => (add(l), setGroups(null))} label="Choose files" hint="Choose a folder (or many files). Files with the same size are compared by their SHA-256 hash, on this device. Nothing is deleted or uploaded." compact={entries.length > 0} icon={<Files className="h-9 w-9 text-fg-subtle" aria-hidden="true" />} />
      {entries.length > 0 && (
        <div className="flex flex-wrap items-end gap-3">
          <Segmented label="Skip files smaller than" value={minSize} onChange={(m) => (setMinSize(m), setGroups(null))} options={[{ value: 0, label: "Nothing" }, { value: 1024, label: "1 KB" }, { value: 102400, label: "100 KB" }]} />
          <button type="button" className="btn btn-primary" onClick={scan} disabled={!!progress}>
            Find duplicates in {n(entries.length)} files
          </button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => (clear(), setGroups(null))}>
            Start again
          </button>
        </div>
      )}
      {progress && <Progress value={progress.total ? progress.done / progress.total : 1} label={`Comparing ${n(progress.done)} of ${n(progress.total)} same-size files…`} />}
      {groups && (
        <>
          <StatGrid items={[{ label: "Duplicate sets", value: n(groups.length) }, { label: "Extra copies", value: n(groups.reduce((s, g) => s + g.files.length - 1, 0)) }, { label: "Space you could free", value: formatBytes(wasted), strong: wasted > 0 }]} />
          {groups.length === 0 ? (
            <p className="card px-4 py-4 text-[14px] text-fg">No duplicates: every file is different.</p>
          ) : (
            <>
              <DownloadButton data={report} filename="duplicates.csv" type="text/csv" label="Save the list as CSV" />
              <div className="space-y-3">
                {groups.slice(0, 200).map((g, i) => (
                  <Panel key={g.hash} title={`${g.files.length} copies · ${formatBytes(g.size)} each`} actions={<span className="text-[12px] text-fg-muted">{formatBytes(g.wasted)} extra</span>} bodyClassName="py-2">
                    <ul className="space-y-1 font-mono text-[12.5px]">
                      {g.files.map((f, k) => (
                        <li key={f.path} className={k === 0 ? "text-fg" : "text-fg-muted"}>
                          {f.path}
                          {k === 0 && <span className="ml-2 font-sans text-[11px] text-emerald-300">shortest path</span>}
                        </li>
                      ))}
                    </ul>
                    {i === 0 && <p className="mt-2 text-[12px] text-fg-subtle">SHA-256 {g.hash.slice(0, 16)}…</p>}
                  </Panel>
                ))}
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}

// ── File compare ────────────────────────────────────────────────────────

function FileCompare() {
  const [a, setA] = useState<{ name: string; bytes: Uint8Array; hash: string } | null>(null);
  const [b, setB] = useState<{ name: string; bytes: Uint8Array; hash: string } | null>(null);
  const load = async (f: File) => {
    const bytes = new Uint8Array(await f.arrayBuffer());
    return { name: f.name, bytes, hash: await sha256(bytes) };
  };
  const cmp = useMemo(() => (a && b ? compareBytes(a.bytes, b.bytes) : null), [a, b]);
  const at = cmp && cmp.firstDiff >= 0 ? Math.max(0, Math.floor(cmp.firstDiff / 16) * 16 - 32) : 0;

  const Side = ({ label, v, set }: { label: string; v: typeof a; set: (x: typeof a) => void }) => (
    <Panel title={label} actions={v ? <button type="button" className="btn btn-ghost btn-sm" onClick={() => set(null)}>Change</button> : undefined}>
      {v ? (
        <div className="space-y-1 text-[13px]">
          <p className="truncate font-medium text-fg">{v.name}</p>
          <p className="text-fg-muted">
            {formatBytes(v.bytes.length)} · {detectType(v.bytes.subarray(0, 65536), v.name).type.label}
          </p>
          <p className="break-all font-mono text-[11.5px] text-fg-subtle">SHA-256 {v.hash}</p>
        </div>
      ) : (
        <MediaDrop accept="*/*" onFiles={async ([f]) => f && set(await load(f))} label={`Choose ${label.toLowerCase()}`} compact />
      )}
    </Panel>
  );

  return (
    <div className="space-y-4">
      <div className="grid gap-4 md:grid-cols-2">
        <Side label="First file" v={a} set={setA} />
        <Side label="Second file" v={b} set={setB} />
      </div>
      {cmp && a && b && (
        <>
          <div className={cn("rounded-xl border px-4 py-3 text-[14px]", cmp.identical ? "border-emerald-400/30 bg-emerald-400/[0.07] text-fg" : "border-amber-400/30 bg-amber-400/[0.07] text-fg")}>
            {cmp.identical
              ? "The files are identical, byte for byte (same SHA-256)."
              : `The files differ. First difference at byte ${n(cmp.firstDiff)} (0x${hexOffset(cmp.firstDiff, 1)}).${cmp.sizeA !== cmp.sizeB ? ` Sizes differ by ${formatBytes(Math.abs(cmp.sizeA - cmp.sizeB))}.` : ""}`}
          </div>
          {!cmp.identical && (
            <>
              <StatGrid items={[{ label: "Bytes that differ", value: n(cmp.differing), hint: `in the first ${formatBytes(Math.min(cmp.sizeA, cmp.sizeB))}` }, { label: "Changed regions", value: `${n(cmp.ranges.length)}${cmp.moreRanges ? "+" : ""}` }, { label: "Size difference", value: formatBytes(Math.abs(cmp.sizeA - cmp.sizeB)) }]} />
              <div className="grid gap-4 lg:grid-cols-2">
                {[a, b].map((side, k) => (
                  <Panel key={k} title={`${k ? "Second" : "First"} file at 0x${hexOffset(at, 1)}`} bodyClassName="overflow-x-auto p-0">
                    <pre className="px-3 py-2 font-mono text-[12px] leading-[1.6]">
                      {hexRows(side.bytes, at, 6).map((r) => (
                        <div key={r.offset}>
                          <span className="text-fg-subtle">{hexOffset(r.offset)} </span>
                          {r.bytes.map((x, i) => {
                            const other = (k ? a : b).bytes[r.offset + i];
                            return (
                              <span key={i} className={cn(x !== other && "rounded-sm bg-amber-400/40 text-fg")}>
                                {x.toString(16).toUpperCase().padStart(2, "0")}{" "}
                              </span>
                            );
                          })}
                        </div>
                      ))}
                    </pre>
                  </Panel>
                ))}
              </div>
              <DataTable
                caption="Changed regions"
                csvName="differences.csv"
                rows={cmp.ranges}
                columns={[
                  { label: "From (hex)", value: (r) => `0x${hexOffset(r[0], 1)}`, render: (r) => <span className="font-mono">0x{hexOffset(r[0])}</span> },
                  { label: "To (hex)", value: (r) => `0x${hexOffset(r[1] - 1, 1)}`, render: (r) => <span className="font-mono">0x{hexOffset(r[1] - 1)}</span> },
                  { label: "Bytes", value: (r) => r[1] - r[0], align: "right" },
                ]}
              />
            </>
          )}
        </>
      )}
      {(!a || !b) && <Note>Both files are read on this device and compared byte by byte, so this works for any kind of file: documents, images, builds, backups. For text files, Diff checker shows changes line by line.</Note>}
    </div>
  );
}

export default function FileTools({ tool }: { tool: ToolDef }) {
  switch (tool.slug) {
    case "hex-viewer":
      return <HexViewer />;
    case "file-inspector":
      return <InspectorShell accept="*/*" label="Choose a file" inspect={inspectFile} />;
    case "zip-create":
      return <ZipCreate />;
    case "file-type-detector":
      return <TypeDetector />;
    case "file-size-analyzer":
      return <SizeAnalyzer folders={false} />;
    case "duplicate-files":
      return <DuplicateFiles />;
    case "file-compare":
      return <FileCompare />;
    case "folder-inspector":
      return <SizeAnalyzer folders />;
    default:
      return null;
  }
}

export { extOf };
