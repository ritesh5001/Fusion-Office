"use client";

import { memo, useEffect, useRef, useState } from "react";
import {
  ActiveSelection,
  Canvas,
  FabricObject,
  Group,
  Path,
  PencilBrush,
  Rect as FRect,
  Textbox,
  type TPointerEventInfo,
  type TPointerEvent,
} from "fabric";
import { useEditor } from "@/lib/editor/store";
import { viewSize, totalRotation, type CharStyle, type EditorObject, type EditorPage, type Rect, type ToolId } from "@/lib/editor/types";
import { renderPage } from "@/lib/pdf/renderer";
import { getTextLines, textRectsBetween, type TextLine } from "@/lib/pdf/text";
import { sampleTextColors } from "@/lib/pdf/colors";
import { createLine, createShape, createText, newId } from "@/lib/editor/objects";
import { findById, fitLineWidth, pathToLocalD, readFabricObject, syncCanvas, type Tagged } from "@/lib/editor/fabricAdapter";
import { setLiveText } from "@/lib/editor/liveText";
import { linePath } from "@/lib/pdf/geometry";
import { coarsePointer, pinch, primeKeyboard } from "@/lib/editor/touch";
import { eraseLines, eraseObject, isTaken, lineAt, lineCover, linesIn } from "@/lib/editor/erase";

const DRAG_TOOLS: ToolId[] = ["rect", "ellipse", "triangle", "line", "arrow", "redact", "whiteout", "highlight", "underline", "strikeout"];
const MARKUP_TOOLS: ToolId[] = ["highlight", "underline", "strikeout"];

