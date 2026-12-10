/**
 * Reads an SVG's source without rendering it: size, viewBox, what it's made of,
 * which editor made it, and anything unsafe to put on a web page inline
 * (scripts, event handlers, external loads, entities). Pure string work, so
 * it runs the same in the browser and in tests.
 */

export interface SvgSafetyIssue {
  level: "danger" | "warn";
  text: string;
}

export interface SvgReport {
  bytes: number;
  width: string | null;
  height: string | null;
  viewBox: [number, number, number, number] | null;
  /** Width ÷ height from the viewBox (or the size attributes). */
  aspect: number | null;
  elements: Record<string, number>;
  totalElements: number;
  pathData: number;
  colors: string[];
  fonts: string[];
  texts: number;
  embeddedImages: { kind: string; bytes: number }[];
  externalRefs: string[];
  editor: string[];
  issues: SvgSafetyIssue[];
  /** Metadata, comments and editor data that an optimiser would remove, in bytes (rough). */
  removable: number;
}

const attr = (tag: string, name: string) => tag.match(new RegExp(`\\s${name}\\s*=\\s*(["'])([\\s\\S]*?)\\1`, "i"))?.[2] ?? null;

export function looksLikeSvg(text: string): boolean {
  return /<svg[\s>]/i.test(text.slice(0, 4096)) || /<svg[\s>]/i.test(text);
}

