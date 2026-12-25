/**
 * Turning a line of the PDF's own text into an editable text object that
 * replaces it (Edit text, and Select → move or restyle).
 */
import { createText } from "./objects";
import { useEditor } from "./store";
import { lineCover } from "./erase";
import { sampleTextColors } from "../pdf/colors";
import type { TextLine } from "../pdf/text";
import type { CharStyle, EditorPage, TextObject } from "./types";

/**
 * The line's main colour and underline, plus the letters that differ from it.
 * `sampled` is the colour measured from the rendered page, used when the
 * drawing commands don't give one (patterned text, say).
 */
export function inkLook(line: TextLine, sampled: string): { color: string; underline: boolean; chars: Record<number, CharStyle> } {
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

/** An editable copy of a line, in its own font and colours, placed exactly over it. */
export async function textFromLine(page: EditorPage, line: TextLine): Promise<TextObject> {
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
  return { ...obj, cy: top + height / 2 };
}

// ─── Select: picking the PDF's own text ───────────────────────────────

/**
 * Lines picked with the Select tool, as they were when picked. While one is
 * unchanged it's still just the PDF's text: deselecting it takes the copy back,
 * so clicking around never rewrites anything. Once moved, restyled or edited
 * it stays (and Delete erases it).
 */
const picks = new Map<string, { pageId: string; model: TextObject }>();

/** Pick lines: they become editable text, selected, ready to drag or restyle. */
export async function pickLines(pageId: string, lines: TextLine[], keepSelected: string[] = []): Promise<void> {
  const page = useEditor.getState().doc?.pages.find((p) => p.id === pageId);
  if (!page || !lines.length) return;
  const objs = await Promise.all(lines.map((l) => textFromLine(page, l)));
  for (const o of objs) picks.set(o.id, { pageId, model: o });
  useEditor.getState().addPicked(pageId, objs, keepSelected);
}

/** Picked lines that are deselected and still unchanged go back to being the PDF's text. */
function releaseUnchanged() {
  const st = useEditor.getState();
  const selected = new Set(st.selection?.ids ?? []);
  const byPage = new Map<string, string[]>();
  for (const [id, { pageId, model }] of picks) {
    if (selected.has(id)) continue;
    picks.delete(id);
    const now = st.doc?.pages.find((p) => p.id === pageId)?.objects.find((o) => o.id === id);
    if (now === model) byPage.set(pageId, [...(byPage.get(pageId) ?? []), id]);
  }
  for (const [pageId, ids] of byPage) st.dropPicked(pageId, ids);
}

if (typeof window !== "undefined") {
  useEditor.subscribe((s, prev) => {
    if (s.selection !== prev.selection && picks.size) queueMicrotask(releaseUnchanged);
  });
}
