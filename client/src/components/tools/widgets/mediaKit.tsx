"use client";

/**
 * Pieces shared by the audio and video widgets: a drop area that opens media
 * files, a waveform with a selectable range and a playhead, a start/end range
 * editor, and a download card for a result.
 */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Download, FileAudio, Loader2 } from "lucide-react";
import { cn } from "@/lib/cn";
import { formatBytes } from "@/lib/tools/files";
import { parseTime, peaks, timeLabel, type Pcm } from "@/lib/tools/engines/audio";
import { useHandedFiles } from "@/lib/tools/handoff";

export const AUDIO_ACCEPT = "audio/*,video/*,.mp3,.wav,.m4a,.aac,.ogg,.oga,.opus,.flac,.weba,.webm,.mp4,.mov,.mkv,.aif,.aiff";
export const VIDEO_ACCEPT = "video/*,.mp4,.m4v,.mov,.webm,.mkv,.ogv,.ts,.mts";

/** A drop area plus "Open" button; calls back with the chosen files. */
export function MediaDrop({ accept, multiple = false, onFiles, label, hint, compact = false, icon }: { accept: string; multiple?: boolean; onFiles: (files: File[]) => void; label: string; hint?: string; compact?: boolean; icon?: ReactNode }) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  // A compact area (often "add more") lets a main one on the page go first.
  useHandedFiles(multiple, onFiles, compact);
  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        const files = [...e.dataTransfer.files];
        if (files.length) onFiles(multiple ? files : files.slice(0, 1));
      }}
      className={cn(
        "flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed text-center transition-colors",
        compact ? "px-4 py-4" : "px-6 py-12",
        over ? "border-brand-400 bg-brand-500/10" : "border-line-strong bg-sunken",
      )}
    >
      {!compact && (icon ?? <FileAudio className="h-9 w-9 text-fg-subtle" aria-hidden="true" />)}
      <button type="button" className={cn("btn", compact ? "btn-secondary btn-sm" : "btn-primary")} onClick={() => input.current?.click()}>
        {label}
      </button>
      {hint && <p className="max-w-[46ch] text-[12.5px] leading-relaxed text-fg-muted">{hint}</p>}
      <input
        ref={input}
        type="file"
        accept={accept}
        multiple={multiple}
        className="sr-only"
        tabIndex={-1}
        onChange={(e) => {
          const files = [...(e.target.files ?? [])];
          e.target.value = "";
          if (files.length) onFiles(files);
        }}
      />
    </div>
  );
}

export function Working({ label }: { label: string }) {
  return (
    <p className="flex items-center gap-2 text-[13.5px] text-fg-muted" role="status">
      <Loader2 className="h-4 w-4 animate-spin text-brand-300" aria-hidden="true" /> {label}
    </p>
  );
}

export function ErrorNote({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-[13px] text-red-200">
      {children}
    </p>
  );
}

export function Note({ children }: { children: ReactNode }) {
  return <p className="text-[12.5px] leading-relaxed text-fg-muted">{children}</p>;
}

/** A progress bar (0…1). */
export function Progress({ value, label }: { value: number; label: string }) {
  return (
    <div className="space-y-1.5" role="status">
      <div className="flex justify-between text-[12.5px] text-fg-muted">
        <span>{label}</span>
        <span className="tabular-nums">{Math.round(value * 100)}%</span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-sunken ring-1 ring-line">
        <div className="h-full rounded-full bg-brand-400 transition-[width]" style={{ width: `${Math.max(2, value * 100)}%` }} />
      </div>
    </div>
  );
}

export type Range = [number, number];

/**
 * Waveform of a clip. Drag to select a range, click to set the playhead.
 * `regions` are shaded (detected silences), `position` draws the playhead.
 */
