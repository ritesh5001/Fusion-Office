"use client";

/** Timers. Stopwatch first; countdown, Pomodoro and the plain timer reuse this module. */
import { useEffect, useReducer, useRef, useState } from "react";
import { Flag, Pause, Play, RotateCcw, SkipForward } from "lucide-react";
import type { ToolDef } from "@/lib/tools/registry";
import { LiveShell, useWakeLock } from "../shells/LiveShell";
import { CopyButton } from "../shells/parts";
import { useHashState } from "../shells/hashState";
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

// ── Countdown timers ─────────────────────────────────────────────────────

/** The time after load (null in the static HTML), ticking every `every` ms. */
function useNow(every: number): number | null {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), every);
    return () => clearInterval(id);
  }, [every]);
  return now;
}

/** A short alarm made in the browser (no audio file to load). */
function beep(times = 3) {
  try {
    const C = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new C();
    for (let i = 0; i < times; i++) {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.value = i % 2 ? 660 : 880;
      o.connect(g);
      g.connect(ctx.destination);
      const t = ctx.currentTime + i * 0.4;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.3, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
      o.start(t);
      o.stop(t + 0.32);
    }
    setTimeout(() => ctx.close().catch(() => {}), times * 400 + 300);
  } catch {
    /* no audio: the screen still shows the time is up */
  }
}

/** 0:05:00 → "5:00"; over an hour "1:05:00". Rounds up, so it reads 0:01 until the very end. */
function hms(ms: number) {
  const total = Math.ceil(Math.max(0, ms) / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const p = (n: number) => String(n).padStart(2, "0");
  return h ? `${h}:${p(m)}:${p(s)}` : `${p(m)}:${p(s)}`;
}

/** Counts down to an end time (so a sleeping tab never drifts). */
function useCountdown(initial: number, onDone: () => void) {
  const [st, setSt] = useState<{ endAt: number | null; left: number; total: number }>({ endAt: null, left: initial, total: initial });
  const [, tick] = useReducer((n: number) => n + 1, 0);
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    if (st.endAt == null) return;
    const end = st.endAt;
    const id = setInterval(() => {
      if (Date.now() >= end) {
        setSt((s) => ({ ...s, endAt: null, left: 0 }));
        done.current();
      } else tick();
    }, 200);
    return () => clearInterval(id);
  }, [st.endAt]);
  const running = st.endAt != null;
  return {
    running,
    remaining: running ? Math.max(0, st.endAt! - Date.now()) : st.left,
    total: st.total,
    start: (ms?: number) => setSt((s) => (ms != null ? { endAt: Date.now() + ms, left: ms, total: ms } : s.left > 0 ? { ...s, endAt: Date.now() + s.left } : s)),
    pause: () => setSt((s) => (s.endAt == null ? s : { ...s, endAt: null, left: Math.max(0, s.endAt - Date.now()) })),
    set: (ms: number) => setSt({ endAt: null, left: ms, total: ms }),
  };
}

/** Shows the time left in the tab title while running. */
function useTitle(text: string | null) {
  useEffect(() => {
    if (text == null) return;
    const before = document.title;
    document.title = text;
    return () => {
      document.title = before;
    };
  }, [text]);
}

function useKeys(map: Record<string, () => void>) {
  const ref = useRef(map);
  ref.current = map;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || (e.target as HTMLElement).closest("input, textarea, select, [contenteditable]")) return;
      const k = e.key === " " ? "space" : e.key.toLowerCase();
      if (k === "space" && (e.target as HTMLElement).closest("button, a")) return;
      const f = ref.current[k];
      if (!f) return;
      f();
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
}

function Ring({ fraction, children, tone = "brand" }: { fraction: number; children: React.ReactNode; tone?: "brand" | "accent" }) {
  const r = 46;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative mx-auto aspect-square w-[min(78vw,340px)]">
      <svg viewBox="0 0 100 100" className="absolute inset-0 -rotate-90" aria-hidden="true">
        <circle cx="50" cy="50" r={r} fill="none" strokeWidth="3" className="stroke-line" />
        <circle cx="50" cy="50" r={r} fill="none" strokeWidth="3" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - Math.min(1, Math.max(0, fraction)))} className={cn("transition-[stroke-dashoffset] duration-200", tone === "brand" ? "stroke-brand-400" : "stroke-accent")} />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">{children}</div>
    </div>
  );
}

const TIMER_PRESETS = [1, 3, 5, 10, 15, 25, 30, 45, 60];

