/**
 * Hands files dropped on the homepage to the tool the user then picks.
 *
 * Client-side navigation keeps this module alive, so the files never leave
 * memory (nothing is uploaded or stored). The receiving page takes them once,
 * and only if it is the page they were meant for.
 */
import { useEffect, useRef } from "react";
import type { ToolDef } from "./registry";

interface Pending {
  path: string;
  files: File[];
  at: number;
}

let pending: Pending | null = null;

/** Files left unclaimed this long (ms) are dropped. */
const TTL = 2 * 60 * 1000;

export function handFiles(path: string, files: File[]) {
  // Matched against location.pathname, so any ?query (e.g. /viewer?v=pdf-viewer) is dropped.
  pending = files.length ? { path: path.split(/[?#]/)[0], files, at: Date.now() } : null;
}

/**
 * Files the mobile app hands to this page ("Share" to the app, or a file from
 * Recent, then a web tool). The app's bridge puts them on window.__foFiles and
 * fires HANDED_EVENT; the first drop area on the page takes them.
 */
type AppWindow = Window & { __foFiles?: File[] | null; __foFilesTaken?: () => void };
export const HANDED_EVENT = "fo-files";

/** Files waiting for the current page, if any. Clears them. */
export function takeFiles(): File[] | null {
  if (typeof window === "undefined") return null;
  const w = window as AppWindow;
  if (w.__foFiles?.length) {
    const files = w.__foFiles;
    w.__foFiles = null;
    w.__foFilesTaken?.();
    return files;
  }
  if (!pending) return null;
  const { path, files, at } = pending;
  if (Date.now() - at > TTL) {
    pending = null;
    return null;
  }
  if (window.location.pathname !== path) return null;
  pending = null;
  return files;
}

/**
 * Gives a drop area the files handed to this page: on mount (from the homepage,
 * or the app before the page was ready) and any the app sends later.
 * A secondary area ("add more", `secondary`) waits a moment and only takes
 * files no main drop area on the page claimed.
 */
export function useHandedFiles(multiple: boolean, onFiles: (files: File[]) => void, secondary = false) {
  const cb = useRef(onFiles);
  cb.current = onFiles;
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const now = () => {
      const files = takeFiles();
      if (files?.length) cb.current(multiple ? files : files.slice(0, 1));
    };
    const take = secondary ? () => (clearTimeout(timer), (timer = setTimeout(now, 120))) : now;
    take();
    window.addEventListener(HANDED_EVENT, take);
    return () => {
      clearTimeout(timer);
      window.removeEventListener(HANDED_EVENT, take);
    };
  }, [multiple, secondary]);
}

/** Tools whose page has no file picker to receive a handed-over file. */
const NO_PICKER = new Set(["scan-to-pdf", "gst-invoice"]);

/** The tool's own page: its canonical, indexable URL (editors get a landing page here too). */
export const toolPath = (t: Pick<ToolDef, "slug">) => `/tools/${t.slug}`;
/** Where the tool actually runs: the full-screen editor for editor tools, otherwise the tool page. */
export const appPath = (t: Pick<ToolDef, "slug" | "href">) => t.href ?? toolPath(t);

/** Does `tool` take `file` (by extension or MIME type, per its accept list)? */
export function accepts(tool: Pick<ToolDef, "slug" | "accept">, file: File): boolean {
  if (!tool.accept || NO_PICKER.has(tool.slug)) return false;
  const name = file.name.toLowerCase();
  const type = file.type.toLowerCase();
  return tool.accept
    .split(",")
    .map((a) => a.trim().toLowerCase())
    .some((a) => (a.startsWith(".") ? name.endsWith(a) : a.endsWith("/*") ? type.startsWith(a.slice(0, -1)) : a === type));
}

/** File kinds the homepage drop area can be narrowed to. */
export type FileKind = "pdf" | "document" | "image";

export const KIND_ACCEPT: Record<FileKind, string> = {
  pdf: "application/pdf,.pdf",
  document: ".docx,.doc,.odt,.rtf,.xlsx,.xls,.ods,.csv,.pptx,.ppt,.odp,.md,.markdown,.txt,.epub,.html,.htm,.cdr",
  image: "image/*,.heic,.heif,.avif",
};

export function kindOf(file: File): FileKind {
  const n = file.name.toLowerCase();
  if (file.type === "application/pdf" || n.endsWith(".pdf")) return "pdf";
  if (file.type.startsWith("image/") || /\.(heic|heif|avif)$/.test(n)) return "image";
  return "document";
}
