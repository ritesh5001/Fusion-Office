"use client";

/**
 * Loads the command palette the first time someone asks for it ("/", Ctrl/⌘+K
 * or the search button), so pages don't carry the whole tool list up front.
 * Once loaded, the palette handles those keys itself.
 */
import { useEffect, useState, type ComponentType } from "react";
import { PALETTE_EVENT, isPaletteKey } from "./paletteEvents";

const load = () => import("./CommandPalette").then((m) => m.CommandPalette);

/** Start downloading the palette early (pointer over the search button). */
export const prefetchPalette = () => void load();

export function PaletteHost() {
  const [Palette, setPalette] = useState<ComponentType<{ startOpen?: boolean }> | null>(null);
  useEffect(() => {
    if (Palette) return;
    let asked = false;
    const open = () => {
      if (asked) return;
      asked = true;
      load().then((P) => setPalette(() => P));
    };
    const onKey = (e: KeyboardEvent) => {
      if (!isPaletteKey(e)) return;
      e.preventDefault();
      open();
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener(PALETTE_EVENT, open);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener(PALETTE_EVENT, open);
    };
  }, [Palette]);
  return Palette ? <Palette startOpen /> : null;
}