const hexA = (hex: string, a: number) => {
  const h = hex.replace("#", "");
  const n = parseInt(h.length === 3 ? h.split("").map((c) => c + c).join("") : h, 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
};

interface Props {
  page: EditorPage;
  index: number;
  zoom: number;
}

/** A page slot. Heavy content (PDF raster + Fabric canvas) mounts only near the viewport. */
export const PageView = memo(function PageView({ page, index, zoom }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(index < 3);
  const view = viewSize(page);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([entry]) => setNear(entry.isIntersecting), { rootMargin: "1200px 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <div className="flex flex-col items-center gap-2">
      <div
        ref={ref}
        data-page-id={page.id}
        className="paper relative shadow-[0_0_0_1px_rgb(255_255_255/0.04),0_12px_32px_-12px_rgb(0_0_0/0.8)]"
        style={{ width: view.width * zoom, height: view.height * zoom }}
      >
        {near && <PageSurface page={page} zoom={zoom} />}
      </div>
      <div className="text-[11px] tabular-nums text-fg-muted">{index + 1}</div>
    </div>
  );
});

function PageSurface({ page, zoom }: { page: EditorPage; zoom: number }) {
  const pdfCanvasRef = useRef<HTMLCanvasElement>(null);
  const hostRef = useRef<HTMLDivElement>(null);
  const fabricRef = useRef<Canvas | null>(null);
  const pageRef = useRef(page);
  pageRef.current = page;
  const view = viewSize(page);
  const rotation = totalRotation(page);
  const sourceKey = page.source.kind === "pdf" ? `${page.source.sourceId}:${page.source.pageIndex}` : "blank";

  // ── PDF raster (debounced on zoom so pinch/ctrl-wheel stays smooth) ──
  const firstRender = useRef(true);
  useEffect(() => {
    const canvas = pdfCanvasRef.current;
    if (!canvas) return;
    let handle: ReturnType<typeof renderPage> | null = null;
    const run = () => {
      handle = renderPage(pageRef.current, canvas, zoom);
      handle.promise.catch((err) => console.error("[render]", err));
    };
    const delay = firstRender.current ? 0 : 140;
    firstRender.current = false;
    const t = setTimeout(run, delay);
    return () => {
      clearTimeout(t);
      handle?.cancel();
    };
  }, [sourceKey, rotation, zoom, page.width, page.height]);

  // ── Fabric canvas lifecycle ──
  useEffect(() => {
    const host = hostRef.current!;
    const el = document.createElement("canvas");
    host.appendChild(el);
    const { width, height } = viewSize(pageRef.current);
    const z = useEditor.getState().zoom;
    const canvas = new Canvas(el, {
      width: width * z,
      height: height * z,
      preserveObjectStacking: true,
      selectionColor: "rgba(47,84,235,0.08)",
      selectionBorderColor: "#2f54eb",
      selectionLineWidth: 1,
      enableRetinaScaling: true,
      targetFindTolerance: 4,
    });
    canvas.setZoom(z);
    fabricRef.current = canvas;
    const cleanup = attachInteractions(canvas, () => pageRef.current);
    syncCanvas(canvas, () => pageRef.current, afterSync);
    // A second finger turns a move into a pinch: put the object back where it was.
    const stopPinch = pinch.onStart(() => {
      const t = (canvas as unknown as { _currentTransform: { target: FabricObject; original: Record<string, unknown> } | null })._currentTransform;
      if (!t) return;
      t.target.set(t.original);
      t.target.setCoords();
      (canvas as unknown as { _currentTransform: null })._currentTransform = null;
      canvas.requestRenderAll();
    });
    return () => {
      stopPinch();
      cleanup();
      fabricRef.current = null;
      canvas.dispose().catch(() => {});
      host.innerHTML = "";
    };
  }, []);

  // ── Zoom / page size ──
  useEffect(() => {
    const canvas = fabricRef.current;
    if (!canvas) return;
    canvas.setDimensions({ width: view.width * zoom, height: view.height * zoom });
    canvas.setZoom(zoom);
    canvas.requestRenderAll();
  }, [zoom, view.width, view.height]);

  // ── Model → canvas ──
  useEffect(() => {
    const canvas = fabricRef.current;
    if (canvas) syncCanvas(canvas, () => pageRef.current, afterSync);
  }, [page.objects]);

  // ── Tool + selection → canvas ──
  const tool = useEditor((s) => s.tool);
  const toolOptions = useEditor((s) => s.toolOptions);
  const selection = useEditor((s) => s.selection);
  useEffect(() => {
    const canvas = fabricRef.current;
    if (canvas) applyTool(canvas);
  }, [tool, toolOptions]);
  useEffect(() => {
    const canvas = fabricRef.current;
    if (canvas) applySelection(canvas, pageRef.current.id);
  }, [selection]);

  const hits = useEditor((s) => s.searchHits);
  const activeHit = useEditor((s) => s.activeHit);
  const pageHits = hits.map((h, i) => ({ h, i })).filter(({ h }) => h.pageId === page.id);

  return (
    <>
      <canvas ref={pdfCanvasRef} className="pointer-events-none absolute inset-0 h-full w-full" />
      <CoverLayer page={page} zoom={zoom} />
      <div ref={hostRef} className="page-host absolute inset-0" />
      <PdfSelectionLayer pageId={page.id} zoom={zoom} />
      {tool === "edittext" && <TextLinesLayer page={page} zoom={zoom} />}
      {pageHits.length > 0 && (
        <div className="pointer-events-none absolute inset-0">
          {pageHits.flatMap(({ h, i }) =>
            h.rects.map((r, j) => (
              <div
                key={`${i}-${j}`}
                className={
                  i === activeHit
                    ? "search-hit-active absolute rounded-[2px] bg-orange-400/45 ring-2 ring-orange-500"
                    : "absolute rounded-[2px] bg-yellow-300/45"
                }
                style={{ left: r.x * zoom, top: r.y * zoom, width: r.w * zoom, height: r.h * zoom }}
              />
            )),
          )}
        </div>
      )}
    </>
  );
}

// ─── Canvas configuration helpers ──────────────────────────────────────

function afterSync(canvas: Canvas) {
  applyTool(canvas);
  const st = useEditor.getState();
  if (st.pendingEditId) {
    const fo = findById(canvas, st.pendingEditId);
    if (fo instanceof Textbox) {
      st.setPendingEdit(null);
      canvas.setActiveObject(fo);
      // Set the caret before entering editing: that is when Fabric copies it to the
      // hidden textarea that receives the typing (otherwise keys land at the start).
      fo.selectionStart = fo.text ? fo.text.length : 0;
      fo.selectionEnd = fo.text.length;
      fo.enterEditing();
      canvas.requestRenderAll();
      return;
    }
  }
  const pageId = (canvas as Canvas & { __pageId?: string }).__pageId;
  if (pageId) applySelection(canvas, pageId);
}

let suppressSelectionEvents = false;

function applySelection(canvas: Canvas, pageId: string) {
  const sel = useEditor.getState().selection;
  const active = canvas.getActiveObject();
  if (active instanceof Textbox && active.isEditing) return;
  const current = (canvas.getActiveObjects() as Tagged[]).map((o) => o.editorId).sort().join(",");
  const wanted = sel?.pageId === pageId ? [...sel.ids].sort().join(",") : "";
  if (current === wanted) return;
  suppressSelectionEvents = true;
  try {
    canvas.discardActiveObject();
    if (sel?.pageId === pageId) {
      const objs = sel.ids.map((id) => findById(canvas, id)).filter((o): o is Tagged => !!o && o.selectable !== false);
      if (objs.length === 1) canvas.setActiveObject(objs[0]);
      else if (objs.length > 1) canvas.setActiveObject(new ActiveSelection(objs, { canvas }));
    }
  } finally {
    suppressSelectionEvents = false;
  }
  canvas.requestRenderAll();
}

function applyTool(canvas: Canvas) {
  const { tool, toolOptions: o } = useEditor.getState();
  const areaEraser = tool === "eraser" && o.eraserMode === "area";
  const objectEraser = tool === "eraser" && !areaEraser;
  const drawing = tool === "draw" || tool === "highlighter" || areaEraser;
  canvas.isDrawingMode = drawing;
  if (drawing) {
    const brush = new PencilBrush(canvas);
    // The Area eraser rubs out in white while dragging; the stroke it leaves takes the page's own background colour.
    brush.color = areaEraser ? "#ffffff" : tool === "draw" ? o.penColor : hexA(o.highlighterColor, 0.35);
    brush.width = areaEraser ? o.eraserWidth : tool === "draw" ? o.penWidth : o.highlighterWidth;
    brush.strokeLineCap = tool === "highlighter" ? "square" : "round";
    brush.decimate = areaEraser ? 0.4 : 0.8;
    canvas.freeDrawingBrush = brush;
  }
  const select = tool === "select";
  // Both text tools let you click an existing text box to type in it.
  const textTool = tool === "text" || tool === "edittext";
  // On touch screens one finger scrolls the document with Select (and Edit
  // text); a selected object still moves when dragged. Other tools take the
  // finger, and two fingers scroll and zoom (see Viewport).
  const scroll = select || tool === "edittext";
  canvas.allowTouchScrolling = scroll;
  canvas.upperCanvasEl.style.touchAction = scroll ? "pan-x pan-y" : "none";
  canvas.selection = select && !coarsePointer();
  canvas.skipTargetFind = !(select || objectEraser || textTool);
  canvas.defaultCursor = select || tool === "edittext" ? "default" : tool === "text" ? "text" : objectEraser ? "cell" : "crosshair";
  for (const obj of canvas.getObjects() as Tagged[]) {
    const isText = obj.__model?.type === "text";
    // Locked or hidden layers ignore the pointer whatever the tool; erased text is only a placeholder.
    const frozen = !!(obj.__model?.locked || obj.__model?.hidden) || obj.__model?.type === "erase";
    obj.selectable = select && !frozen;
    obj.evented = !frozen && (select || objectEraser || (textTool && isText));
    obj.hoverCursor = select ? "move" : objectEraser ? "pointer" : textTool ? "text" : "crosshair";
  }
  if (!select) {
    const active = canvas.getActiveObject();
    if (!(active instanceof Textbox && active.isEditing)) canvas.discardActiveObject();
  }
  canvas.requestRenderAll();
}

// ─── Pointer interactions ──────────────────────────────────────────────

function attachInteractions(canvas: Canvas, getPage: () => EditorPage) {
  (canvas as Canvas & { __pageId?: string }).__pageId = getPage().id;
  const st = () => useEditor.getState();
  let drag: { tool: ToolId; start: { x: number; y: number }; preview?: FabricObject; token: number } | null = null;
  // Whole eraser: what this drag has taken so far (objects at once, PDF lines on release).
  let erasing: { ids: Set<string>; lines: TextLine[]; previews: FabricObject[]; last: { x: number; y: number } } | null = null;
  // Select tool: where a press on the bare page began, to pick the PDF's own text.
  let picking: { start: { x: number; y: number }; shift: boolean } | null = null;
  // The page's own text lines, loaded on first use.
  let lines: TextLine[] = [];
  let linesFor = "";
  let linesReady: Promise<TextLine[]> = Promise.resolve(lines);
  const loadLines = () => {
    const page = getPage();
    const key = `${JSON.stringify(page.source)}:${totalRotation(page)}`;
    if (key !== linesFor) {
      linesFor = key;
      linesReady = getTextLines(page).then(
        (l) => (lines = l),
        () => (lines = []),
      );
    }
    return linesReady;
  };
  let markupToken = 0;
  // When text editing last ended; a click that ends an edit shouldn't also start a new box.
  let lastEditExit = 0;
  // When the current press began, to tell whether a pinch interrupted it.
  let downAt = 0;

  const point = (opt: TPointerEventInfo<TPointerEvent>) => {
    const p = (opt as unknown as { scenePoint?: { x: number; y: number } }).scenePoint ?? canvas.getScenePoint(opt.e);
    const { width, height } = viewSize(getPage());
    return { x: Math.min(Math.max(p.x, 0), width), y: Math.min(Math.max(p.y, 0), height) };
  };

  // Whole eraser at a point: an object added in the editor goes at once; a
  // line of the PDF's own text is marked and erased when the finger lifts.
  const eraseAt = (p: { x: number; y: number }, target: FabricObject | undefined) => {
    if (!erasing) return;
    const t = target as Tagged | undefined;
    if (t?.editorId && t.__model && t.evented !== false) {
      if (!erasing.ids.has(t.editorId)) {
        erasing.ids.add(t.editorId);
        eraseObject(getPage().id, t.__model);
      }
      return;
    }
    // Check along the move too, so a quick swipe doesn't skip lines.
    const from = erasing.last;
    const steps = Math.max(1, Math.ceil(Math.hypot(p.x - from.x, p.y - from.y) / 3));
    for (let i = 1; i <= steps; i++) {
      const q = { x: from.x + ((p.x - from.x) * i) / steps, y: from.y + ((p.y - from.y) * i) / steps };
      const line = lineAt(lines, q.x, q.y);
      if (!line || erasing.lines.includes(line) || isTaken(getPage(), line)) continue;
      erasing.lines.push(line);
      const r = lineCover(line);
      const mark = new FRect({ left: r.x, top: r.y, width: r.w, height: r.h, fill: "rgba(239,68,68,0.22)", stroke: "#ef4444", strokeWidth: 1, strokeDashArray: [3, 2], strokeUniform: true, selectable: false, evented: false });
      erasing.previews.push(mark);
      canvas.add(mark);
    }
    erasing.last = p;
    canvas.requestRenderAll();
  };

  const finishErasing = () => {
    if (!erasing) return;
    const { lines: picked, previews } = erasing;
    erasing = null;
    const pageId = getPage().id;
    void eraseLines(pageId, picked).finally(() => {
      for (const m of previews) canvas.remove(m);
      canvas.requestRenderAll();
    });
  };

  const onDown = (opt: TPointerEventInfo<TPointerEvent>) => {
    downAt = performance.now();
    const { tool, toolOptions } = st();
    const page = getPage();
    if (st().currentPageId !== page.id) st().setCurrentPage(page.id);
    const p = point(opt);

    // Tools stay active until another tool is picked, so text clicks are:
    // on a text box → edit it; outside the box being edited → finish that
    // edit; otherwise (Text tool) → start a new box.
    if (tool === "text" || tool === "edittext") {
      primeKeyboard();
      const target = opt.target as Tagged | undefined;
      const targetId = target?.editorId;
      const active = canvas.getActiveObject();
      const editing = active instanceof Textbox && active.isEditing ? active : null;
      if (target instanceof Textbox && targetId) {
        if (editing === target) return; // Fabric moves the caret inside the box
        st().setSelection({ pageId: page.id, ids: [targetId] });
        setTimeout(() => {
          canvas.setActiveObject(target);
          target.enterEditing();
          canvas.requestRenderAll();
        });
        return;
      }
      if (editing || Date.now() - lastEditExit < 300) {
        if (editing) {
          editing.exitEditing();
          canvas.discardActiveObject();
          canvas.requestRenderAll();
        }
        return;
      }
      // Edit text starts from the dashed line outlines, not empty space.
      if (tool === "edittext") return;
      // Default box is 260pt wide, shrunk (or shifted left) to stay on the page.
      const pageW = viewSize(page).width;
      const width = Math.min(260, Math.max(120, pageW - p.x - 12), pageW - 24);
      const x = Math.max(12, Math.min(p.x, pageW - width - 12));
      const obj = createText(x, p.y - toolOptions.fontSize * 0.7, {
        fontSize: toolOptions.fontSize,
        color: toolOptions.textColor,
        width,
      });
      st().addObject(page.id, obj, { edit: true });
      return;
    }

    if (tool === "comment") {
      st().addObject(page.id, { id: newId(), type: "comment", cx: p.x, cy: p.y, text: "", color: "#fde047", createdAt: Date.now() });
      return;
    }

    if (tool === "eraser" && toolOptions.eraserMode === "object") {
      erasing = { ids: new Set(), lines: [], previews: [], last: p };
      void loadLines().then(() => eraseAt(erasing?.last ?? p, opt.target));
      return;
    }

    if (tool === "select") {
      void loadLines();
      const shift = !!(opt.e as MouseEvent).shiftKey;
      if (opt.target) {
        if (!shift) st().setPdfSelection(null);
        picking = null;
      } else picking = { start: p, shift };
      return;
    }

    if (DRAG_TOOLS.includes(tool)) {
      drag = { tool, start: p, token: ++markupToken };
    }
  };

  const updatePreview = (p: { x: number; y: number }) => {
    if (!drag) return;
    const { tool, start } = drag;
    const { toolOptions } = st();
    if (drag.preview) canvas.remove(drag.preview);
    const r: Rect = { x: Math.min(start.x, p.x), y: Math.min(start.y, p.y), w: Math.abs(p.x - start.x), h: Math.abs(p.y - start.y) };
    let preview: FabricObject;
    if (tool === "line" || tool === "arrow") {
      const len = Math.hypot(p.x - start.x, p.y - start.y);
      preview = new Path(linePath(tool, Math.max(len, 1), toolOptions.strokeWidth), {
        left: (start.x + p.x) / 2,
        top: (start.y + p.y) / 2,
        originX: "center",
        originY: "center",
        angle: (Math.atan2(p.y - start.y, p.x - start.x) * 180) / Math.PI,
        stroke: toolOptions.stroke,
        strokeWidth: toolOptions.strokeWidth,
        fill: "",
        strokeLineCap: "round",
      });
    } else if (MARKUP_TOOLS.includes(tool)) {
      // Live text-snapped preview (async); show the drag box meanwhile.
      preview = new FRect({ left: r.x, top: r.y, width: r.w, height: r.h, fill: "rgba(47,84,235,0.06)", stroke: "rgba(47,84,235,0.5)", strokeDashArray: [3, 3], strokeWidth: 1, strokeUniform: true });
      const token = drag.token;
      const page = getPage();
      void textRectsBetween(page, start, p).then((rects) => {
        if (!drag || drag.token !== token || !rects.length) return;
        const color = toolOptions.markupColor;
        const parts = rects.map((rr) =>
          tool === "highlight"
            ? new FRect({ left: rr.x, top: rr.y, width: rr.w, height: rr.h, fill: hexA(color, 0.4), strokeWidth: 0 })
            : new FRect({ left: rr.x, top: tool === "underline" ? rr.y + rr.h * 0.82 : rr.y + rr.h * 0.5, width: rr.w, height: Math.max(1, rr.h * 0.07), fill: color, strokeWidth: 0 }),
        );
        if (drag.preview) canvas.remove(drag.preview);
        drag.preview = new Group(parts, { selectable: false, evented: false });
        canvas.add(drag.preview);
        canvas.requestRenderAll();
      });
    } else {
      const isRedact = tool === "redact";
      const isWhiteout = tool === "whiteout";
      const common = {
        left: r.x,
        top: r.y,
        width: r.w,
        height: r.h,
        fill: isRedact ? "rgba(0,0,0,0.75)" : isWhiteout ? "#ffffff" : toolOptions.fill === "transparent" ? "" : toolOptions.fill,
        stroke: isRedact ? "#ef4444" : isWhiteout ? "#94a3b8" : toolOptions.stroke,
        strokeWidth: isRedact || isWhiteout ? 1 : toolOptions.strokeWidth,
        strokeDashArray: isRedact || isWhiteout ? [4, 3] : undefined,
        strokeUniform: true,
      };
      preview =
        tool === "ellipse"
          ? new FRect({ ...common, rx: r.w / 2, ry: r.h / 2 })
          : new FRect(common);
    }
    preview.selectable = false;
    preview.evented = false;
    drag.preview = preview;
    canvas.add(preview);
    canvas.requestRenderAll();
  };

  const onMove = (opt: TPointerEventInfo<TPointerEvent>) => {
    if (pinch.active) return;
    if (erasing) return eraseAt(point(opt), opt.target);
    if (drag) return updatePreview(point(opt));
    // Select: show that the PDF's own text can be picked.
    if (st().tool === "select" && !opt.target && !coarsePointer()) {
      const p = point(opt);
      canvas.defaultCursor = lineAt(lines, p.x, p.y) ? "pointer" : "default";
    }
  };

  // Select on the bare page: a click picks a line of the PDF's text (Shift adds
  // more), a drag picks every line it touches; on touch screens each tap adds
  // or removes a line.
  const pickText = async (opt: TPointerEventInfo<TPointerEvent>) => {
    const pick = picking;
    picking = null;
    if (!pick || pinch.since(downAt)) return;
    const end = point(opt);
    await loadLines();
    const page = getPage();
    const cur = st().pdfSelection;
    const kept = cur?.pageId === page.id ? cur.lines : [];
    const free = (l: TextLine) => !isTaken(page, l);
    const dragged = Math.hypot(end.x - pick.start.x, end.y - pick.start.y) > 4;
    let next: TextLine[];
    if (dragged) {
      if (coarsePointer()) return; // a swipe on a phone scrolls
      const r: Rect = { x: Math.min(pick.start.x, end.x), y: Math.min(pick.start.y, end.y), w: Math.abs(end.x - pick.start.x), h: Math.abs(end.y - pick.start.y) };
      const hit = linesIn(lines, r).filter(free);
      next = pick.shift ? [...kept, ...hit.filter((l) => !kept.includes(l))] : hit;
    } else {
      const line = lineAt(lines, end.x, end.y, coarsePointer() ? 4 : 1.5);
      const toggle = pick.shift || coarsePointer();
      if (!line || !free(line)) next = toggle && line ? kept : [];
      else if (toggle) next = kept.includes(line) ? kept.filter((l) => l !== line) : [...kept, line];
      else next = [line];
    }
    st().setPdfSelection(next.length ? { pageId: page.id, lines: next } : null);
    if (next.length && st().currentPageId !== page.id) st().setCurrentPage(page.id);
  };

  const onUp = async (opt: TPointerEventInfo<TPointerEvent>) => {
    if (erasing) return finishErasing();
    if (picking) return pickText(opt);
    if (!drag) return;
    const { tool, start, preview } = drag;
    drag = null;
    if (preview) canvas.remove(preview);
    canvas.requestRenderAll();
    if (pinch.since(downAt)) return; // the drag became a pinch
    const end = point(opt);
    const page = getPage();
    const { toolOptions } = st();
    const r: Rect = { x: Math.min(start.x, end.x), y: Math.min(start.y, end.y), w: Math.abs(end.x - start.x), h: Math.abs(end.y - start.y) };
    const tiny = r.w < 4 && r.h < 4;

    if (MARKUP_TOOLS.includes(tool)) {
      let rects = await textRectsBetween(page, start, end);
      if (!rects.length) {
        if (r.w < 6 || r.h < 4) return;
        rects = [r]; // no text under the pointer (e.g. scanned page): mark the area
      }
      st().addObject(
        page.id,
        {
          id: newId(),
          type: "markup",
          style: tool as "highlight" | "underline" | "strikeout",
          rects,
          color: toolOptions.markupColor,
          opacity: tool === "highlight" ? 0.4 : 1,
        },
        { select: false },
      );
      return;
    }

    if (tool === "redact" || tool === "whiteout") {
      if (tiny) return;
      st().addObject(
        page.id,
        tool === "redact" ? { id: newId(), type: "redact", rect: r } : { id: newId(), type: "whiteout", rect: r, color: "#ffffff" },
        { select: false },
      );
      return;
    }

    const style = { stroke: toolOptions.stroke, strokeWidth: toolOptions.strokeWidth, fill: toolOptions.fill };
    if (tool === "line" || tool === "arrow") {
      const [x2, y2] = tiny ? [start.x + 120, start.y] : [end.x, end.y];
      st().addObject(page.id, createLine(tool, start.x, start.y, x2, y2, { stroke: style.stroke, strokeWidth: style.strokeWidth }));
    } else {
      const rect = tiny ? { x: start.x - 60, y: start.y - 40, w: 120, h: 80 } : r;
      st().addObject(page.id, createShape(tool as "rect" | "ellipse" | "triangle", rect, style));
    }
  };

  const onPathCreated = (opt: { path: Path }) => {
    const { tool, toolOptions } = st();
    const path = opt.path;
    if (pinch.since(downAt)) {
      canvas.remove(path);
      return canvas.requestRenderAll(); // the stroke became a pinch
    }
    const local = pathToLocalD(path);
    if (tool === "eraser") {
      // Keep the white stroke on screen until the real one (in the page's colour) replaces it.
      path.set({ selectable: false, evented: false });
      const page = getPage();
      // Rubs out to the paper: the colour in the page's top-left corner.
      void sampleTextColors(page, { x: 2, y: 2, w: 8, h: 8 })
        .then((c) => c.background, () => "#ffffff")
        .then((background) => {
          canvas.remove(path);
          st().addObject(
            page.id,
            { id: newId(), type: "path", d: local.d, cx: local.cx, cy: local.cy, width: local.width, height: local.height, angle: 0, scaleX: 1, scaleY: 1, opacity: 1, stroke: background, strokeWidth: toolOptions.eraserWidth, mode: "eraser", name: "Erased area" },
            { select: false },
          );
        });
      return;
    }
    canvas.remove(path);
    const highlighter = tool === "highlighter";
    st().addObject(
      getPage().id,
      {
        id: newId(),
        type: "path",
        d: local.d,
        cx: local.cx,
        cy: local.cy,
        width: local.width,
        height: local.height,
        angle: 0,
        scaleX: 1,
        scaleY: 1,
        opacity: highlighter ? 0.35 : 1,
        stroke: highlighter ? toolOptions.highlighterColor : toolOptions.penColor,
        strokeWidth: highlighter ? toolOptions.highlighterWidth : toolOptions.penWidth,
        mode: highlighter ? "highlighter" : "pen",
      },
      { select: false },
    );
  };

  const onModified = (opt: { target?: FabricObject }) => {
    const t = opt.target;
    if (!t) return;
    const objs = (t instanceof ActiveSelection ? t.getObjects() : [t]) as Tagged[];
    // Fabric also fires "modified" when text editing ends; that change is
    // committed by onEditingExited, so don't record it twice.
    const tm = (t as Tagged).__model;
    if (t instanceof Textbox && tm?.type === "text" && (t.text ?? "") !== tm.text) return;
    const models = objs.filter((o) => o.__model).map((o) => {
      const m = readFabricObject(o);
      // Keep the live object for everything except text, which is rebuilt so
      // a corner-scale turns into a real font size.
      if (m.type !== "text") o.__model = m;
      return m;
    });
    if (models.length) st().replaceObjects(getPage().id, models);
  };

  // A line taken from the PDF grows as you type (like a line in a word
  // processor) instead of wrapping onto a second line, up to the page edge.
  const onTextChanged = (opt: { target: FabricObject }) => {
    const tb = opt.target;
    if (tb instanceof Textbox) fitLineWidth(tb, viewSize(getPage()).width);
  };

  // Let the properties panel format the selected letters of the box being edited.
  const onEditingEntered = (opt: { target: FabricObject }) => {
    const t = opt.target as Tagged;
    const model = t.__model;
    if (!(t instanceof Textbox) || model?.type !== "text") return;
    setLiveText({
      id: model.id,
      tb: t,
      commit: (label = "Edit text") => {
        const next = readFabricObject(t);
        st().replaceObjects(getPage().id, [next], label, `new:${next.id}`);
      },
    });
  };

  const onEditingExited = (opt: { target: FabricObject }) => {
    lastEditExit = Date.now();
    setLiveText(null);
    const t = opt.target as Tagged;
    const model = t.__model;
    if (!model || model.type !== "text") return;
    const next = readFabricObject(t);
    if (next.type !== "text") return;
    const key = `new:${model.id}`; // merges with "Add text" if this is its first edit
    const before = untouched.get(model.id);
    if (before !== undefined) {
      untouched.delete(model.id);
      // Clicked but not changed: put the original text back untouched.
      if (model.replaces && sameLook(lookOf(next), before)) {
        st().discardNew(getPage().id, model.id);
        return;
      }
    }
    // Emptying a replacement means "delete this text from the PDF", so keep it.
    if (!next.text.trim() && !model.replaces) {
      st().deleteObjects(getPage().id, [model.id], key);
    } else if (
      next.text !== model.text ||
      Math.abs(next.height - model.height) > 0.5 ||
      Math.abs(next.width - model.width) > 0.5 ||
      JSON.stringify(next.charStyles ?? null) !== JSON.stringify(model.charStyles ?? null)
    ) {
      st().replaceObjects(getPage().id, [next], "Edit text", key);
    }
  };

  const onSelection = () => {
    if (suppressSelectionEvents) return;
    const ids = (canvas.getActiveObjects() as Tagged[]).map((o) => o.editorId).filter((x): x is string => !!x);
    const pageId = getPage().id;
    const cur = st().selection;
    const same = cur?.pageId === pageId && cur.ids.length === ids.length && cur.ids.every((id) => ids.includes(id));
    if (!same) st().setSelection(ids.length ? { pageId, ids } : null);
    if (ids.length && st().currentPageId !== pageId) st().setCurrentPage(pageId);
  };
  const onCleared = () => {
    if (suppressSelectionEvents) return;
    if (st().selection?.pageId === getPage().id) st().setSelection(null);
  };

  canvas.on("mouse:down", onDown);
  canvas.on("mouse:move", onMove);
  canvas.on("mouse:up", onUp);
  canvas.on("path:created", onPathCreated as never);
  canvas.on("object:modified", onModified);
  canvas.on("text:changed", onTextChanged as never);
  canvas.on("text:editing:entered", onEditingEntered as never);
  canvas.on("text:editing:exited", onEditingExited as never);
  canvas.on("selection:created", onSelection);
  canvas.on("selection:updated", onSelection);
  canvas.on("selection:cleared", onCleared);

  return () => {
    canvas.off();
  };
}

// ─── Editing existing text ─────────────────────────────────────────────

/** Hides original text that is being replaced (drawn under the Fabric layer). */
function CoverLayer({ page, zoom }: { page: EditorPage; zoom: number }) {
  const covers = page.objects.flatMap((o) =>
    o.type === "text" && o.replaces ? [{ id: o.id, ...o.replaces }] : o.type === "erase" ? o.items.map((it, k) => ({ id: `${o.id}-${k}`, ...it })) : [],
  );
  if (!covers.length) return null;
  return (
    <div className="pointer-events-none absolute inset-0" aria-hidden="true">
      {covers.map((c) => (
        <div
          key={c.id}
          className="absolute"
          style={{ left: c.rect.x * zoom, top: c.rect.y * zoom, width: c.rect.w * zoom, height: c.rect.h * zoom, background: c.background }}
        />
      ))}
    </div>
  );
}


/**
 * How a line looked when it was clicked. If editing ends with the text and
 * look unchanged, the line goes back to being the original PDF text: clicking
 * alone never rewrites anything.
 */
type Look = { key: string; box: number[] };
const untouched = new Map<string, Look>();
const lookOf = (o: EditorObject): Look =>
  o.type === "text"
    ? {
        key: JSON.stringify([o.text.trim(), o.fontSize, o.fontFamily, o.bold, o.italic, o.underline, o.color, o.align, o.letterSpacing, o.opacity, o.angle, o.pdfFont, o.charStyles ?? null]),
        box: [o.cx, o.cy, o.width],
      }
    : { key: "", box: [] };
// Reading back from Fabric rounds positions, so compare them with a tolerance.
const sameLook = (a: Look, b: Look) => a.key === b.key && a.box.every((v, i) => Math.abs(v - b.box[i]) < 0.1);

/**
 * The line's main colour and underline, plus the letters that differ from it.
 * `sampled` is the colour measured from the rendered page, used when the
 * drawing commands don't give one (patterned text, say).
 */
function inkLook(line: TextLine, sampled: string): { color: string; underline: boolean; chars: Record<number, CharStyle> } {
  const letters = (line.ink ?? []).flatMap((c, k) => (line.text[k]?.trim() ? [{ ...c, k }] : []));
  if (!letters.length) return { color: sampled, underline: false, chars: {} };
  const counts = new Map<string, number>();
  for (const c of letters) if (c.color) counts.set(c.color, (counts.get(c.color) ?? 0) + 1);
  const color = [...counts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? sampled;
  const underline = letters.every((c) => c.underline);
  const chars: Record<number, CharStyle> = {};
  line.ink!.forEach((c, k) => {
    const st: CharStyle = {};
    if (c.color && c.color !== color) st.color = c.color;
    if (!underline && c.underline) st.underline = true;
    if (Object.keys(st).length) chars[k] = st;
  });
  return { color, underline, chars };
}

/** Outlines every line of existing text; clicking one turns it into editable text. */
function TextLinesLayer({ page, zoom }: { page: EditorPage; zoom: number }) {
  const [lines, setLines] = useState<TextLine[] | null>(null);
  const [busy, setBusy] = useState<number | null>(null);
  useEffect(() => {
    let alive = true;
    getTextLines(page)
      .then((l) => alive && setLines(l))
      .catch(() => alive && setLines([]));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page.source, page.rotation, page.baseRotation]);

  if (!lines) return null;
  const open = lines.map((l, i) => ({ l, i })).filter(({ l }) => !isTaken(page, l));

  const edit = async (line: TextLine, i: number) => {
    setBusy(i);
    const colors = await sampleTextColors(page, line.rect);
    const fs = line.fontSize;
    // Wide enough that the original wording fits on one line in the fallback font.
    const width = line.rect.w * 1.12 + fs * 0.8;
    const height = fs * 1.13;
    const top = line.baseline - fs * 0.879; // Fabric's first-line baseline offset
    // Parts of the line in another font (a bold phrase, say) keep that font.
    const main = { pdfFont: line.pdfFont, bold: line.bold, italic: line.italic };
    const chars: Record<number, CharStyle> = {};
    for (const r of line.runs) {
      if (r.pdfFont === main.pdfFont) continue;
      for (let k = r.start; k < r.end; k++) chars[k] = { pdfFont: r.pdfFont, bold: r.bold, italic: r.italic };
    }
    // …and each letter keeps its own colour and underline (black words next to blue links).
    const look = inkLook(line, colors.text);
    for (const [k, st] of Object.entries(look.chars)) chars[Number(k)] = { ...chars[Number(k)], ...st };
    // The cover also hides the old underlines, which sit a little below the words.
    const cover = lineCover(line);
    const obj = createText(line.x, top, {
      text: line.text,
      width,
      height,
      fontSize: fs,
      fontFamily: line.fontFamily,
      bold: line.bold,
      italic: line.italic,
      pdfFont: line.pdfFont,
      charStyles: Object.keys(chars).length ? { 0: chars } : undefined,
      color: look.color,
      underline: look.underline,
      lineHeight: 1.16,
      replaces: {
        original: line.text,
        userRect: line.userRect,
        rect: cover,
        background: colors.background,
        underlines: line.underlines.length ? line.underlines.map((u) => u.userRect) : undefined,
      },
    });
    // The Edit text tool stays active, so the next line is one click away.
    const placed = { ...obj, cy: top + height / 2 };
    untouched.set(placed.id, lookOf(placed));
    useEditor.getState().addObject(page.id, placed, { edit: true });
    setBusy(null);
  };

  return (
    // Only the line outlines catch clicks; everything else (like text being
    // edited) stays reachable underneath.
    <div className="pointer-events-none absolute inset-0 z-10">
      {open.length === 0 && (
        <div className="absolute left-1/2 top-4 -translate-x-1/2 rounded-md bg-black/60 px-3 py-1.5 text-[12px] text-white">
          No editable text on this page. Scanned pages need OCR first.
        </div>
      )}
      {open.map(({ l, i }) => (
        <button
          key={i}
          type="button"
          title={`Edit "${l.text}"`}
          aria-label={`Edit text: ${l.text}`}
          onClick={() => {
            primeKeyboard();
            edit(l, i);
          }}
          className={`pointer-events-auto absolute cursor-text rounded-[2px] outline-1 outline-offset-1 transition-colors ${
            busy === i ? "bg-brand-500/20 outline-brand-600" : "outline-brand-500/35 outline-dashed hover:bg-brand-500/10 hover:outline-solid hover:outline-brand-600"
          }`}
          style={{ left: l.rect.x * zoom, top: l.rect.y * zoom, width: l.rect.w * zoom, height: l.rect.h * zoom }}
        />
      ))}
    </div>
  );
}

/** The PDF's own lines picked with the Select tool. */
function PdfSelectionLayer({ pageId, zoom }: { pageId: string; zoom: number }) {
  const sel = useEditor((s) => (s.pdfSelection?.pageId === pageId ? s.pdfSelection : null));
  if (!sel) return null;
  return (
    <div className="pointer-events-none absolute inset-0 z-10" aria-hidden="true">
      {sel.lines.map((l, i) => (
        <div
          key={i}
          className="absolute rounded-[2px] bg-brand-500/20 outline outline-1 outline-brand-600"
          style={{ left: l.rect.x * zoom - 1, top: l.rect.y * zoom - 1, width: l.rect.w * zoom + 2, height: l.rect.h * zoom + 2 }}
        />
      ))}
    </div>
  );
}
