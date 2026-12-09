"use client";

/** Timers. Stopwatch first; countdown, Pomodoro and the plain timer reuse this module. */
import { useEffect, useReducer, useRef, useState } from "react";
import { Flag, Pause, Play, RotateCcw } from "lucide-react";
import type { ToolDef } from "@/lib/tools/registry";
import { LiveShell, useWakeLock } from "../shells/LiveShell";
import { CopyButton } from "../shells/parts";
import { cn } from "@/lib/cn";

const KEY = "fo-stopwatch";

/** Running time is stored as a start timestamp, so a reload or a sleeping tab never loses time. */
interface Watch {
  /** Date.now() when started, minus time already counted; null while stopped. */
  startedAt: number | null;
  /** Time counted while stopped. */
  stoppedAt: number;
  /** Total time at each lap press. */
  laps: number[];
}

const IDLE: Watch = { startedAt: null, stoppedAt: 0, laps: [] };
const elapsed = (w: Watch, now: number) => (w.startedAt == null ? w.stoppedAt : now - w.startedAt);

/** 1:02:03.45, 02:03.45 under an hour. */
export function clock(ms: number) {
  const cs = Math.floor(ms / 10) % 100;
  const s = Math.floor(ms / 1000) % 60;
  const m = Math.floor(ms / 60000) % 60;
  const h = Math.floor(ms / 3600000);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${h ? `${h}:${p(m)}` : p(m)}:${p(s)}.${p(cs)}`;
}

function Stopwatch() {
  const [w, setW] = useState<Watch>(IDLE);
  const [, tick] = useReducer((n: number) => n + 1, 0);
  const loaded = useRef(false);
  const running = w.startedAt != null;

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(KEY) ?? "null") as Watch | null;
      if (saved && Array.isArray(saved.laps)) setW(saved);
    } catch {
      /* ignore a damaged saved state */
    }
    loaded.current = true;
  }, []);
  useEffect(() => {
    if (!loaded.current) return;
    try {
      localStorage.setItem(KEY, JSON.stringify(w));
    } catch {
      /* storage unavailable: still works for this visit */
    }
  }, [w]);

  // Redraw every frame while running (the display reads the clock, it doesn't count frames).
  useEffect(() => {
    if (!running) return;
    let f = requestAnimationFrame(function loop() {
      tick();
      f = requestAnimationFrame(loop);
    });
    return () => cancelAnimationFrame(f);
  }, [running]);
  useWakeLock(running);

  const toggle = () => setW((x) => (x.startedAt == null ? { ...x, startedAt: Date.now() - x.stoppedAt } : { ...x, startedAt: null, stoppedAt: Date.now() - x.startedAt }));
  const lap = () => setW((x) => (x.startedAt == null ? x : { ...x, laps: [...x.laps, Date.now() - x.startedAt] }));
  const reset = () => setW(IDLE);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || (e.target as HTMLElement).closest("input, textarea, select, [contenteditable]")) return;
      const k = e.key.toLowerCase();
      // Space on a focused button already clicks it; don't toggle twice.
      if (k === " " && (e.target as HTMLElement).closest("button, a")) return;
      if (k === " ") toggle();
      else if (k === "l") lap();
      else if (k === "r") reset();
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const now = elapsed(w, Date.now());
  const splits = w.laps.map((t, i) => t - (w.laps[i - 1] ?? 0));
  const best = splits.length > 1 ? Math.min(...splits) : -1;
  const worst = splits.length > 1 ? Math.max(...splits) : -1;

  return (
    <LiveShell
      display={
        <div className="text-center">
          <p className="font-mono text-[clamp(3rem,12vw,7.5rem)] font-semibold leading-none tracking-[-0.04em] text-fg tabular-nums" role="timer" aria-label="Elapsed time">
            {clock(now)}
          </p>
          {running && w.laps.length > 0 && <p className="mt-3 font-mono text-[18px] text-fg-muted tabular-nums">Lap {w.laps.length + 1} · {clock(now - w.laps[w.laps.length - 1])}</p>}
        </div>
      }
      controls={
        <>
          <button type="button" onClick={toggle} className="btn btn-primary h-12 min-w-[132px] text-[15px]">
            {running ? <Pause className="h-4 w-4" aria-hidden="true" /> : <Play className="h-4 w-4" aria-hidden="true" />}
            {running ? "Pause" : now ? "Resume" : "Start"}
          </button>
          <button type="button" onClick={lap} disabled={!running} className="btn btn-secondary h-12">
            <Flag className="h-4 w-4" aria-hidden="true" /> Lap
          </button>
          <button type="button" onClick={reset} disabled={!now} className="btn btn-secondary h-12">
            <RotateCcw className="h-4 w-4" aria-hidden="true" /> Reset
          </button>
        </>
      }
      shortcuts={[
        ["Space", "start / pause"],
        ["L", "lap"],
        ["R", "reset"],
      ]}
      side={
        w.laps.length ? (
          <div>
            <ol className="max-h-[420px] divide-y divide-line overflow-y-auto text-[14px] tabular-nums">
              {[...w.laps.keys()].reverse().map((i) => (
                <li key={i} className="grid grid-cols-[3rem_1fr_1fr] gap-2 py-2">
                  <span className="text-fg-subtle">#{i + 1}</span>
                  <span className={cn("font-mono", splits[i] === best && "text-emerald-300", splits[i] === worst && "text-rose-300")}>
                    {clock(splits[i])}
                    {splits[i] === best && <span className="sr-only"> (fastest)</span>}
                    {splits[i] === worst && <span className="sr-only"> (slowest)</span>}
                  </span>
                  <span className="text-right font-mono text-fg-muted">{clock(w.laps[i])}</span>
                </li>
              ))}
            </ol>
            <div className="mt-3">
              <CopyButton label="Copy laps" text={() => w.laps.map((t, i) => `Lap ${i + 1}\t${clock(splits[i])}\t${clock(t)}`).join("\n")} />
            </div>
          </div>
        ) : (
          <p className="text-[13.5px] leading-relaxed text-fg-muted">Press Lap while the stopwatch runs to record split times. The fastest lap shows in green, the slowest in red.</p>
        )
      }
    />
  );
}

const TIMERS: Record<string, () => React.JSX.Element> = {
  stopwatch: Stopwatch,
};

export default function TimerTools({ tool }: { tool: ToolDef }) {
  const T = TIMERS[tool.slug];
  return T ? <T /> : null;
}