function Timer() {
  const [d, setD] = useHashState({ h: 0, m: 5, s: 0 });
  const ms = (d.h * 3600 + d.m * 60 + d.s) * 1000;
  const [ringing, setRinging] = useState(false);
  const t = useCountdown(ms, () => {
    setRinging(true);
    beep(4);
  });
  useWakeLock(t.running);
  useTitle(t.running ? `${hms(t.remaining)} · Timer` : ringing ? "Time's up · Timer" : null);
  // Changing the duration while stopped resets the timer to it.
  useEffect(() => {
    if (!t.running) t.set(ms);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ms]);
  const toggle = () => {
    setRinging(false);
    if (t.running) t.pause();
    else if (t.remaining > 0) t.start();
    else t.start(ms);
  };
  const reset = () => {
    setRinging(false);
    t.set(ms);
  };
  useKeys({ space: toggle, r: reset });
  const field = (k: "h" | "m" | "s", label: string, max: number) => (
    <label className="block text-center">
      <span className="mb-1 block text-[12px] text-fg-muted">{label}</span>
      <input
        type="number"
        min={0}
        max={max}
        value={d[k]}
        disabled={t.running}
        onChange={(e) => setD({ [k]: Math.min(max, Math.max(0, Math.round(Number(e.target.value) || 0))) })}
        className="h-11 w-20 rounded-lg bg-sunken text-center font-mono text-[18px] tabular-nums text-fg ring-1 ring-line-strong outline-none focus:ring-2 focus:ring-brand-500 disabled:opacity-60"
      />
    </label>
  );
  return (
    <LiveShell
      display={
        <Ring fraction={t.total ? t.remaining / t.total : 0}>
          <p className={cn("font-mono text-[clamp(2.75rem,10vw,4.75rem)] font-semibold leading-none tracking-[-0.04em] tabular-nums", ringing ? "animate-pulse text-accent motion-reduce:animate-none" : "text-fg")} role="timer" aria-label="Time left">
            {hms(t.remaining)}
          </p>
          <p className="mt-2 text-[13px] text-fg-muted" aria-live="assertive">
            {ringing ? "Time's up" : t.running ? "Running" : t.remaining < t.total ? "Paused" : "Ready"}
          </p>
        </Ring>
      }
      controls={
        <>
          <button type="button" onClick={toggle} disabled={!ms} className="btn btn-primary h-12 min-w-[132px] text-[15px]">
            {t.running ? <Pause className="h-4 w-4" aria-hidden="true" /> : <Play className="h-4 w-4" aria-hidden="true" />}
            {t.running ? "Pause" : t.remaining > 0 && t.remaining < t.total ? "Resume" : "Start"}
          </button>
          <button type="button" onClick={reset} className="btn btn-secondary h-12">
            <RotateCcw className="h-4 w-4" aria-hidden="true" /> Reset
          </button>
        </>
      }
      shortcuts={[
        ["Space", "start / pause"],
        ["R", "reset"],
      ]}
      sideTitle="Set the time"
      side={
        <div className="space-y-4">
          <div className="flex justify-center gap-2">
            {field("h", "Hours", 99)}
            {field("m", "Minutes", 59)}
            {field("s", "Seconds", 59)}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {TIMER_PRESETS.map((m) => (
              <button key={m} type="button" disabled={t.running} onClick={() => setD({ h: Math.floor(m / 60), m: m % 60, s: 0 })} className="btn btn-ghost btn-sm">
                {m < 60 ? `${m} min` : "1 hour"}
              </button>
            ))}
          </div>
          <p className="text-[12.5px] leading-relaxed text-fg-muted">The alarm plays in this tab, so keep the sound on. The time left shows in the tab title, and the timer keeps time even if the tab sleeps.</p>
        </div>
      }
    />
  );
}

/** "2027-01-01T00:00" in the device's time zone. */
const localInput = (d: Date) => {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
};