export function Waveform({
  pcm,
  height = 150,
  selection,
  onSelect,
  onSeek,
  position,
  regions,
  color = "#8f7bff",
}: {
  pcm: Pcm;
  height?: number;
  selection?: Range | null;
  onSelect?: (r: Range | null) => void;
  onSeek?: (t: number) => void;
  position?: number | null;
  regions?: Range[];
  color?: string;
}) {
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [width, setWidth] = useState(0);
  const total = (pcm.channels[0]?.length ?? 0) / pcm.sampleRate;
  const drag = useRef<{ from: number; moved: boolean } | null>(null);

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(Math.round(e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const c = canvas.current;
    if (!c || !width) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    c.width = width * dpr;
    c.height = height * dpr;
    const ctx = c.getContext("2d")!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);
    const lanes = Math.min(2, pcm.channels.length);
    const laneH = height / lanes;
    for (let k = 0; k < lanes; k++) {
      const { min, max } = peaks(pcm.channels[k], width);
      const mid = laneH * k + laneH / 2;
      ctx.fillStyle = "rgba(255,255,255,0.06)";
      ctx.fillRect(0, Math.round(mid), width, 1);
      ctx.fillStyle = color;
      for (let x = 0; x < width; x++) {
        const top = mid - max[x] * (laneH / 2 - 2);
        const bottom = mid - min[x] * (laneH / 2 - 2);
        ctx.fillRect(x, top, 1, Math.max(1, bottom - top));
      }
    }
  }, [pcm, width, height, color]);

  const timeAt = (clientX: number) => {
    const r = wrap.current!.getBoundingClientRect();
    return Math.max(0, Math.min(total, ((clientX - r.left) / r.width) * total));
  };
  const pct = (t: number) => `${(t / (total || 1)) * 100}%`;
  const interactive = !!(onSelect || onSeek);

  return (
    <div className="space-y-1">
      <div
        ref={wrap}
        className={cn("relative w-full select-none overflow-hidden rounded-lg bg-sunken ring-1 ring-line", interactive && "cursor-crosshair touch-none")}
        style={{ height }}
        onPointerDown={(e) => {
          if (!interactive) return;
          (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
          drag.current = { from: timeAt(e.clientX), moved: false };
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d || !onSelect) return;
          const t = timeAt(e.clientX);
          if (Math.abs(t - d.from) > total / 400) {
            d.moved = true;
            onSelect([Math.min(d.from, t), Math.max(d.from, t)]);
          }
        }}
        onPointerUp={(e) => {
          const d = drag.current;
          drag.current = null;
          if (d && !d.moved) onSeek?.(timeAt(e.clientX));
        }}
        role={interactive ? "slider" : "img"}
        aria-label={interactive ? "Waveform: drag to select a part, click to move the playhead" : "Waveform"}
        aria-valuemin={interactive ? 0 : undefined}
        aria-valuemax={interactive ? Math.round(total) : undefined}
        aria-valuenow={interactive ? Math.round(position ?? 0) : undefined}
        tabIndex={interactive ? 0 : undefined}
      >
        <canvas ref={canvas} className="absolute inset-0 h-full w-full" aria-hidden="true" />
        {regions?.map(([a, b], i) => (
          <div key={i} className="absolute inset-y-0 bg-amber-400/20 ring-1 ring-inset ring-amber-300/40" style={{ left: pct(a), width: pct(b - a) }} aria-hidden="true" />
        ))}
        {selection && (
          <div className="absolute inset-y-0 border-x-2 border-brand-300 bg-brand-400/20" style={{ left: pct(selection[0]), width: pct(selection[1] - selection[0]) }} aria-hidden="true" />
        )}
        {position != null && <div className="absolute inset-y-0 w-px bg-white shadow-[0_0_4px_rgba(255,255,255,0.8)]" style={{ left: pct(position) }} aria-hidden="true" />}
      </div>
      <div className="flex justify-between font-mono text-[11px] text-fg-subtle tabular-nums">
        <span>0:00</span>
        {selection ? (
          <span className="text-brand-300">
            {timeLabel(selection[0], true)} – {timeLabel(selection[1], true)} ({(selection[1] - selection[0]).toFixed(2)} s)
          </span>
        ) : (
          position != null && position > 0 && <span>{timeLabel(position, true)}</span>
        )}
        <span>{timeLabel(total, true)}</span>
      </div>
    </div>
  );
}

/** Start and end fields (typed as 1:23.5 or seconds), kept in step with a selection. */
export function RangeFields({ value, total, onChange }: { value: Range; total: number; onChange: (r: Range) => void }) {
  const [a, setA] = useState(timeLabel(value[0], true));
  const [b, setB] = useState(timeLabel(value[1], true));
  useEffect(() => setA(timeLabel(value[0], true)), [value]);
  useEffect(() => setB(timeLabel(value[1], true)), [value]);
  const commit = (sa: string, sb: string) => {
    const s = parseTime(sa), e = parseTime(sb);
    if (Number.isFinite(s) && Number.isFinite(e) && e > s) onChange([Math.max(0, s), Math.min(total, e)]);
  };
  const field = (label: string, v: string, set: (v: string) => void, other: () => [string, string]) => (
    <label className="block">
      <span className="text-[13px] font-medium text-fg">{label}</span>
      <input
        value={v}
        onChange={(e) => set(e.target.value)}
        onBlur={() => commit(...other())}
        onKeyDown={(e) => e.key === "Enter" && commit(...other())}
        inputMode="decimal"
        className="mt-1.5 h-10 w-full rounded-lg bg-sunken px-3 font-mono text-[14px] text-fg outline-none ring-1 ring-line-strong focus:ring-2 focus:ring-brand-500"
        aria-describedby="range-hint"
      />
    </label>
  );
  return (
    <div>
      <div className="grid grid-cols-2 gap-2.5">
        {field("Start", a, setA, () => [a, b])}
        {field("End", b, setB, () => [a, b])}
      </div>
      <p id="range-hint" className="mt-1.5 text-[12px] text-fg-subtle">
        Type 1:23.5 or 83.5, or drag on the waveform.
      </p>
    </div>
  );
}

/** A finished file: name, size, and a download button. */
export function ResultFile({ name, bytes, type, extra }: { name: string; bytes: Uint8Array; type: string; extra?: ReactNode }) {
  const save = () => {
    const url = URL.createObjectURL(new Blob([bytes as Uint8Array<ArrayBuffer>], { type }));
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  };
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-accent/30 bg-accent/[0.06] px-4 py-3">
      <div className="min-w-0">
        <p className="truncate text-[14px] font-medium text-fg">{name}</p>
        <p className="text-[12.5px] text-fg-muted">
          {formatBytes(bytes.length)}
          {extra && <> · {extra}</>}
        </p>
      </div>
      <button type="button" className="btn btn-primary" onClick={save}>
        <Download className="h-4 w-4" aria-hidden="true" /> Download
      </button>
    </div>
  );
}

/** Calls `fn` on every animation frame while `on`. */
export function useFrame(on: boolean, fn: () => void) {
  const ref = useRef(fn);
  ref.current = fn;
  useEffect(() => {
    if (!on) return;
    let id = 0;
    const tick = () => {
      ref.current();
      id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [on]);
}

/** Lets the browser paint (a spinner) before a long synchronous job. */
export const nextPaint = () => new Promise<void>((r) => requestAnimationFrame(() => setTimeout(r, 0)));
