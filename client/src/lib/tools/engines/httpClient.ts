/**
 * The HTTP client's request model: build what the sandboxed sender frame
 * (public/http-frame.html) sends, explain failures, and describe responses.
 * Pure, so it's tested without a browser.
 */
import { emptyRequest, type RequestSpec } from "./http";

export type BodyKind = "none" | "json" | "text" | "form" | "multipart" | "file";
export type AuthKind = "none" | "bearer" | "basic" | "apikey";

export interface Row {
  on: boolean;
  key: string;
  value: string;
}

export interface ClientRequest {
  method: string;
  url: string;
  params: Row[];
  headers: Row[];
  bodyKind: BodyKind;
  body: string;
  /** multipart text fields (file parts are added by the page). */
  fields: Row[];
  auth: AuthKind;
  token: string;
  user: string;
  pass: string;
  apiKeyName: string;
  apiKeyValue: string;
  apiKeyIn: "header" | "query";
  timeoutSec: number;
  follow: boolean;
}

export const newRequest = (): ClientRequest => ({
  method: "GET",
  url: "",
  params: [],
  headers: [],
  bodyKind: "none",
  body: "",
  fields: [],
  auth: "none",
  token: "",
  user: "",
  pass: "",
  apiKeyName: "X-API-Key",
  apiKeyValue: "",
  apiKeyIn: "header",
  timeoutSec: 30,
  follow: true,
});

/** Headers a browser won't let a page set; fetch silently drops them. */
const FORBIDDEN = /^(accept-charset|accept-encoding|access-control-request-(headers|method)|connection|content-length|cookie2?|date|dnt|expect|host|keep-alive|origin|referer|te|trailer|transfer-encoding|upgrade|via|proxy-.*|sec-.*)$/i;
export const isForbiddenHeader = (name: string) => FORBIDDEN.test(name.trim());

const utf8ToBase64 = (s: string) => {
  const bytes = new TextEncoder().encode(s);
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
};

/** The URL with the enabled query rows (and an API key sent as a query) added. */
export function fullUrl(r: ClientRequest): string {
  const raw = r.url.trim();
  if (!raw) return "";
  const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : `https://${raw}`;
  let u: URL;
  try {
    u = new URL(withScheme);
  } catch {
    return withScheme;
  }
  for (const p of r.params) if (p.on && p.key.trim()) u.searchParams.append(p.key.trim(), p.value);
  if (r.auth === "apikey" && r.apiKeyIn === "query" && r.apiKeyName.trim()) u.searchParams.set(r.apiKeyName.trim(), r.apiKeyValue);
  return u.toString();
}

/** Query rows read from a pasted URL, so they can be edited one by one. */
export function splitUrl(url: string): { base: string; params: Row[] } {
  const q = url.indexOf("?");
  if (q < 0) return { base: url, params: [] };
  const hash = url.indexOf("#", q);
  const query = url.slice(q + 1, hash < 0 ? undefined : hash);
  const params = [...new URLSearchParams(query)].map(([key, value]) => ({ on: true, key, value }));
  return { base: url.slice(0, q) + (hash < 0 ? "" : url.slice(hash)), params };
}

export interface Built {
  method: string;
  url: string;
  headers: [string, string][];
  /** Text body; multipart and file bodies are attached by the page. */
  body?: string;
  warnings: string[];
  errors: string[];
}

/** What gets sent, plus anything the user should know before sending. */
export function buildRequest(r: ClientRequest): Built {
  const warnings: string[] = [];
  const errors: string[] = [];
  const method = r.method.trim().toUpperCase() || "GET";
  const url = fullUrl(r);
  if (!url) errors.push("Enter a URL.");
  else {
    try {
      const u = new URL(url);
      if (!/^https?:$/.test(u.protocol)) errors.push("Only http:// and https:// URLs can be requested.");
    } catch {
      errors.push("That URL isn't valid.");
    }
  }
  const headers: [string, string][] = [];
  for (const h of r.headers) {
    if (!h.on || !h.key.trim()) continue;
    if (isForbiddenHeader(h.key)) {
      warnings.push(`Browsers don't let pages set “${h.key.trim()}”, so it won't be sent. Copy the request as cURL to send it.`);
      continue;
    }
    if (!/^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/.test(h.key.trim())) {
      errors.push(`“${h.key.trim()}” isn't a valid header name.`);
      continue;
    }
    headers.push([h.key.trim(), h.value]);
  }
  const has = (name: string) => headers.some(([k]) => k.toLowerCase() === name.toLowerCase());
  if (r.auth === "bearer" && r.token.trim()) headers.push(["Authorization", `Bearer ${r.token.trim()}`]);
  if (r.auth === "basic" && (r.user || r.pass)) headers.push(["Authorization", `Basic ${utf8ToBase64(`${r.user}:${r.pass}`)}`]);
  if (r.auth === "apikey" && r.apiKeyIn === "header" && r.apiKeyName.trim()) headers.push([r.apiKeyName.trim(), r.apiKeyValue]);

  let body: string | undefined;
  const noBody = method === "GET" || method === "HEAD";
  if (r.bodyKind !== "none" && noBody) errors.push(`${method} requests can't have a body in a browser. Choose POST, PUT or PATCH, or set the body to None.`);
  else if (r.bodyKind === "json") {
    try {
      JSON.parse(r.body || "null");
    } catch (e) {
      warnings.push(`The body isn't valid JSON (${(e as Error).message}). It's sent as written.`);
    }
    body = r.body;
    if (!has("content-type")) headers.push(["Content-Type", "application/json"]);
  } else if (r.bodyKind === "text") {
    body = r.body;
    if (!has("content-type")) headers.push(["Content-Type", "text/plain;charset=UTF-8"]);
  } else if (r.bodyKind === "form") {
    body = r.fields
      .filter((f) => f.on && f.key.trim())
      .map((f) => `${encodeURIComponent(f.key.trim())}=${encodeURIComponent(f.value)}`)
      .join("&");
    if (!has("content-type")) headers.push(["Content-Type", "application/x-www-form-urlencoded"]);
  } else if (r.bodyKind === "multipart") {
    // The browser writes the boundary; a Content-Type typed by hand would break it.
    if (has("content-type")) {
      warnings.push("Content-Type is set by the browser for multipart bodies, so yours is left out.");
      for (let i = headers.length - 1; i >= 0; i--) if (headers[i][0].toLowerCase() === "content-type") headers.splice(i, 1);
    }
  }
  return { method, url, headers, body, warnings, errors };
}