function CountdownTo() {
  const [s, set] = useHashState({ to: "2027-01-01T00:00", label: "New Year 2027" });
  const now = useNow(1000);
  const target = Date.parse(s.to);
  const valid = !Number.isNaN(target);
  const diff = now === null || !valid ? null : target - now;
  const past = diff !== null && diff < 0;
  const a = diff === null ? 0 : Math.abs(diff);
  const parts: [number, string][] = [
    [Math.floor(a / 86_400_000), "days"],
    [Math.floor(a / 3_600_000) % 24, "hours"],
    [Math.floor(a / 60_000) % 60, "minutes"],
    [Math.floor(a / 1000) % 60, "seconds"],
  ];
  useTitle(diff !== null ? `${past ? "+" : ""}${parts[0][0]}d ${String(parts[1][0]).padStart(2, "0")}:${String(parts[2][0]).padStart(2, "0")}:${String(parts[3][0]).padStart(2, "0")} · ${s.label || "Countdown"}` : null);
  const preset = (label: string, d: Date) => set({ label, to: localInput(d) });
  return (
    <LiveShell
      display={
        <div className="w-full text-center">
          <p className="text-[15px] font-medium text-fg-muted">{s.label || "Countdown"}</p>
          <p className="mt-1 text-[13px] text-fg-subtle">{past ? "Time since" : "Time left until"} {valid ? new Date(target).toLocaleString("en-IN", { dateStyle: "full", timeStyle: "short" }) : "…"}</p>
          <div className="mx-auto mt-6 grid max-w-[560px] grid-cols-4 gap-2 sm:gap-3" role="timer" aria-label={past ? "Time since" : "Time left"}>
            {parts.map(([n, unit]) => (
              <div key={unit} className="rounded-xl bg-sunken px-1 py-4 ring-1 ring-line">
                <p className="font-mono text-[clamp(1.75rem,7vw,3.5rem)] font-semibold leading-none tabular-nums text-fg">{diff === null ? "–" : unit === "days" ? n.toLocaleString("en-IN") : String(n).padStart(2, "0")}</p>
                <p className="mt-2 text-[12px] text-fg-muted">{unit}</p>
              </div>
            ))}
          </div>
          {diff !== null && (
            <p className="mt-4 text-[13px] text-fg-muted">
              {past ? "Passed" : "That's"} {Math.round(a / 3_600_000).toLocaleString("en-IN")} hours or {Math.round(a / 7 / 86_400_000).toLocaleString("en-IN")} weeks{past ? " ago" : " away"}
            </p>
          )}
        </div>
      }
      controls={
        <CopyButton label="Copy link" text={() => window.location.href} />
      }
      sideTitle="Count down to"
      side={
        <div className="space-y-4">
          <label className="block space-y-1.5">
            <span className="text-[13px] font-medium text-fg">Date and time</span>
            <input type="datetime-local" value={s.to} onChange={(e) => set({ to: e.target.value })} className="h-11 w-full rounded-lg bg-sunken px-3 text-[15px] tabular-nums text-fg ring-1 ring-line-strong outline-none [color-scheme:dark] focus:ring-2 focus:ring-brand-500" />
          </label>
          <label className="block space-y-1.5">
            <span className="text-[13px] font-medium text-fg">Name</span>
            <input type="text" value={s.label} maxLength={60} onChange={(e) => set({ label: e.target.value })} className="h-10 w-full rounded-lg bg-sunken px-3 text-[14px] text-fg ring-1 ring-line-strong outline-none focus:ring-2 focus:ring-brand-500" />
          </label>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => {
                const y = new Date().getFullYear() + 1;
                preset(`New Year ${y}`, new Date(y, 0, 1));
              }}
            >
              New Year
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => {
                const n = new Date();
                const y = n.getMonth() === 11 && n.getDate() >= 25 ? n.getFullYear() + 1 : n.getFullYear();
                preset("Christmas", new Date(y, 11, 25));
              }}
            >
              Christmas
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => {
                const n = new Date();
                const f = new Date(n.getFullYear(), n.getMonth(), n.getDate() + ((5 - n.getDay() + 7) % 7 || (n.getHours() >= 17 ? 7 : 0)), 17, 0);
                preset("The weekend", f);
              }}
            >
              Friday 5 PM
            </button>
          </div>
          <p className="text-[12.5px] leading-relaxed text-fg-muted">The date is in your time zone. Copy the link to share this countdown; it opens with the same date and name.</p>
        </div>
      }
    />
  );
}

type Phase = "focus" | "short" | "long";
const PHASE_LABEL: Record<Phase, string> = { focus: "Focus", short: "Short break", long: "Long break" };

