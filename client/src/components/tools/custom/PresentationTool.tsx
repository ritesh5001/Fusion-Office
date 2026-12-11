"use client";

/**
 * Show a PDF as full-screen slides: arrow keys, clicks and swipes move
 * between pages, B blanks the screen, and the presenter strip shows the next
 * slide and a timer. Pages render with pdf.js on this device.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Expand, Minimize, RotateCcw, Timer } from "lucide-react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { Dropzone } from "../Dropzone";
import { cn } from "@/lib/cn";

const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

/** Render one page to fit a box, at the screen's pixel density. */
async function renderFit(doc: PDFDocumentProxy, index: number, canvas: HTMLCanvasElement, box: { w: number; h: number }) {
  const page = await doc.getPage(index + 1);
  const base = page.getViewport({ scale: 1 });
  const scale = Math.min(box.w / base.width, box.h / base.height);
  const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
  const vp = page.getViewport({ scale: scale * dpr });
  canvas.width = Math.floor(vp.width);
  canvas.height = Math.floor(vp.height);
  canvas.style.width = `${Math.floor(vp.width / dpr)}px`;
  canvas.style.height = `${Math.floor(vp.height / dpr)}px`;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvasContext: ctx, viewport: vp }).promise;
}

export function PresentationTool() {
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null);
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [index, setIndex] = useState(0);
  const [full, setFull] = useState(false);
  const [blank, setBlank] = useState<"" | "black" | "white">("");
  const [presenter, setPresenter] = useState(true);
  const [started, setStarted] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const stage = useRef<HTMLDivElement>(null);
  const main = useRef<HTMLCanvasElement>(null);
  const next = useRef<HTMLCanvasElement>(null);
  const touch = useRef<number | null>(null);
  const count = doc?.numPages ?? 0;

  const open = async ([file]: File[]) => {
    if (!file) return;
    setError(null);
    try {
      const { openPdf } = await import("@/lib/tools/pdfjs");
      const d = await openPdf(new Uint8Array(await file.arrayBuffer()));
      await doc?.destroy();
      setDoc(d);
      setName(file.name);
      setIndex(0);
      setStarted(null);
    } catch (e) {
      setError(/password/i.test((e as Error).message) ? "This PDF needs a password. Unlock it first with Unlock PDF." : "This file couldn't be opened as a PDF.");
    }
  };

  const go = useCallback((i: number) => setIndex(Math.max(0, Math.min(count - 1, Number.isFinite(i) ? i : 0))), [count]);
  const step = useCallback((d: number) => setIndex((cur) => Math.max(0, Math.min(count - 1, cur + d))), [count]);

  // Draw the current (and next) slide whenever the page or the space changes.
  useEffect(() => {
    if (!doc || !stage.current || !main.current) return;
    let cancelled = false;
    const draw = async () => {
      const el = stage.current!;
      const box = { w: el.clientWidth - 16, h: el.clientHeight - 16 };
      if (cancelled || box.w < 50 || box.h < 50) return;
      await renderFit(doc, index, main.current!, box).catch(() => undefined);
      if (next.current && index + 1 < doc.numPages) await renderFit(doc, index + 1, next.current, { w: 220, h: 140 }).catch(() => undefined);
    };
    draw();
    const ro = new ResizeObserver(() => draw());
    ro.observe(stage.current);
    return () => {
      cancelled = true;
      ro.disconnect();
    };
  }, [doc, index, full, presenter]);

  // Keyboard: arrows, space, page keys, Home/End, B/W to blank, F for full screen.
  useEffect(() => {
    if (!doc) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest("input, textarea, select")) return;
      if (["ArrowRight", "ArrowDown", "PageDown", " ", "Enter", "n"].includes(e.key)) {
        e.preventDefault();
        setBlank("");
        step(1);
        setStarted((s) => s ?? Date.now());
      } else if (["ArrowLeft", "ArrowUp", "PageUp", "Backspace", "p"].includes(e.key)) {
        e.preventDefault();
        setBlank("");
        step(-1);
      } else if (e.key === "Home") go(0);
      else if (e.key === "End") go(count - 1);
      else if (e.key === "b" || e.key === ".") setBlank((b) => (b === "black" ? "" : "black"));
      else if (e.key === "w" || e.key === ",") setBlank((b) => (b === "white" ? "" : "white"));
      else if (e.key === "f") toggleFull();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc, count, step, go]);

  useEffect(() => {
    const onChange = () => setFull(document.fullscreenElement === stage.current);
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  useEffect(() => {
    if (started === null) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [started]);

  useEffect(() => () => void doc?.destroy(), [doc]);

  const toggleFull = () => {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => undefined);
    else stage.current?.requestFullscreen?.().catch(() => undefined);
  };

  if (!doc)
    return (
      <div className="space-y-3">
        <Dropzone accept="application/pdf,.pdf" multiple={false} onFiles={open} label="Choose a PDF to present" />
        {error && (
          <p role="alert" className="text-[13px] text-red-300">
            {error}
          </p>
        )}
        <p className="text-[13px] leading-relaxed text-fg-muted">Slides exported from PowerPoint, Keynote, Google Slides or Canva as PDF work best. The file stays on this device.</p>
      </div>
    );

  const elapsed = started ? (now - started) / 1000 : 0;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <p className="min-w-0 flex-1 truncate text-[14px] font-semibold text-fg">{name}</p>
        <button type="button" className="btn btn-secondary btn-sm" onClick={() => setPresenter((p) => !p)} aria-pressed={presenter}>
          Presenter view
        </button>
        <button type="button" className="btn btn-primary btn-sm" onClick={toggleFull}>
          <Expand className="h-3.5 w-3.5" aria-hidden="true" /> Present full screen
        </button>
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          onClick={() => {
            doc.destroy();
            setDoc(null);
          }}
        >
          Close
        </button>
      </div>

      <div
        ref={stage}
        className={cn("relative flex select-none items-center justify-center overflow-hidden bg-black", full ? "h-screen w-screen" : "h-[min(70vh,640px)] rounded-2xl ring-1 ring-line")}
        onClick={(e) => {
          if ((e.target as HTMLElement).closest("button")) return;
          const r = (e.currentTarget as HTMLDivElement).getBoundingClientRect();
          setBlank("");
          step(e.clientX - r.left < r.width / 3 ? -1 : 1);
          setStarted((s) => s ?? Date.now());
        }}
        onTouchStart={(e) => (touch.current = e.touches[0].clientX)}
        onTouchEnd={(e) => {
          if (touch.current === null) return;
          const dx = e.changedTouches[0].clientX - touch.current;
          if (Math.abs(dx) > 40) step(dx < 0 ? 1 : -1);
          touch.current = null;
        }}
        role="region"
        aria-label={`Slide ${index + 1} of ${count}`}
        aria-roledescription="slide show"
      >
        <canvas ref={main} className="max-h-full max-w-full shadow-2xl" />
        {blank && <div className={cn("absolute inset-0", blank === "black" ? "bg-black" : "bg-white")} aria-label="Screen blanked" />}

        {full && (
          <>
            <button type="button" onClick={() => step(-1)} className="absolute left-3 top-1/2 -translate-y-1/2 rounded-full bg-black/40 p-2 text-white opacity-0 transition hover:opacity-100 focus:opacity-100" aria-label="Previous slide">
              <ChevronLeft className="h-6 w-6" />
            </button>
            <button type="button" onClick={() => step(1)} className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full bg-black/40 p-2 text-white opacity-0 transition hover:opacity-100 focus:opacity-100" aria-label="Next slide">
              <ChevronRight className="h-6 w-6" />
            </button>
            <button type="button" onClick={toggleFull} className="absolute right-3 top-3 rounded-full bg-black/40 p-2 text-white opacity-0 transition hover:opacity-100 focus:opacity-100" aria-label="Exit full screen">
              <Minimize className="h-5 w-5" />
            </button>
          </>
        )}
        <div className="pointer-events-none absolute bottom-0 left-0 h-1 bg-brand-500/80 transition-all" style={{ width: `${((index + 1) / count) * 100}%` }} aria-hidden="true" />
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-1">
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => step(-1)} disabled={index === 0} aria-label="Previous slide">
            <ChevronLeft className="h-4 w-4" />
          </button>
          <label className="flex items-center gap-1.5 text-[13px] text-fg-muted">
            <input
              type="number"
              min={1}
              max={count}
              value={index + 1}
              onChange={(e) => go(Number(e.target.value) - 1)}
              className="h-8 w-16 rounded-lg bg-sunken px-2 text-center text-[13px] text-fg ring-1 ring-line-strong"
              aria-label="Slide number"
            />
            of {count}
          </label>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => step(1)} disabled={index >= count - 1} aria-label="Next slide">
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
        <div className="flex items-center gap-2 text-[13px] text-fg-muted">
          <Timer className="h-4 w-4" aria-hidden="true" />
          <span className="tabular-nums text-fg">{fmt(elapsed)}</span>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setStarted(Date.now())} aria-label="Restart the timer">
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>
        <p className="ml-auto text-[12px] text-fg-subtle">← → or click to move · B black screen · W white · F full screen</p>
      </div>

      {presenter && (
        <div className="flex items-start gap-4 rounded-2xl bg-surface p-4 ring-1 ring-line">
          <div>
            <p className="mb-1.5 text-[12px] font-medium uppercase tracking-wide text-fg-subtle">Next</p>
            {index + 1 < count ? <canvas ref={next} className="rounded ring-1 ring-line" /> : <p className="text-[13px] text-fg-muted">End of the slides.</p>}
          </div>
          <div className="text-[13px] leading-relaxed text-fg-muted">
            <p>
              Slide <span className="font-semibold text-fg">{index + 1}</span> of {count}
              {elapsed > 0 && count > 1 ? ` · about ${fmt((elapsed / Math.max(1, index + 1)) * (count - index - 1))} to go at this pace` : ""}
            </p>
            <p className="mt-1">Tip: on a second screen, drag this browser window to the projector and press F.</p>
          </div>
        </div>
      )}
    </div>
  );
}
