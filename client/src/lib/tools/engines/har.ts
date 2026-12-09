/** HAR (HTTP Archive) files from browser dev tools: summary, slowest and failed requests, sizes by type and domain. */

export interface HarEntry {
  url: string;
  method: string;
  status: number;
  statusText: string;
  mime: string;
  type: string;
  domain: string;
  /** Bytes over the wire (falls back to body size when transfer size isn't recorded). */
  transfer: number;
  /** Uncompressed body size. */
  size: number;
  time: number;
  started: number;
  timings: { blocked: number; dns: number; connect: number; ssl: number; send: number; wait: number; receive: number };
  fromCache: boolean;
  httpVersion: string;
  /** Request headers carry these, worth flagging before sharing a HAR. */
  sensitive: string[];
}

export interface HarSummary {
  entries: HarEntry[];
  pages: { title: string; onLoad?: number; onContentLoad?: number }[];
  creator: string;
  requests: number;
  transfer: number;
  size: number;
  /** First request start to last response end, ms. */
  span: number;
  failed: HarEntry[];
  slowest: HarEntry[];
  largest: HarEntry[];
  byType: { type: string; count: number; transfer: number; time: number }[];
  byDomain: { domain: string; count: number; transfer: number; time: number }[];
  byStatus: { status: string; count: number }[];
  duplicates: { url: string; count: number }[];
  secrets: { url: string; header: string }[];
  uncompressed: HarEntry[];
}

const SENSITIVE = ["authorization", "cookie", "set-cookie", "x-api-key", "x-auth-token", "proxy-authorization", "x-csrf-token", "x-xsrf-token"];

export function typeOf(mime: string, url: string): string {
  const m = mime.toLowerCase();
  const path = url.split("?")[0].toLowerCase();
  if (m.includes("html")) return "Document";
  if (m.includes("javascript") || m.includes("ecmascript") || /\.m?js$/.test(path)) return "Script";
  if (m.includes("css") || path.endsWith(".css")) return "Stylesheet";
  if (m.startsWith("image/") || /\.(png|jpe?g|gif|webp|avif|svg|ico)$/.test(path)) return "Image";
  if (m.includes("font") || /\.(woff2?|ttf|otf|eot)$/.test(path)) return "Font";
  if (m.includes("json") || m.includes("xml") || m.includes("protobuf") || m.includes("grpc")) return "API (XHR/fetch)";
  if (m.startsWith("video/") || m.startsWith("audio/") || /\.(mp4|webm|m3u8|ts|mp3|m4a)$/.test(path)) return "Media";
  if (m.includes("wasm")) return "WebAssembly";
  return "Other";
}

