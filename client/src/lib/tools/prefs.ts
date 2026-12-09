"use client";

/**
 * Starred and recently used tools, kept in this browser's localStorage only
 * (never sent to the server). Components read them with useToolPrefs().
 */
import { useSyncExternalStore } from "react";

const KEY = "fo-tool-prefs";
const MAX_RECENT = 8;

export interface ToolPrefs {
  starred: string[];
  recent: string[];
}

const EMPTY: ToolPrefs = { starred: [], recent: [] };
let cache: ToolPrefs | null = null;
const listeners = new Set<() => void>();

function read(): ToolPrefs {
  if (cache) return cache;
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "null") as Partial<ToolPrefs> | null;
    cache = { starred: Array.isArray(v?.starred) ? v.starred.filter((s) => typeof s === "string") : [], recent: Array.isArray(v?.recent) ? v.recent.filter((s) => typeof s === "string") : [] };
  } catch {
    cache = EMPTY;
  }
  return cache;
}

function write(next: ToolPrefs) {
  cache = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* private mode or storage full: keep it for this visit */
  }
  listeners.forEach((l) => l());
}

function subscribe(l: () => void) {
  listeners.add(l);
  // Another tab changed them.
  const onStorage = (e: StorageEvent) => {
    if (e.key !== KEY) return;
    cache = null;
    l();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(l);
    window.removeEventListener("storage", onStorage);
  };
}

export const useToolPrefs = () => useSyncExternalStore(subscribe, read, () => EMPTY);

export function recordVisit(slug: string) {
  const p = read();
  if (p.recent[0] === slug) return;
  write({ ...p, recent: [slug, ...p.recent.filter((s) => s !== slug)].slice(0, MAX_RECENT) });
}

export function toggleStar(slug: string) {
  const p = read();
  write({ ...p, starred: p.starred.includes(slug) ? p.starred.filter((s) => s !== slug) : [slug, ...p.starred] });
}
