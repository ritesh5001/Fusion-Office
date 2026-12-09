/** URL tools: parse, clean tracking parameters, build UTM links and query strings, and read GitHub URLs. */

export interface ParsedUrl {
  href: string;
  protocol: string;
  username: string;
  password: string;
  hostname: string;
  port: string;
  /** Port the scheme uses when none is given. */
  defaultPort: string;
  pathname: string;
  segments: string[];
  search: string;
  params: [string, string][];
  hash: string;
  origin: string;
  /** Hostname in Unicode when it's punycode (xn--). */
  unicodeHost?: string;
  tld: string;
  /** Problems worth pointing out (spaces, mixed case scheme, credentials). */
  notes: string[];
}

const DEFAULT_PORTS: Record<string, string> = { "http:": "80", "https:": "443", "ftp:": "21", "ws:": "80", "wss:": "443" };

/** Adds https:// to "example.com/page" so the browser's URL parser accepts it. */
export function toUrl(input: string): URL {
  const s = input.trim();
  if (!s) throw new Error("Enter a URL.");
  try {
    return new URL(s);
  } catch {
    if (!/^[a-z][a-z0-9+.-]*:/i.test(s) && /^[^\s/]+\.[^\s/]+/.test(s)) return new URL(`https://${s}`);
    throw new Error("That isn't a URL the browser can read. Check for spaces or a missing scheme like https://.");
  }
}

function punyToUnicode(host: string): string | undefined {
  if (!host.split(".").some((l) => l.startsWith("xn--"))) return undefined;
  try {
    // The URL API keeps punycode; the anchor element's hostname does too, so decode label by label.
    return host
      .split(".")
      .map((l) => (l.startsWith("xn--") ? decodePunycode(l.slice(4)) : l))
      .join(".");
  } catch {
    return undefined;
  }
}

/** RFC 3492 punycode decoder for one label. */
function decodePunycode(input: string): string {
  const base = 36,
    tMin = 1,
    tMax = 26,
    skew = 38,
    damp = 700;
  let n = 128,
    i = 0,
    bias = 72;
  const out: number[] = [];
  const b = input.lastIndexOf("-");
  for (let j = 0; j < (b > 0 ? b : 0); j++) out.push(input.charCodeAt(j));
  const digit = (c: number) => (c - 48 < 10 ? c - 22 : c - 65 < 26 ? c - 65 : c - 97 < 26 ? c - 97 : base);
  const adapt = (delta: number, num: number, first: boolean) => {
    let d = first ? Math.floor(delta / damp) : delta >> 1;
    d += Math.floor(d / num);
    let k = 0;
    while (d > ((base - tMin) * tMax) >> 1) {
      d = Math.floor(d / (base - tMin));
      k += base;
    }
    return k + Math.floor(((base - tMin + 1) * d) / (d + skew));
  };
  for (let idx = b > 0 ? b + 1 : 0; idx < input.length; ) {
    const oldi = i;
    for (let w = 1, k = base; ; k += base) {
      const d = digit(input.charCodeAt(idx++));
      if (d >= base) throw new Error("bad punycode");
      i += d * w;
      const t = k <= bias ? tMin : k >= bias + tMax ? tMax : k - bias;
      if (d < t) break;
      w *= base - t;
    }
    bias = adapt(i - oldi, out.length + 1, oldi === 0);
    n += Math.floor(i / (out.length + 1));
    i %= out.length + 1;
    out.splice(i++, 0, n);
  }
  return String.fromCodePoint(...out);
}