export function inspectSvg(src: string): SvgReport {
  const bytes = new TextEncoder().encode(src).length;
  const root = src.match(/<svg\b[^>]*>/i)?.[0] ?? "";
  if (!root) throw new Error("This doesn't look like an SVG: there's no <svg> element.");
  const width = attr(root, "width");
  const height = attr(root, "height");
  const vbRaw = attr(root, "viewBox");
  const vb = vbRaw?.trim().split(/[\s,]+/).map(Number);
  const viewBox = vb && vb.length === 4 && vb.every((n) => Number.isFinite(n)) ? (vb as [number, number, number, number]) : null;
  const w = parseFloat(width ?? "");
  const h = parseFloat(height ?? "");
  const aspect = viewBox && viewBox[3] ? viewBox[2] / viewBox[3] : w && h ? w / h : null;

  const elements: Record<string, number> = {};
  let total = 0;
  for (const m of src.matchAll(/<([a-zA-Z][\w:.-]*)\b/g)) {
    const name = m[1];
    elements[name] = (elements[name] ?? 0) + 1;
    total++;
  }

  let pathData = 0;
  for (const m of src.matchAll(/\sd\s*=\s*(["'])([\s\S]*?)\1/g)) pathData += m[2].length;

  const colors = new Set<string>();
  for (const m of src.matchAll(/(?:fill|stroke|stop-color|flood-color|color)\s*[:=]\s*["']?\s*(#[0-9a-f]{3,8}\b|rgba?\([^)]*\)|hsla?\([^)]*\)|[a-z]+)/gi)) {
    const v = m[1].toLowerCase();
    if (!["none", "currentcolor", "inherit", "transparent", "url", "context"].includes(v)) colors.add(v);
  }

  const fonts = new Set<string>();
  for (const m of src.matchAll(/font-family\s*[:=]\s*["']?([^;"'>]+)/gi)) fonts.add(m[1].trim().replace(/&quot;/g, ""));

  const embeddedImages: { kind: string; bytes: number }[] = [];
  for (const m of src.matchAll(/data:([a-z]+\/[a-z0-9.+-]+)?(;base64)?,([^"')\s]*)/gi)) {
    if (m[1]?.startsWith("image/svg")) continue;
    embeddedImages.push({ kind: m[1] ?? "data", bytes: m[2] ? Math.floor((m[3].length * 3) / 4) : m[3].length });
  }

  const externalRefs = new Set<string>();
  for (const m of src.matchAll(/(?:xlink:)?href\s*=\s*["']\s*((?:https?:)?\/\/[^"']+)/gi)) externalRefs.add(m[1]);
  for (const m of src.matchAll(/url\(\s*["']?((?:https?:)?\/\/[^"')]+)/gi)) externalRefs.add(m[1]);
  for (const m of src.matchAll(/@import\s+(?:url\()?["']?([^"');]+)/gi)) externalRefs.add(m[1]);

  const editor: string[] = [];
  if (/inkscape:|sodipodi:/i.test(src)) editor.push("Inkscape");
  if (/Adobe Illustrator|xmlns:x="adobe:ns|i:pgf|xmlns:i=/i.test(src)) editor.push("Adobe Illustrator");
  if (/sketch:type|Generator: Sketch/i.test(src)) editor.push("Sketch");
  if (/figma/i.test(src)) editor.push("Figma");
  if (/serif:id/i.test(src)) editor.push("Affinity");
  if (/xmlns:krita|Created with Krita/i.test(src)) editor.push("Krita");

  const issues: SvgSafetyIssue[] = [];
  const scripts = elements.script ?? 0;
  if (scripts) issues.push({ level: "danger", text: `${scripts} <script> element${scripts > 1 ? "s" : ""}: code that runs if the SVG is opened directly or placed inline.` });
  const handlers = new Set([...src.matchAll(/\s(on[a-z]+)\s*=/gi)].map((m) => m[1].toLowerCase()));
  if (handlers.size) issues.push({ level: "danger", text: `Event handler attributes (${[...handlers].slice(0, 6).join(", ")}): code that runs on load or on click.` });
  if (/(?:xlink:)?href\s*=\s*["']\s*javascript:/i.test(src)) issues.push({ level: "danger", text: "A javascript: link." });
  if (elements.foreignObject) issues.push({ level: "warn", text: "<foreignObject>: embeds HTML, which can carry forms or scripts." });
  if (/<!ENTITY/i.test(src)) issues.push({ level: "danger", text: "XML entity declarations: used in “billion laughs” and file-reading (XXE) attacks on servers that parse SVG." });
  if (/<\?xml-stylesheet/i.test(src)) issues.push({ level: "warn", text: "An xml-stylesheet instruction that loads outside styles." });
  if (externalRefs.size) issues.push({ level: "warn", text: `Loads ${externalRefs.size} outside resource${externalRefs.size > 1 ? "s" : ""}: they can track who views the image, and break offline.` });
  if (elements.animate || elements.set || elements.animateTransform) {
    if (/<(?:set|animate)\b[^>]*attributeName\s*=\s*["'](?:href|xlink:href)/i.test(src)) issues.push({ level: "danger", text: "An animation that rewrites a link (a known way to sneak in javascript: links)." });
  }
  if (elements.iframe || elements.embed || elements.object) issues.push({ level: "danger", text: "Embedded <iframe>, <embed> or <object>." });

  let removable = 0;
  for (const m of src.matchAll(/<!--[\s\S]*?-->/g)) removable += m[0].length;
  for (const m of src.matchAll(/<metadata[\s\S]*?<\/metadata>/gi)) removable += m[0].length;
  for (const m of src.matchAll(/<sodipodi:namedview[\s\S]*?(?:\/>|<\/sodipodi:namedview>)/gi)) removable += m[0].length;
  for (const m of src.matchAll(/\s(?:inkscape|sodipodi|sketch|serif|i|x|a|xmlns:(?:inkscape|sodipodi|sketch|serif|i|x|a|graph|krita|rdf|cc|dc)):[\w-]*\s*=\s*"[^"]*"/gi)) removable += m[0].length;
  for (const m of src.matchAll(/<\?xml[^>]*\?>|<!DOCTYPE[^>]*>/gi)) removable += m[0].length;

  return {
    bytes,
    width,
    height,
    viewBox,
    aspect,
    elements,
    totalElements: total,
    pathData,
    colors: [...colors].slice(0, 64),
    fonts: [...fonts],
    texts: elements.text ?? 0,
    embeddedImages,
    externalRefs: [...externalRefs],
    editor,
    issues,
    removable,
  };
}

/** Human size: 1.2 KB, 340 B. */
export const bytesLabel = (n: number) => (n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(2)} MB` : n >= 1024 ? `${(n / 1024).toFixed(1)} KB` : `${n} B`);