function Pomodoro() {
  const [c, setC] = useHashState({ focus: 25, short: 5, long: 15, every: 4, auto: true as boolean });
  const [phase, setPhase] = useState<Phase>("focus");
  const [done, setDone] = useState(0);
  const minutes = (p: Phase) => Math.max(1, c[p]) * 60_000;
  const next = useRef<() => void>(() => {});
  const t = useCountdown(minutes("focus"), () => next.current());
  next.current = () => {
    beep(phase === "focus" ? 3 : 2);
    const finished = phase === "focus" ? done + 1 : done;
    if (phase === "focus") setDone(finished);
    const p: Phase = phase === "focus" ? (finished % Math.max(1, c.every) === 0 ? "long" : "short") : "focus";
    setPhase(p);
    if (c.auto) t.start(minutes(p));
    else t.set(minutes(p));
  };
  useWakeLock(t.running);
  useTitle(t.running ? `${hms(t.remaining)} · ${PHASE_LABEL[phase]}` : null);
  useEffect(() => {
    if (!t.running && t.remaining === t.total) t.set(minutes(phase));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [c.focus, c.short, c.long]);
  const go = (p: Phase) => {
    setPhase(p);
    t.set(minutes(p));
  };
  const toggle = () => (t.running ? t.pause() : t.remaining > 0 ? t.start() : t.start(minutes(phase)));
  const skip = () => {
    t.pause();
    next.current();
  };
  useKeys({ space: toggle, r: () => go(phase), s: skip });
  const num = (k: "focus" | "short" | "long" | "every", label: string, max: number) => (
    <label className="flex items-center justify-between gap-3 text-[13.5px] text-fg">
      {label}
      <input type="number" min={1} max={max} value={c[k]} onChange={(e) => setC({ [k]: Math.min(max, Math.max(1, Math.round(Number(e.target.value) || 1))) })} className="h-9 w-20 rounded-lg bg-sunken px-2 text-right tabular-nums text-fg ring-1 ring-line-strong outline-none focus:ring-2 focus:ring-brand-500" />
    </label>
  );
  return (
    <LiveShell
      display={
        <div className="w-full text-center">
          <div className="mb-6 flex justify-center gap-1.5" role="group" aria-label="Session">
            {(["focus", "short", "long"] as Phase[]).map((p) => (
              <button key={p} type="button" aria-pressed={phase === p} onClick={() => go(p)} className={cn("rounded-full px-3.5 py-1.5 text-[13px] ring-1", phase === p ? "bg-brand-500/15 font-medium text-brand-300 ring-brand-500" : "text-fg-muted ring-line-strong hover:text-fg")}>
                {PHASE_LABEL[p]}
              </button>
            ))}
          </div>
          <Ring fraction={t.total ? t.remaining / t.total : 0} tone={phase === "focus" ? "brand" : "accent"}>
            <p className="font-mono text-[clamp(2.75rem,10vw,4.75rem)] font-semibold leading-none tracking-[-0.04em] tabular-nums text-fg" role="timer" aria-label={`${PHASE_LABEL[phase]} time left`}>
              {hms(t.remaining)}
            </p>
            <p className="mt-2 text-[13px] text-fg-muted" aria-live="polite">
              {PHASE_LABEL[phase]} · {done} done
            </p>
          </Ring>
        </div>
      }
      controls={
        <>
          <button type="button" onClick={toggle} className="btn btn-primary h-12 min-w-[132px] text-[15px]">
            {t.running ? <Pause className="h-4 w-4" aria-hidden="true" /> : <Play className="h-4 w-4" aria-hidden="true" />}
            {t.running ? "Pause" : t.remaining < t.total ? "Resume" : "Start"}
          </button>
          <button type="button" onClick={skip} className="btn btn-secondary h-12">
            <SkipForward className="h-4 w-4" aria-hidden="true" /> Skip
          </button>
          <button type="button" onClick={() => go(phase)} className="btn btn-secondary h-12">
            <RotateCcw className="h-4 w-4" aria-hidden="true" /> Restart
          </button>
        </>
      }
      shortcuts={[
        ["Space", "start / pause"],
        ["S", "skip"],
        ["R", "restart"],
      ]}
      sideTitle="Settings"
      side={
        <div className="space-y-3">
          {num("focus", "Focus (minutes)", 180)}
          {num("short", "Short break (minutes)", 60)}
          {num("long", "Long break (minutes)", 120)}
          {num("every", "Long break after", 12)}
          <label className="flex cursor-pointer items-center gap-3 text-[13.5px] text-fg">
            <input type="checkbox" checked={c.auto} onChange={(e) => setC({ auto: e.target.checked })} className="h-4 w-4 accent-brand-500" />
            Start the next session automatically
          </label>
          <div className="flex gap-1.5 pt-1">
            {[
              ["25 / 5", { focus: 25, short: 5, long: 15 }],
              ["50 / 10", { focus: 50, short: 10, long: 30 }],
              ["90 / 20", { focus: 90, short: 20, long: 30 }],
            ].map(([l, v]) => (
              <button key={l as string} type="button" className="btn btn-ghost btn-sm" disabled={t.running} onClick={() => setC(v as { focus: number; short: number; long: number })}>
                {l as string}
              </button>
            ))}
          </div>
          <p className="text-[12.5px] leading-relaxed text-fg-muted">The classic rhythm: 25 minutes of focus, a 5-minute break, and a longer break after every fourth round. A chime plays when each session ends.</p>
        </div>
      }
    />
  );
}

const TIMERS: Record<string, () => React.JSX.Element> = {
  stopwatch: Stopwatch,
  timer: Timer,
  "countdown-timer": CountdownTo,
  "pomodoro-timer": Pomodoro,
};

export default function TimerTools({ tool }: { tool: ToolDef }) {
  const T = TIMERS[tool.slug];
  return T ? <T /> : null;
}
