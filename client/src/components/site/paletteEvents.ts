/**
 * Opening the command palette, kept apart from the palette itself: the header
 * only needs these, and the palette (with the full tool list) loads on first use.
 */
export const PALETTE_EVENT = "fo-open-palette";

/** Opens the palette from anywhere (the header's search button). */
export const openCommandPalette = () => window.dispatchEvent(new Event(PALETTE_EVENT));

/** "/" (when not typing in a field) or Ctrl/⌘+K. */
export function isPaletteKey(e: KeyboardEvent): boolean {
  const el = e.target as HTMLElement;
  const typing = el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName);
  return (e.key === "k" && (e.metaKey || e.ctrlKey)) || (e.key === "/" && !typing && !e.metaKey && !e.ctrlKey);
}