/** HAR exports differ between browsers, so fields are read defensively from loosely typed JSON. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Loose = Record<string, any>;

const pos = (n: unknown) => (typeof n === "number" && n > 0 ? n : 0);

export function analyzeHar(text: string): HarSummary {
  let data: { log?: { entries?: unknown[]; pages?: unknown[]; creator?: { name?: string; version?: string } } };
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error("This file isn't valid JSON, so it isn't a HAR file. Export it again from the browser's Network panel (Save all as HAR).");
  }
  const log = data.log;
  if (!log || !Array.isArray(log.entries)) throw new Error("This JSON has no log.entries, so it isn't a HAR file.");
  const entries: HarEntry[] = (log.entries as Loose[]).map((e) => {
    const req = e.request ?? {};
    const res = e.response ?? {};
    const url = String(req.url ?? "");
    let domain = "";
    try {
      domain = new URL(url).hostname;
    } catch {
      domain = "(invalid URL)";
    }
    const mime = String(res.content?.mimeType ?? "").split(";")[0];
    const size = pos(res.content?.size);
    const transfer = pos(res._transferSize) || pos(res.bodySize) + pos(res.headersSize) || 0;
    const t = e.timings ?? {};
    const headers: { name: string; value: string }[] = [...(req.headers ?? []), ...(res.headers ?? [])];
    return {
      url,
      method: String(req.method ?? "GET"),
      status: Number(res.status ?? 0),
      statusText: String(res.statusText ?? ""),
      mime,
      type: typeOf(mime, url),
      domain,
      transfer,
      size,
      time: pos(e.time),
      started: Date.parse(e.startedDateTime ?? "") || 0,
      timings: { blocked: pos(t.blocked), dns: pos(t.dns), connect: pos(t.connect), ssl: pos(t.ssl), send: pos(t.send), wait: pos(t.wait), receive: pos(t.receive) },
      fromCache: !!e.cache?.beforeRequest || e._fromCache === "memory" || e._fromCache === "disk" || res.status === 304,
      httpVersion: String(res.httpVersion ?? req.httpVersion ?? ""),
      sensitive: [...new Set(headers.filter((h) => SENSITIVE.includes(String(h.name).toLowerCase()) && h.value).map((h) => String(h.name)))],
    };
  });
  const starts = entries.map((e) => e.started).filter(Boolean);
  const ends = entries.filter((e) => e.started).map((e) => e.started + e.time);
  const group = <K extends string>(key: (e: HarEntry) => string, name: K) => {
    const m = new Map<string, { count: number; transfer: number; time: number }>();
    for (const e of entries) {
      const k = key(e);
      const g = m.get(k) ?? { count: 0, transfer: 0, time: 0 };
      g.count++;
      g.transfer += e.transfer;
      g.time += e.time;
      m.set(k, g);
    }
    return [...m].map(([k, v]) => ({ [name]: k, ...v }) as { [P in K]: string } & { count: number; transfer: number; time: number }).sort((a, b) => b.transfer - a.transfer || b.count - a.count);
  };
  const statusCounts = new Map<string, number>();
  for (const e of entries) {
    const k = e.status === 0 ? "Failed / blocked" : `${Math.floor(e.status / 100)}xx`;
    statusCounts.set(k, (statusCounts.get(k) ?? 0) + 1);
  }
  const urlCounts = new Map<string, number>();
  for (const e of entries) if (e.method === "GET" && !e.fromCache) urlCounts.set(e.url, (urlCounts.get(e.url) ?? 0) + 1);
  const secrets: { url: string; header: string }[] = [];
  for (const e of entries) for (const h of e.sensitive) secrets.push({ url: e.url, header: h });
  const textual = (e: HarEntry) => /^(Document|Script|Stylesheet|API)/.test(e.type) || e.mime.includes("svg");
  return {
    entries,
    pages: ((log.pages ?? []) as Loose[]).map((p) => ({ title: String(p.title ?? p.id ?? ""), onLoad: typeof p.pageTimings?.onLoad === "number" && p.pageTimings.onLoad > 0 ? p.pageTimings.onLoad : undefined, onContentLoad: typeof p.pageTimings?.onContentLoad === "number" && p.pageTimings.onContentLoad > 0 ? p.pageTimings.onContentLoad : undefined })),
    creator: [log.creator?.name, log.creator?.version].filter(Boolean).join(" "),
    requests: entries.length,
    transfer: entries.reduce((a, e) => a + e.transfer, 0),
    size: entries.reduce((a, e) => a + e.size, 0),
    span: starts.length ? Math.max(...ends) - Math.min(...starts) : 0,
    failed: entries.filter((e) => e.status === 0 || e.status >= 400),
    slowest: [...entries].sort((a, b) => b.time - a.time).slice(0, 10),
    largest: [...entries].sort((a, b) => b.transfer - a.transfer).slice(0, 10),
    byType: group((e) => e.type, "type"),
    byDomain: group((e) => e.domain, "domain"),
    byStatus: [...statusCounts].map(([status, count]) => ({ status, count })).sort((a, b) => a.status.localeCompare(b.status)),
    duplicates: [...urlCounts].filter(([, c]) => c > 1).map(([url, count]) => ({ url, count })).sort((a, b) => b.count - a.count).slice(0, 10),
    secrets,
    // Text responses over 10 kB whose transfer is close to their full size were probably sent without gzip or brotli.
    uncompressed: entries.filter((e) => textual(e) && e.size > 10240 && e.transfer > 0 && e.transfer > e.size * 0.9).slice(0, 10),
  };
}

export const bytes = (n: number) => (n < 1024 ? `${n} B` : n < 1024 * 1024 ? `${(n / 1024).toFixed(1)} kB` : `${(n / 1024 / 1024).toFixed(2)} MB`);
export const ms = (n: number) => (n < 1000 ? `${Math.round(n)} ms` : `${(n / 1000).toFixed(2)} s`);