/** The same request as a RequestSpec, for "Copy as cURL / fetch / Python…". */
export function toSpec(r: ClientRequest, fileNames: string[] = []): RequestSpec {
  const b = buildRequest(r);
  const spec: RequestSpec = { ...emptyRequest(), method: b.method, url: b.url, headers: b.headers.filter(([k]) => !(r.auth === "basic" && k === "Authorization")), followRedirects: r.follow, timeout: r.timeoutSec || undefined };
  if (r.auth === "basic" && (r.user || r.pass)) spec.basicAuth = { user: r.user, pass: r.pass };
  if (r.bodyKind === "multipart") spec.form = [...r.fields.filter((f) => f.on && f.key.trim()).map((f) => [f.key.trim(), f.value] as [string, string]), ...fileNames.map((n, i) => [`file${i ? i + 1 : ""}`, `@${n}`] as [string, string])];
  else if (r.bodyKind === "file") spec.body = `@${fileNames[0] ?? "file"}`;
  else if (b.body !== undefined) spec.body = b.body;
  return spec;
}

// ── Failures ────────────────────────────────────────────────────────────

const PRIVATE_HOST = /^(localhost|.*\.local|.*\.internal|127\.\d+\.\d+\.\d+|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+|169\.254\.\d+\.\d+|\[?::1\]?|0\.0\.0\.0)$/i;

export interface Failure {
  title: string;
  reasons: string[];
}

/**
 * Why a request failed. Browsers report CORS refusals, DNS errors and
 * blocked requests all as the same "Failed to fetch", so this works out
 * the likely reason from the URL and the page.
 */
export function explainFailure(kind: "network" | "timeout" | "aborted" | "blocked", url: string, pageProtocol = "https:"): Failure {
  if (kind === "timeout") return { title: "The server didn't answer in time.", reasons: ["Raise the timeout, or check the server is up."] };
  if (kind === "aborted") return { title: "Request cancelled.", reasons: [] };
  let u: URL | null = null;
  try {
    u = new URL(url);
  } catch {
    /* handled below */
  }
  if (!u) return { title: "That URL isn't valid.", reasons: [] };
  if (pageProtocol === "https:" && u.protocol === "http:" && !PRIVATE_HOST.test(u.hostname)) {
    return { title: "Browsers block plain http:// requests from a secure page.", reasons: ["Use the https:// address if the server has one.", "Or copy the request as cURL and run it in a terminal."] };
  }
  if (PRIVATE_HOST.test(u.hostname)) {
    return {
      title: "Your browser blocked a request to a local address.",
      reasons: ["Chrome and Edge stop public websites from calling localhost and private network addresses.", "Copy the request as cURL and run it in a terminal, or allow the request from your server with Access-Control-Allow-Private-Network."],
    };
  }
  return {
    title: "The browser couldn't get a response.",
    reasons: [
      "Most often the server doesn't allow requests from web pages (CORS). Only APIs that send Access-Control-Allow-Origin work from a browser.",
      "The address may be wrong, or the server may be down or unreachable from your network.",
      "Copy the request as cURL and run it in a terminal: there's no CORS outside a browser.",
    ],
  };
}

// ── Responses ───────────────────────────────────────────────────────────

export const STATUS_TEXT: Record<number, string> = {
  200: "OK", 201: "Created", 202: "Accepted", 204: "No Content", 206: "Partial Content",
  301: "Moved Permanently", 302: "Found", 303: "See Other", 304: "Not Modified", 307: "Temporary Redirect", 308: "Permanent Redirect",
  400: "Bad Request", 401: "Unauthorized", 403: "Forbidden", 404: "Not Found", 405: "Method Not Allowed", 406: "Not Acceptable", 408: "Request Timeout", 409: "Conflict", 410: "Gone", 413: "Content Too Large", 415: "Unsupported Media Type", 422: "Unprocessable Content", 429: "Too Many Requests",
  500: "Internal Server Error", 501: "Not Implemented", 502: "Bad Gateway", 503: "Service Unavailable", 504: "Gateway Timeout",
};