export function parseUrl(input: string): ParsedUrl {
  const u = toUrl(input);
  const notes: string[] = [];
  if (!/^[a-z][a-z0-9+.-]*:/i.test(input.trim())) notes.push("No scheme was given, so https:// was assumed.");
  if (/\s/.test(input.trim())) notes.push("The URL contains spaces; browsers send them as %20.");
  if (u.username || u.password) notes.push("The URL contains a user name or password. Don't share links like this.");
  if (u.protocol === "http:") notes.push("Plain http: the page isn't encrypted in transit.");
  const params = [...u.searchParams.entries()];
  const dupes = [...new Set(params.map(([k]) => k).filter((k, i, a) => a.indexOf(k) !== i))];
  if (dupes.length) notes.push(`Repeated parameter${dupes.length > 1 ? "s" : ""}: ${dupes.join(", ")}. Servers differ on which value they use.`);
  const tracking = params.filter(([k]) => isTracking(k)).map(([k]) => k);
  if (tracking.length) notes.push(`Tracking parameters: ${tracking.join(", ")}.`);
  const host = u.hostname;
  return {
    href: u.href,
    protocol: u.protocol,
    username: decodeURIComponent(u.username),
    password: u.password ? "•".repeat(Math.min(8, u.password.length)) : "",
    hostname: host,
    port: u.port,
    defaultPort: DEFAULT_PORTS[u.protocol] ?? "",
    pathname: u.pathname,
    segments: u.pathname.split("/").filter(Boolean).map(safeDecode),
    search: u.search,
    params,
    hash: u.hash,
    origin: u.origin,
    unicodeHost: punyToUnicode(host),
    tld: /^\d+\.\d+\.\d+\.\d+$|^\[/.test(host) ? "" : host.split(".").pop() ?? "",
    notes,
  };
}

export const safeDecode = (s: string) => {
  try {
    return decodeURIComponent(s.replace(/\+/g, " "));
  } catch {
    return s;
  }
};

// ── Tracking parameters ──────────────────────────────────────────────────

/** Exact names of click IDs and analytics parameters added by ad and email platforms. */
export const TRACKING_EXACT = [
  "fbclid", "gclid", "gclsrc", "dclid", "gbraid", "wbraid", "msclkid", "yclid", "twclid", "ttclid", "li_fat_id", "igshid", "igsh", "mc_cid", "mc_eid", "_hsenc", "_hsmi", "__hssc", "__hstc", "__hsfp", "hsCtaTracking",
  "mkt_tok", "oly_anon_id", "oly_enc_id", "vero_id", "vero_conv", "_openstat", "ref_src", "ref_url", "s_cid", "ScCid", "spm", "scm", "epik", "_ga", "_gl", "rb_clickid", "wickedid", "ncid", "sr_share", "si", "srsltid",
];
const TRACKING_PREFIX = ["utm_", "pk_", "mtm_", "piwik_", "matomo_", "hsa_", "ga_", "vero_", "trk_", "_branch_"];

export const isTracking = (k: string) => {
  const l = k.toLowerCase();
  return TRACKING_EXACT.some((t) => t.toLowerCase() === l) || TRACKING_PREFIX.some((p) => l.startsWith(p));
};
export const isUtm = (k: string) => k.toLowerCase().startsWith("utm_");

export interface CleanOptions {
  /** "utm" removes only utm_*; "tracking" removes all known trackers; "all" removes the whole query. */
  scope: "utm" | "tracking" | "all";
  keep: string;
  removeHash: boolean;
  /** Turn Google/Facebook/Outlook redirect links into the real destination. */
  unwrap: boolean;
  /** Also strip AMP and mobile "m." variants. */
  canonical: boolean;
}

const REDIRECT_PARAMS: [RegExp, string][] = [
  [/(^|\.)google\.[a-z.]+$/, "url"],
  [/(^|\.)google\.[a-z.]+$/, "q"],
  [/^l\.facebook\.com$|^lm\.facebook\.com$/, "u"],
  [/safelinks\.protection\.outlook\.com$/, "url"],
  [/^out\.reddit\.com$/, "url"],
  [/^t\.umblr\.com$/, "z"],
  [/^www\.youtube\.com$/, "q"],
  [/^l\.instagram\.com$/, "u"],
  [/^lnkd\.in$/, "url"],
];

function unwrapRedirect(u: URL): URL | null {
  const host = u.hostname;
  for (const [re, key] of REDIRECT_PARAMS) {
    if (!re.test(host)) continue;
    if (/youtube/.test(host) && !u.pathname.startsWith("/redirect")) continue;
    if (/google/.test(host) && !/^\/(url|imgres|aclk)/.test(u.pathname)) continue;
    const v = u.searchParams.get(key);
    if (v && /^https?:\/\//i.test(v)) {
      try {
        return new URL(v);
      } catch {
        return null;
      }
    }
  }
  return null;
}

export function cleanUrl(input: string, o: CleanOptions): { url: string; removed: string[]; unwrapped: boolean } {
  let u = toUrl(input);
  let unwrapped = false;
  if (o.unwrap) {
    for (let i = 0; i < 3; i++) {
      const next = unwrapRedirect(u);
      if (!next) break;
      u = next;
      unwrapped = true;
    }
  }
  const keep = new Set(o.keep.split(",").map((s) => s.trim().toLowerCase()).filter(Boolean));
  const removed: string[] = [];
  const next = new URLSearchParams();
  for (const [k, v] of u.searchParams) {
    const l = k.toLowerCase();
    const drop = !keep.has(l) && (o.scope === "all" || (o.scope === "tracking" ? isTracking(k) : isUtm(k)));
    if (drop) removed.push(k);
    else next.append(k, v);
  }
  const qs = next.toString();
  u.search = qs ? `?${qs}` : "";
  if (o.removeHash && u.hash) {
    removed.push(u.hash);
    u.hash = "";
  }
  if (o.canonical) {
    if (u.pathname.endsWith("/amp") || u.pathname.endsWith("/amp/")) u.pathname = u.pathname.replace(/\/amp\/?$/, "/");
    if (u.searchParams.has("amp")) u.searchParams.delete("amp");
    if (u.hostname.startsWith("m.") || u.hostname.startsWith("amp.")) u.hostname = u.hostname.replace(/^(m|amp)\./, "www.");
    if (u.hostname.endsWith(".cdn.ampproject.org")) {
      const m = u.pathname.match(/^\/c\/(s\/)?(.+)$/);
      if (m) u = new URL(`${m[1] ? "https" : "http"}://${m[2]}`);
    }
  }
  return { url: u.href, removed, unwrapped };
}

// ── UTM builder ──────────────────────────────────────────────────────────

export interface UtmFields {
  url: string;
  source: string;
  medium: string;
  campaign: string;
  term: string;
  content: string;
  id: string;
  lowercase: boolean;
  spaces: "underscore" | "dash" | "plus" | "keep";
}

export function buildUtm(f: UtmFields): { url: string; warnings: string[] } {
  const u = toUrl(f.url);
  const warnings: string[] = [];
  const tidy = (v: string) => {
    let s = v.trim();
    if (f.lowercase) s = s.toLowerCase();
    if (f.spaces === "underscore") s = s.replace(/\s+/g, "_");
    else if (f.spaces === "dash") s = s.replace(/\s+/g, "-");
    return s;
  };
  const pairs: [string, string][] = [
    ["utm_source", f.source],
    ["utm_medium", f.medium],
    ["utm_campaign", f.campaign],
    ["utm_id", f.id],
    ["utm_term", f.term],
    ["utm_content", f.content],
  ];
  for (const [k] of pairs) u.searchParams.delete(k);
  for (const [k, v] of pairs) if (v.trim()) u.searchParams.set(k, tidy(v));
  if (!f.source.trim()) warnings.push("Add a source (utm_source): Google Analytics needs it to attribute the visit.");
  if (!f.medium.trim()) warnings.push("Add a medium (utm_medium), like email, cpc or social.");
  if (!f.campaign.trim() && !f.id.trim()) warnings.push("Add a campaign name or ID so the visits are grouped.");
  if (/[A-Z]/.test(f.source + f.medium + f.campaign) && !f.lowercase) warnings.push("UTM values are case-sensitive: Email and email show up as two sources.");
  let href = u.href;
  if (f.spaces === "plus") href = href.replace(/%20/g, "+");
  return { url: href, warnings };
}

export const UTM_PRESETS: { label: string; source: string; medium: string }[] = [
  { label: "Newsletter", source: "newsletter", medium: "email" },
  { label: "Facebook post", source: "facebook", medium: "social" },
  { label: "Instagram bio", source: "instagram", medium: "social" },
  { label: "WhatsApp", source: "whatsapp", medium: "social" },
  { label: "LinkedIn", source: "linkedin", medium: "social" },
  { label: "Google Ads", source: "google", medium: "cpc" },
  { label: "QR code", source: "qr", medium: "offline" },
  { label: "SMS", source: "sms", medium: "sms" },
];

// ── Query strings ────────────────────────────────────────────────────────

export interface QueryParam {
  key: string;
  value: string;
}

/** Splits "a=1&b=2", "?a=1", or a whole URL into decoded pairs, keeping order and repeats. */
export function parseQuery(input: string): { params: QueryParam[]; base: string } {
  const s = input.trim();
  let base = "";
  let qs = s;
  const q = s.indexOf("?");
  if (q >= 0) {
    base = s.slice(0, q);
    qs = s.slice(q + 1);
  } else if (/^[a-z][a-z0-9+.-]*:\/\//i.test(s)) {
    base = s;
    qs = "";
  }
  const hash = qs.indexOf("#");
  if (hash >= 0) qs = qs.slice(0, hash);
  const params = qs
    .split("&")
    .filter(Boolean)
    .map((p) => {
      const i = p.indexOf("=");
      return i < 0 ? { key: safeDecode(p), value: "" } : { key: safeDecode(p.slice(0, i)), value: safeDecode(p.slice(i + 1)) };
    });
  return { params, base };
}

/** Turns repeated keys and a[b] / a[] brackets into a nested object, like PHP, Rails and qs do. */
export function queryToObject(params: QueryParam[]): Record<string, unknown> {
  const root: Record<string, unknown> = {};
  for (const { key, value } of params) {
    const m = key.match(/^([^[\]]+)((?:\[[^[\]]*\])*)$/);
    if (!m || !m[2]) {
      const prev = root[key];
      root[key] = prev === undefined ? value : Array.isArray(prev) ? [...prev, value] : [prev, value];
      continue;
    }
    const path = [m[1], ...[...m[2].matchAll(/\[([^[\]]*)\]/g)].map((x) => x[1])];
    let cur: Record<string, unknown> | unknown[] = root;
    path.forEach((part, i) => {
      const last = i === path.length - 1;
      const nextIsArray = path[i + 1] === "" || /^\d+$/.test(path[i + 1] ?? "x");
      if (Array.isArray(cur)) {
        if (part === "") {
          if (last) cur.push(value);
          else {
            const child = nextIsArray ? [] : {};
            cur.push(child);
            cur = child;
          }
          return;
        }
        const idx = Number(part);
        if (last) cur[idx] = value;
        else cur = (cur[idx] ??= nextIsArray ? [] : {}) as Record<string, unknown> | unknown[];
        return;
      }
      const obj = cur as Record<string, unknown>;
      if (last) obj[part] = value;
      else {
        if (typeof obj[part] !== "object" || obj[part] === null) obj[part] = nextIsArray ? [] : {};
        cur = obj[part] as Record<string, unknown> | unknown[];
      }
    });
  }
  return root;
}

export type Encoding = "rfc3986" | "form";

export const encodeParam = (s: string, e: Encoding) => (e === "form" ? encodeURIComponent(s).replace(/%20/g, "+") : encodeURIComponent(s).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`));

export function buildQuery(params: QueryParam[], o: { encoding: Encoding; skipEmpty: boolean; sort: boolean }): string {
  let list = params.filter((p) => p.key.trim() && (!o.skipEmpty || p.value !== ""));
  if (o.sort) list = [...list].sort((a, b) => a.key.localeCompare(b.key));
  return list.map((p) => `${encodeParam(p.key, o.encoding)}=${encodeParam(p.value, o.encoding)}`).join("&");
}

/** Flattens a JSON object into bracketed keys: {a: {b: 1}, c: [1, 2]} → a[b]=1&c[]=1&c[]=2 (or c=1&c=2). */
export function objectToParams(obj: unknown, arrays: "brackets" | "repeat" | "index" | "comma", prefix = ""): QueryParam[] {
  if (obj === null || obj === undefined) return prefix ? [{ key: prefix, value: "" }] : [];
  if (Array.isArray(obj)) {
    if (arrays === "comma" && obj.every((x) => x === null || typeof x !== "object")) return [{ key: prefix, value: obj.join(",") }];
    return obj.flatMap((x, i) => objectToParams(x, arrays, arrays === "repeat" ? prefix : arrays === "index" ? `${prefix}[${i}]` : `${prefix}[]`));
  }
  if (typeof obj === "object") return Object.entries(obj as Record<string, unknown>).flatMap(([k, v]) => objectToParams(v, arrays, prefix ? `${prefix}[${k}]` : k));
  return [{ key: prefix, value: String(obj) }];
}

// ── GitHub URLs ──────────────────────────────────────────────────────────

export interface GitHubInfo {
  owner: string;
  repo: string;
  kind: "repo" | "file" | "folder" | "raw" | "issue" | "pull" | "commit" | "release" | "gist" | "user" | "compare" | "actions" | "discussion";
  ref?: string;
  path?: string;
  number?: number;
  sha?: string;
  lines?: string;
  links: [string, string][];
}

export function parseGitHub(input: string): GitHubInfo {
  const s = input.trim();
  // git@github.com:owner/repo.git
  const ssh = s.match(/^(?:ssh:\/\/)?git@github\.com[:/]([^/]+)\/([^/\s]+?)(?:\.git)?\/?$/);
  const u = ssh ? new URL(`https://github.com/${ssh[1]}/${ssh[2]}`) : toUrl(s);
  const host = u.hostname.replace(/^www\./, "");
  let parts = u.pathname.split("/").filter(Boolean).map(safeDecode);
  const lines = u.hash.match(/^#L(\d+)(?:-L(\d+))?/);
  const lineRef = lines ? (lines[2] ? `${lines[1]}-${lines[2]}` : lines[1]) : undefined;

  if (host === "gist.github.com" || host === "gist.githubusercontent.com") {
    const [owner, id] = parts;
    return { owner: owner ?? "", repo: id ?? "", kind: "gist", links: [["Gist", `https://gist.github.com/${owner}/${id}`], ["Clone (HTTPS)", `https://gist.github.com/${id}.git`], ["Raw (latest)", `https://gist.githubusercontent.com/${owner}/${id}/raw`]] };
  }

  let kind: GitHubInfo["kind"] = "repo";
  let ref: string | undefined;
  let path: string | undefined;
  let number: number | undefined;
  let sha: string | undefined;
  let owner = "";
  let repo = "";

  if (host === "raw.githubusercontent.com") {
    [owner, repo] = parts;
    // /owner/repo/refs/heads/main/path or /owner/repo/main/path
    let rest = parts.slice(2);
    if (rest[0] === "refs" && (rest[1] === "heads" || rest[1] === "tags")) rest = rest.slice(2);
    ref = rest[0];
    path = rest.slice(1).join("/");
    kind = "raw";
  } else if (host === "api.github.com") {
    if (parts[0] === "repos") parts = parts.slice(1);
    [owner, repo] = parts;
    if (parts[2] === "contents") {
      kind = "file";
      path = parts.slice(3).join("/");
      ref = u.searchParams.get("ref") ?? undefined;
    }
  } else if (host === "github.com") {
    [owner, repo] = parts;
    repo = repo?.replace(/\.git$/, "") ?? "";
    const section = parts[2];
    if (!repo) kind = "user";
    else if (section === "blob" || section === "tree" || section === "raw" || section === "blame") {
      kind = section === "tree" ? "folder" : "file";
      ref = parts[3];
      path = parts.slice(4).join("/");
    } else if (section === "issues" && parts[3]) {
      kind = "issue";
      number = Number(parts[3]);
    } else if (section === "pull" && parts[3]) {
      kind = "pull";
      number = Number(parts[3]);
    } else if (section === "commit" && parts[3]) {
      kind = "commit";
      sha = parts[3];
    } else if (section === "releases") {
      kind = "release";
      ref = parts[3] === "tag" ? parts[4] : undefined;
    } else if (section === "compare") kind = "compare";
    else if (section === "actions") kind = "actions";
    else if (section === "discussions" && parts[3]) {
      kind = "discussion";
      number = Number(parts[3]);
    }
  } else throw new Error("That isn't a GitHub URL. Paste a link to github.com, raw.githubusercontent.com, api.github.com or gist.github.com.");

  if (!owner) throw new Error("This GitHub URL doesn't name a user or repository.");
  const R = `https://github.com/${owner}/${repo}`;
  const links: [string, string][] = [];
  if (kind === "user") links.push(["Profile", `https://github.com/${owner}`], ["API", `https://api.github.com/users/${owner}`], ["Repositories (API)", `https://api.github.com/users/${owner}/repos`]);
  else {
    links.push(["Repository", R], ["Clone (HTTPS)", `${R}.git`], ["Clone (SSH)", `git@github.com:${owner}/${repo}.git`], ["API", `https://api.github.com/repos/${owner}/${repo}`]);
    if ((kind === "file" || kind === "raw") && path) {
      const r = ref ?? "HEAD";
      links.push(["File on GitHub", `${R}/blob/${r}/${path}${lineRef ? `#L${lineRef.replace("-", "-L")}` : ""}`], ["Raw file", `https://raw.githubusercontent.com/${owner}/${repo}/${r}/${path}`], ["Contents API", `https://api.github.com/repos/${owner}/${repo}/contents/${path}${ref ? `?ref=${ref}` : ""}`], ["jsDelivr CDN", `https://cdn.jsdelivr.net/gh/${owner}/${repo}@${r}/${path}`], ["History", `${R}/commits/${r}/${path}`], ["Blame", `${R}/blame/${r}/${path}`]);
    }
    if (kind === "folder") links.push(["Folder", `${R}/tree/${ref}/${path ?? ""}`], ["Download ZIP of branch", `${R}/archive/refs/heads/${ref}.zip`]);
    if (kind === "repo") links.push(["Download ZIP (default branch)", `${R}/archive/HEAD.zip`], ["Issues", `${R}/issues`], ["Pull requests", `${R}/pulls`], ["Releases", `${R}/releases`]);
    if (kind === "issue" || kind === "pull") links.push([kind === "issue" ? "Issue" : "Pull request", `${R}/${kind === "issue" ? "issues" : "pull"}/${number}`], ["API", `https://api.github.com/repos/${owner}/${repo}/${kind === "issue" ? "issues" : "pulls"}/${number}`]);
    if (kind === "pull") links.push(["Diff", `${R}/pull/${number}.diff`], ["Patch", `${R}/pull/${number}.patch`]);
    if (kind === "commit") links.push(["Commit", `${R}/commit/${sha}`], ["Diff", `${R}/commit/${sha}.diff`], ["Patch", `${R}/commit/${sha}.patch`], ["Browse files at this commit", `${R}/tree/${sha}`]);
    if (kind === "release" && ref) links.push(["Release", `${R}/releases/tag/${ref}`], ["Source (ZIP)", `${R}/archive/refs/tags/${ref}.zip`], ["Source (tar.gz)", `${R}/archive/refs/tags/${ref}.tar.gz`]);
  }
  return { owner, repo, kind, ref, path, number, sha, lines: lineRef, links };
}
