"use client";

/**
 * Layout for live tools (timers, recorders, scanners): a large display that
 * can go full screen, the controls under it, a side list, and the keyboard
 * shortcuts spelled out.
 */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Maximize2, Minimize2 } from "lucide-react";
import { Panel } from "./parts";

export function LiveShell({ display, controls, side, sideTitle = "Laps", shortcuts }: { display: ReactNode; controls: ReactNode; side?: ReactNode; sideTitle?: string; shortcuts?: [string, string][] }) {
  const stage = useRef<HTMLDivElement>(null);
  const [full, setFull] = useState(false);
  useEffect(() => {
    const on = () => setFull(document.fullscreenElement === stage.current);
    document.addEventListener("fullscreenchange", on);
    return () => document.removeEventListener("fullscreenchange", on);
  }, []);
  const toggleFull = () => (document.fullscreenElement ? document.exitFullscreen() : stage.current?.requestFullscreen?.())?.catch(() => {});

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,340px)]">
      <div ref={stage} className="card relative flex min-h-[360px] flex-col items-center justify-center gap-8 px-4 py-10 [&:fullscreen]:rounded-none [&:fullscreen]:bg-app">
        <button type="button" onClick={toggleFull} className="btn btn-ghost btn-sm absolute right-3 top-3" aria-label={full ? "Exit full screen" : "Full screen"}>
          {full ? <Minimize2 className="h-4 w-4" aria-hidden="true" /> : <Maximize2 className="h-4 w-4" aria-hidden="true" />}
        </button>
        {display}
        <div className="flex flex-wrap items-center justify-center gap-2.5">{controls}</div>
        {shortcuts && (
          <p className="text-center text-[12px] text-fg-subtle">
            {shortcuts.map(([k, what], i) => (
              <span key={k}>
                {i > 0 && " · "}
                <kbd className="rounded border border-line-strong px-1.5 py-0.5 font-mono text-[11px] text-fg-muted">{k}</kbd> {what}
              </span>
            ))}
          </p>
        )}
      </div>
      {side && <Panel title={sideTitle}>{side}</Panel>}
    </div>
  );
}

/** Keep the screen awake while `on` (where the browser supports it). */
export function useWakeLock(on: boolean) {
  useEffect(() => {
    if (!on || !("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let cancelled = false;
    const take = () =>
      navigator.wakeLock
        .request("screen")
        .then((l) => {
          if (cancelled) l.release().catch(() => {});
          else lock = l;
        })
        .catch(() => {});
    take();
    // The lock is dropped when the tab is hidden; take it again on return.
    const onVisible = () => document.visibilityState === "visible" && take();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVisible);
      lock?.release().catch(() => {});
    };
  }, [on]);
}