export const statusTone = (s: number) => (s >= 500 ? "error" : s >= 400 ? "warn" : s >= 300 ? "info" : s >= 200 ? "ok" : "info");

export type BodyView = { kind: "json"; text: string; value: unknown } | { kind: "text"; text: string; lang: "html" | "xml" | "css" | "js" | "csv" | "plain" } | { kind: "image"; mime: string } | { kind: "binary"; mime: string } | { kind: "empty" };

/** How to show a response body, from its Content-Type and bytes. */
export function viewBody(bytes: Uint8Array, contentType: string): BodyView {
  if (!bytes.length) return { kind: "empty" };
  const mime = contentType.split(";")[0].trim().toLowerCase();
  if (/^image\/(png|jpe?g|gif|webp|avif|svg\+xml|bmp|x-icon|vnd\.microsoft\.icon)$/.test(mime)) return { kind: "image", mime };
  const looksText = /^(text\/|application\/(json|.*\+json|xml|.*\+xml|javascript|ecmascript|x-www-form-urlencoded|graphql|ld\+json|problem\+json))/.test(mime) || (!mime && isMostlyText(bytes));
  if (!looksText && !isMostlyText(bytes)) return { kind: "binary", mime: mime || "application/octet-stream" };
  const text = new TextDecoder("utf-8").decode(bytes);
  if (/json/.test(mime) || (!mime || mime === "text/plain") && /^\s*[[{]/.test(text)) {
    try {
      const value = JSON.parse(text);
      return { kind: "json", text: JSON.stringify(value, null, 2), value };
    } catch {
      /* not JSON after all */
    }
  }
  const lang = /html/.test(mime) ? "html" : /xml/.test(mime) ? "xml" : /css/.test(mime) ? "css" : /javascript|ecmascript/.test(mime) ? "js" : /csv/.test(mime) ? "csv" : "plain";
  return { kind: "text", text, lang };
}

function isMostlyText(bytes: Uint8Array) {
  const n = Math.min(bytes.length, 4096);
  let bad = 0;
  for (let i = 0; i < n; i++) {
    const b = bytes[i];
    if (b === 0) return false;
    if (b < 9 || (b > 13 && b < 32)) bad++;
  }
  return bad / Math.max(1, n) < 0.02;
}

export const formatMs = (ms: number) => (ms < 1000 ? `${Math.round(ms)} ms` : `${(ms / 1000).toFixed(2)} s`);

/** File extension for saving a response body. */
export function extFor(contentType: string): string {
  const m = contentType.split(";")[0].trim().toLowerCase();
  const map: Record<string, string> = { "application/json": "json", "text/html": "html", "text/plain": "txt", "text/csv": "csv", "application/xml": "xml", "text/xml": "xml", "text/css": "css", "application/javascript": "js", "text/javascript": "js", "image/png": "png", "image/jpeg": "jpg", "image/gif": "gif", "image/webp": "webp", "image/svg+xml": "svg", "application/pdf": "pdf", "application/zip": "zip" };
  return map[m] ?? (/\+json$/.test(m) ? "json" : /\+xml$/.test(m) ? "xml" : "bin");
}

export interface HistoryItem {
  at: number;
  method: string;
  url: string;
  status?: number;
  request: ClientRequest;
}

/** Keep the newest 25, one per method + URL, newest first. */
export function pushHistory(list: HistoryItem[], item: HistoryItem, max = 25): HistoryItem[] {
  const key = (h: HistoryItem) => `${h.method} ${h.url}`;
  return [item, ...list.filter((h) => key(h) !== key(item))].slice(0, max);
}

const SECRET_HEADER = /^(authorization|proxy-authorization|cookie|x-api-key|api-key|x-auth-token|x-access-token)$|token|secret|password|api[-_]?key/i;
const SECRET_PARAM = /^(key|api[-_]?key|access[-_]?token|token|secret|password|sig|signature|auth)$/i;

/** A copy that is safe to keep in history: tokens, passwords and keys removed. */
export function withoutSecrets(r: ClientRequest): ClientRequest {
  const blank = (rows: Row[], re: RegExp) => rows.map((x) => (re.test(x.key.trim()) ? { ...x, value: "" } : x));
  let url = r.url;
  try {
    const u = new URL(r.url);
    for (const k of [...u.searchParams.keys()]) if (SECRET_PARAM.test(k)) u.searchParams.set(k, "");
    if (u.username || u.password) (u.username = ""), (u.password = "");
    url = u.toString();
  } catch {
    /* keep as typed */
  }
  return { ...r, url, token: "", pass: "", apiKeyValue: "", headers: blank(r.headers, SECRET_HEADER), params: blank(r.params, SECRET_PARAM) };
}
