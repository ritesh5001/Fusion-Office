/**
 * Erasing the PDF's own text: the Whole eraser and Select → Erase.
 *
 * An erased line becomes an EraseObject: a cover in the page's background
 * colour while editing, and on export the letters are deleted from the file
 * (the same glyph removal that edited text uses). Deleting the object, or
 * Undo, brings the text back.
 */
import { useEditor } from "./store";
import { newId } from "./objects";
import { sampleTextColors } from "../pdf/colors";
import type { TextLine } from "../pdf/text";
import type { EditorObject, EditorPage, Rect, ReplacedText } from "./types";

/** The area to hide for a line: its letters plus the underlines drawn under them. */
export function lineCover(line: TextLine): Rect {
  return line.underlines.reduce(
    (c, u) => {
      const [x0, y0] = [Math.min(c.x, u.rect.x - 0.5), Math.min(c.y, u.rect.y - 0.5)];
      return { x: x0, y: y0, w: Math.max(c.x + c.w, u.rect.x + u.rect.w + 0.5) - x0, h: Math.max(c.y + c.h, u.rect.y + u.rect.h + 0.5) - y0 };
    },
    { x: line.rect.x - 1, y: line.rect.y - 1, w: line.rect.w + 2, h: line.rect.h + 2 },
  );
}

const sameRect = (a: number[], b: number[]) => a.every((v, i) => Math.abs(v - b[i]) < 0.5);

/** Lines already edited or erased on this page, so they aren't erased twice. */
export function isTaken(page: EditorPage, line: TextLine): boolean {
  return page.objects.some(
    (o) =>
      (o.type === "text" && o.replaces && sameRect(o.replaces.userRect, line.userRect)) ||
      (o.type === "erase" && o.items.some((i) => sameRect(i.userRect, line.userRect))),
  );
}

/** The line under a point (view space), with a little slack for fingers. */
export function lineAt(lines: TextLine[], x: number, y: number, slack = 1.5): TextLine | undefined {
  return lines.find((l) => x >= l.rect.x - slack && x <= l.rect.x + l.rect.w + slack && y >= l.rect.y - slack && y <= l.rect.y + l.rect.h + slack);
}

/** Lines that overlap a rectangle (a Select drag). */
export function linesIn(lines: TextLine[], r: Rect): TextLine[] {
  return lines.filter((l) => l.rect.x < r.x + r.w && l.rect.x + l.rect.w > r.x && l.rect.y < r.y + r.h && l.rect.y + l.rect.h > r.y);
}

async function erasedItem(page: EditorPage, line: TextLine): Promise<ReplacedText> {
  const colors = await sampleTextColors(page, line.rect).catch(() => ({ text: "#000000", background: "#ffffff" }));
  return {
    original: line.text,
    userRect: line.userRect,
    rect: lineCover(line),
    background: colors.background,
    underlines: line.underlines.length ? line.underlines.map((u) => u.userRect) : undefined,
  };
}

/** Erase lines of the PDF's own text, as one step that Undo reverses. */
export async function eraseLines(pageId: string, lines: TextLine[]): Promise<void> {
  const st = useEditor.getState();
  const page = st.doc?.pages.find((p) => p.id === pageId);
  if (!page) return;
  const fresh = lines.filter((l, i) => !isTaken(page, l) && lines.findIndex((m) => sameRect(m.userRect, l.userRect)) === i);
  if (!fresh.length) return;
  const items = await Promise.all(fresh.map((l) => erasedItem(page, l)));
  useEditor.getState().addObject(pageId, { id: newId(), type: "erase", items }, { select: false });
}

/**
 * The Whole eraser on something added in the editor: it's deleted. Edited PDF
 * text is erased for good instead of going back to the original wording.
 */
export function eraseObject(pageId: string, obj: EditorObject): void {
  const st = useEditor.getState();
  if (obj.type === "text" && obj.replaces) {
    st.replaceObjects(pageId, [{ id: obj.id, type: "erase", items: [obj.replaces] }], "Erase");
    return;
  }
  if (obj.type === "erase") return; // already erased text: delete it from Layers to bring it back
  st.deleteObjects(pageId, [obj.id]);
}
