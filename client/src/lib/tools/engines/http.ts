/**
 * HTTP requests as data: parse a cURL command, and write the same request
 * as cURL, fetch, axios, HTTPie, Python requests, Node, PHP and Go.
 */

export interface RequestSpec {
  method: string;
  url: string;
  headers: [string, string][];
  /** Raw body text (JSON, form-encoded or plain). */
  body: string;
  /** multipart/form-data fields (-F). A value starting with @ is a file path. */
  form: [string, string][];
  basicAuth?: { user: string; pass: string };
  insecure: boolean;
  followRedirects: boolean;
  compressed: boolean;
  timeout?: number;
  /** cURL options that have no equivalent here, so the user knows they were dropped. */
  ignored: string[];
}

export const emptyRequest = (): RequestSpec => ({ method: "GET", url: "", headers: [], body: "", form: [], insecure: false, followRedirects: false, compressed: false, ignored: [] });

/** Splits a shell command into words, honouring '…', "…", $'…', backslash escapes and line continuations. */
export function shellWords(cmd: string): string[] {
  const s = cmd.replace(/\\\r?\n/g, " ").replace(/\^\r?\n/g, " ");
  const out: string[] = [];
  let cur = "";
  let has = false;
  let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (/\s/.test(c)) {
      if (has) out.push(cur);
      cur = "";
      has = false;
      i++;
      continue;
    }
    has = true;
    if (c === "'") {
      const end = s.indexOf("'", i + 1);
      if (end < 0) throw new Error("A ' quote is never closed.");
      cur += s.slice(i + 1, end);
      i = end + 1;
      continue;
    }
    if (c === "$" && s[i + 1] === "'") {
      let j = i + 2;
      while (j < s.length && s[j] !== "'") {
        if (s[j] === "\\" && j + 1 < s.length) {
          const e = s[j + 1];
          cur += e === "n" ? "\n" : e === "t" ? "\t" : e === "r" ? "\r" : e === "\\" ? "\\" : e === "'" ? "'" : e === '"' ? '"' : `\\${e}`;
          j += 2;
        } else cur += s[j++];
      }
      i = j + 1;
      continue;
    }
    if (c === '"') {
      let j = i + 1;
      while (j < s.length && s[j] !== '"') {
        if (s[j] === "\\" && /["\\$`]/.test(s[j + 1] ?? "")) {
          cur += s[j + 1];
          j += 2;
        } else cur += s[j++];
      }
      if (j >= s.length) throw new Error('A " quote is never closed.');
      i = j + 1;
      continue;
    }
    if (c === "\\" && i + 1 < s.length) {
      cur += s[i + 1];
      i += 2;
      continue;
    }
    cur += c;
    i++;
  }
  if (has) out.push(cur);
  return out;
}

const WITH_VALUE = new Set(["-X", "--request", "-H", "--header", "-d", "--data", "--data-raw", "--data-binary", "--data-ascii", "--data-urlencode", "-F", "--form", "--form-string", "-u", "--user", "-A", "--user-agent", "-e", "--referer", "-b", "--cookie", "-m", "--max-time", "--connect-timeout", "-o", "--output", "-x", "--proxy", "--url", "-T", "--upload-file", "-c", "--cookie-jar", "--cacert", "--cert", "--key", "-w", "--write-out", "--retry", "--resolve", "--json", "-r", "--range", "--oauth2-bearer"]);

export function parseCurl(command: string): RequestSpec {
  let words = shellWords(command.trim());
  if (!words.length) throw new Error("Paste a curl command.");
  if (words[0].toLowerCase() === "curl" || words[0].toLowerCase().endsWith("/curl") || words[0].toLowerCase() === "curl.exe") words = words.slice(1);
  else throw new Error("The command should start with curl.");
  const r = emptyRequest();
  const data: string[] = [];
  let forceGet = false;
  let explicitMethod = "";
  let jsonFlag = false;
  const setHeader = (k: string, v: string) => r.headers.push([k, v]);

  for (let i = 0; i < words.length; i++) {
    let w = words[i];
    let val: string | undefined;
    // --opt=value
    if (w.startsWith("--") && w.includes("=")) {
      const eq = w.indexOf("=");
      val = w.slice(eq + 1);
      w = w.slice(0, eq);
    } else if (/^-[A-Za-z]./.test(w) && WITH_VALUE.has(w.slice(0, 2))) {
      // -XPOST, -H'…'
      val = w.slice(2);
      w = w.slice(0, 2);
    } else if (/^-[A-Za-z]{2,}$/.test(w)) {
      // Bundled short flags: -sSL, -kL
      const flags = w.slice(1).split("");
      const last = `-${flags[flags.length - 1]}`;
      if (WITH_VALUE.has(last)) {
        words.splice(i + 1, 0, ...flags.slice(0, -1).map((f) => `-${f}`));
        w = last;
      } else {
        words.splice(i + 1, 0, ...flags.slice(1).map((f) => `-${f}`));
        w = `-${flags[0]}`;
      }
    }
    const next = () => {
      if (val !== undefined) return val;
      const v = words[++i];
      if (v === undefined) throw new Error(`${w} needs a value after it.`);
      return v;
    };
    switch (w) {
      case "-X":
      case "--request":
        explicitMethod = next().toUpperCase();
        break;
      case "-H":
      case "--header": {
        const h = next();
        const c = h.indexOf(":");
        if (c > 0) setHeader(h.slice(0, c).trim(), h.slice(c + 1).trim());
        else if (h.endsWith(";")) setHeader(h.slice(0, -1).trim(), "");
        break;
      }
      case "-d":
      case "--data":
      case "--data-ascii":
      case "--data-raw":
      case "--data-binary": {
        const v = next();
        if (v.startsWith("@") && w !== "--data-raw") r.ignored.push(`${w} ${v} (reads a file; paste its contents instead)`);
        data.push(w === "-d" || w === "--data" || w === "--data-ascii" ? v.replace(/\r?\n/g, "") : v);
        break;
      }
      case "--json":
        jsonFlag = true;
        data.push(next());
        break;
      case "--data-urlencode": {
        const v = next();
        const eq = v.indexOf("=");
        data.push(eq >= 0 ? `${v.slice(0, eq)}=${encodeURIComponent(v.slice(eq + 1))}` : encodeURIComponent(v));
        break;
      }
      case "-F":
      case "--form":
      case "--form-string": {
        const v = next();
        const eq = v.indexOf("=");
        r.form.push(eq >= 0 ? [v.slice(0, eq), v.slice(eq + 1)] : [v, ""]);
        break;
      }
      case "-u":
      case "--user": {
        const v = next();
        const c = v.indexOf(":");
        r.basicAuth = c >= 0 ? { user: v.slice(0, c), pass: v.slice(c + 1) } : { user: v, pass: "" };
        break;
      }
      case "--oauth2-bearer":
        setHeader("Authorization", `Bearer ${next()}`);
        break;
      case "-A":
      case "--user-agent":
        setHeader("User-Agent", next());
        break;
      case "-e":
      case "--referer":
        setHeader("Referer", next());
        break;
      case "-b":
      case "--cookie": {
        const v = next();
        if (v.includes("=")) setHeader("Cookie", v);
        else r.ignored.push(`${w} ${v} (cookie file)`);
        break;
      }
      case "-G":
      case "--get":
        forceGet = true;
        break;
      case "-I":
      case "--head":
        explicitMethod = "HEAD";
        break;
      case "-k":
      case "--insecure":
        r.insecure = true;
        break;
      case "-L":
      case "--location":
        r.followRedirects = true;
        break;
      case "--compressed":
        r.compressed = true;
        break;
      case "-m":
      case "--max-time":
        r.timeout = Number(next());
        break;
      case "--url":
        r.url = next();
        break;
      case "-s":
      case "--silent":
      case "-S":
      case "--show-error":
      case "-v":
      case "--verbose":
      case "-i":
      case "--include":
      case "-f":
      case "--fail":
      case "--fail-with-body":
      case "-#":
      case "--progress-bar":
      case "-N":
      case "--no-buffer":
      case "-g":
      case "--globoff":
      case "--http1.1":
      case "--http2":
      case "--http2-prior-knowledge":
      case "--http3":
      case "-0":
      case "--http1.0":
        break;
      default:
        if (w.startsWith("-")) {
          if (WITH_VALUE.has(w)) r.ignored.push(`${w} ${next()}`);
          else r.ignored.push(w);
        } else if (!r.url) r.url = w;
        else r.ignored.push(w);
    }
  }
  if (!r.url) throw new Error("No URL found in the command.");
  if (!/^[a-z]+:\/\//i.test(r.url)) r.url = `http://${r.url}`;
  if (jsonFlag) {
    if (!hasHeader(r, "content-type")) setHeader("Content-Type", "application/json");
    if (!hasHeader(r, "accept")) setHeader("Accept", "application/json");
  }
  if (forceGet && data.length) {
    const u = new URL(r.url);
    for (const d of data) for (const p of d.split("&")) if (p) u.search += `${u.search ? "&" : "?"}${p}`;
    r.url = u.href.replace("?&", "?");
  } else if (data.length) {
    r.body = data.join("&");
    if (!hasHeader(r, "content-type") && !r.form.length) setHeader("Content-Type", "application/x-www-form-urlencoded");
  }
  r.method = explicitMethod || (r.body || r.form.length ? "POST" : "GET");
  return r;
}

export const hasHeader = (r: RequestSpec, name: string) => r.headers.some(([k]) => k.toLowerCase() === name.toLowerCase());
export const getHeader = (r: RequestSpec, name: string) => r.headers.find(([k]) => k.toLowerCase() === name.toLowerCase())?.[1];

const isJson = (r: RequestSpec) => {
  if (!r.body) return false;
  const ct = getHeader(r, "content-type") ?? "";
  if (ct.includes("json")) return true;
  if (ct) return false;
  try {
    const v = JSON.parse(r.body);
    return typeof v === "object" && v !== null;
  } catch {
    return false;
  }
};

const jsonBody = (r: RequestSpec): unknown => {
  try {
    return JSON.parse(r.body);
  } catch {
    return undefined;
  }
};

const isFormEncoded = (r: RequestSpec) => (getHeader(r, "content-type") ?? "").includes("x-www-form-urlencoded");
const formPairs = (body: string) =>
  body
    .split("&")
    .filter(Boolean)
    .map((p) => {
      const i = p.indexOf("=");
      const dec = (s: string) => {
        try {
          return decodeURIComponent(s.replace(/\+/g, " "));
        } catch {
          return s;
        }
      };
      return i < 0 ? [dec(p), ""] : [dec(p.slice(0, i)), dec(p.slice(i + 1))];
    }) as [string, string][];

// ── Writers ──────────────────────────────────────────────────────────────

const sq = (s: string) => (/^[A-Za-z0-9_@%+=:,./-]+$/.test(s) ? s : `'${s.replace(/'/g, `'\\''`)}'`);
const js = (s: string) => JSON.stringify(s);
const indentLines = (s: string, n: number) => s.replace(/\n/g, `\n${" ".repeat(n)}`);

export type Target = "curl" | "curl-windows" | "fetch" | "fetch-node" | "axios" | "httpie" | "python" | "php" | "go" | "powershell";
export const TARGETS: { value: Target; label: string }[] = [
  { value: "curl", label: "cURL" },
  { value: "fetch", label: "JavaScript fetch" },
  { value: "axios", label: "axios" },
  { value: "fetch-node", label: "Node.js (fetch)" },
  { value: "python", label: "Python requests" },
  { value: "httpie", label: "HTTPie" },
  { value: "php", label: "PHP cURL" },
  { value: "go", label: "Go net/http" },
  { value: "powershell", label: "PowerShell" },
  { value: "curl-windows", label: "cURL (Windows cmd)" },
];

export function toCurl(r: RequestSpec, o: { multiline?: boolean; windows?: boolean } = {}): string {
  const q = o.windows ? (s: string) => (/^[A-Za-z0-9_@%+=:,./-]+$/.test(s) ? s : `"${s.replace(/"/g, '\\"')}"`) : sq;
  const parts: string[] = ["curl"];
  if (r.method !== "GET" && !(r.method === "POST" && (r.body || r.form.length))) parts.push(`-X ${r.method}`);
  parts.push(q(r.url));
  for (const [k, v] of r.headers) parts.push(`-H ${q(`${k}: ${v}`)}`);
  if (r.basicAuth) parts.push(`-u ${q(`${r.basicAuth.user}:${r.basicAuth.pass}`)}`);
  for (const [k, v] of r.form) parts.push(`-F ${q(`${k}=${v}`)}`);
  if (r.body) parts.push(`--data-raw ${q(r.body)}`);
  if (r.followRedirects) parts.push("-L");
  if (r.insecure) parts.push("-k");
  if (r.compressed) parts.push("--compressed");
  if (r.timeout) parts.push(`--max-time ${r.timeout}`);
  const sep = o.multiline === false ? " " : o.windows ? " ^\n  " : " \\\n  ";
  return parts.join(sep);
}

export function toFetch(r: RequestSpec, o: { node?: boolean; async?: boolean } = {}): string {
  const headers = [...r.headers];
  if (r.basicAuth) headers.push(["Authorization", o.node ? `Basic \${Buffer.from(${js(`${r.basicAuth.user}:${r.basicAuth.pass}`)}).toString("base64")}` : `Basic \${btoa(${js(`${r.basicAuth.user}:${r.basicAuth.pass}`)})}`]);
  const lines: string[] = [];
  let pre = "";
  if (r.form.length) {
    pre = `const form = new FormData();\n${r.form.map(([k, v]) => (v.startsWith("@") ? `form.append(${js(k)}, fileInput.files[0]); // ${v.slice(1)}` : `form.append(${js(k)}, ${js(v)});`)).join("\n")}\n\n`;
    // The browser sets the multipart boundary; a hand-written Content-Type would break it.
    for (let i = headers.length - 1; i >= 0; i--) if (headers[i][0].toLowerCase() === "content-type") headers.splice(i, 1);
  }
  if (r.method !== "GET") lines.push(`method: ${js(r.method)},`);
  if (headers.length) lines.push(`headers: {\n${headers.map(([k, v]) => `  ${js(k)}: ${v.includes("${") ? `\`${v}\`` : js(v)},`).join("\n")}\n},`);
  if (r.form.length) lines.push("body: form,");
  else if (r.body) {
    const j = isJson(r) ? jsonBody(r) : undefined;
    lines.push(j !== undefined ? `body: JSON.stringify(${indentLines(JSON.stringify(j, null, 2), 0)}),` : isFormEncoded(r) ? `body: new URLSearchParams(${indentLines(JSON.stringify(Object.fromEntries(formPairs(r.body)), null, 2), 0)}),` : `body: ${js(r.body)},`);
  }
  if (r.followRedirects === false && o.node) lines.push(`redirect: "manual",`);
  if (r.timeout) lines.push(`signal: AbortSignal.timeout(${Math.round(r.timeout * 1000)}),`);
  const init = lines.length ? `, {\n  ${indentLines(lines.join("\n"), 2)}\n}` : "";
  const notes: string[] = [];
  if (r.insecure) notes.push(o.node ? "// -k: to skip TLS checks in Node, set NODE_TLS_REJECT_UNAUTHORIZED=0 (testing only)." : "// -k (skip TLS checks) has no fetch equivalent in the browser.");
  const call = `fetch(${js(r.url)}${init})`;
  const body = `const res = await ${call};\nif (!res.ok) throw new Error(\`HTTP \${res.status}\`);\nconst data = await res.${(getHeader(r, "accept") ?? "").includes("json") || isJson(r) ? "json" : "text"}();\nconsole.log(data);`;
  return `${notes.length ? `${notes.join("\n")}\n` : ""}${pre}${body}\n`;
}

export function toAxios(r: RequestSpec): string {
  const cfg: string[] = [`method: ${js(r.method.toLowerCase())},`, `url: ${js(r.url)},`];
  const headers = r.headers.filter(([k]) => !(r.form.length && k.toLowerCase() === "content-type"));
  if (headers.length) cfg.push(`headers: {\n${headers.map(([k, v]) => `  ${js(k)}: ${js(v)},`).join("\n")}\n},`);
  if (r.basicAuth) cfg.push(`auth: { username: ${js(r.basicAuth.user)}, password: ${js(r.basicAuth.pass)} },`);
  let pre = "";
  if (r.form.length) {
    pre = `const form = new FormData();\n${r.form.map(([k, v]) => (v.startsWith("@") ? `form.append(${js(k)}, fileInput.files[0]); // ${v.slice(1)}` : `form.append(${js(k)}, ${js(v)});`)).join("\n")}\n\n`;
    cfg.push("data: form,");
  } else if (r.body) {
    const j = isJson(r) ? jsonBody(r) : undefined;
    cfg.push(j !== undefined ? `data: ${JSON.stringify(j, null, 2)},` : isFormEncoded(r) ? `data: new URLSearchParams(${JSON.stringify(Object.fromEntries(formPairs(r.body)), null, 2)}),` : `data: ${js(r.body)},`);
  }
  if (r.timeout) cfg.push(`timeout: ${Math.round(r.timeout * 1000)},`);
  if (!r.followRedirects) cfg.push("// maxRedirects: 0, // in Node, to match curl without -L");
  if (r.insecure) cfg.push("// -k: in Node use httpsAgent: new https.Agent({ rejectUnauthorized: false }) (testing only)");
  return `import axios from "axios";\n\n${pre}const { data } = await axios({\n  ${indentLines(cfg.join("\n"), 2)}\n});\nconsole.log(data);\n`;
}

export function toHttpie(r: RequestSpec): string {
  const parts: string[] = ["http"];
  const json = isJson(r) && !r.form.length;
  const formEnc = isFormEncoded(r) && !!r.body;
  if (r.form.length || formEnc) parts.push(r.form.length ? "--multipart" : "--form");
  if (r.followRedirects) parts.push("--follow");
  if (r.insecure) parts.push("--verify=no");
  if (r.timeout) parts.push(`--timeout=${r.timeout}`);
  if (r.basicAuth) parts.push(`-a ${sq(`${r.basicAuth.user}:${r.basicAuth.pass}`)}`);
  parts.push(r.method, sq(r.url));
  for (const [k, v] of r.headers) {
    if (json && k.toLowerCase() === "content-type" && v.includes("json")) continue;
    if (formEnc && k.toLowerCase() === "content-type") continue;
    parts.push(sq(`${k}:${v}`));
  }
  let stdin = "";
  if (r.form.length) for (const [k, v] of r.form) parts.push(sq(v.startsWith("@") ? `${k}@${v.slice(1)}` : `${k}=${v}`));
  else if (formEnc) for (const [k, v] of formPairs(r.body)) parts.push(sq(`${k}=${v}`));
  else if (json) {
    const j = jsonBody(r);
    if (j && typeof j === "object" && !Array.isArray(j) && Object.values(j as object).every((v) => typeof v === "string")) for (const [k, v] of Object.entries(j as Record<string, string>)) parts.push(sq(`${k}=${v}`));
    else if (j && typeof j === "object" && !Array.isArray(j)) for (const [k, v] of Object.entries(j as Record<string, unknown>)) parts.push(typeof v === "string" ? sq(`${k}=${v}`) : sq(`${k}:=${JSON.stringify(v)}`));
    else stdin = r.body;
  } else if (r.body) stdin = r.body;
  const cmd = parts.join(" ");
  return stdin ? `echo ${sq(stdin)} | ${cmd}` : cmd;
}

const py = (s: string) => JSON.stringify(s);
const pyValue = (v: unknown, ind = 0): string => {
  const pad = " ".repeat(ind);
  if (v === null) return "None";
  if (v === true) return "True";
  if (v === false) return "False";
  if (typeof v === "string") return py(v);
  if (typeof v === "number") return String(v);
  if (Array.isArray(v)) return v.length ? `[\n${v.map((x) => `${pad}    ${pyValue(x, ind + 4)},`).join("\n")}\n${pad}]` : "[]";
  const e = Object.entries(v as Record<string, unknown>);
  return e.length ? `{\n${e.map(([k, x]) => `${pad}    ${py(k)}: ${pyValue(x, ind + 4)},`).join("\n")}\n${pad}}` : "{}";
};

export function toPython(r: RequestSpec): string {
  const lines = ["import requests", ""];
  const args = [py(r.url)];
  const json = isJson(r) && !r.form.length;
  const headers = r.headers.filter(([k, v]) => !(json && k.toLowerCase() === "content-type" && v.includes("json")) && !(r.form.length && k.toLowerCase() === "content-type"));
  if (headers.length) {
    lines.push(`headers = ${pyValue(Object.fromEntries(headers))}`);
    args.push("headers=headers");
  }
  if (r.form.length) {
    const files = r.form.filter(([, v]) => v.startsWith("@"));
    const fields = r.form.filter(([, v]) => !v.startsWith("@"));
    if (fields.length) {
      lines.push(`data = ${pyValue(Object.fromEntries(fields))}`);
      args.push("data=data");
    }
    if (files.length) {
      lines.push(`files = {\n${files.map(([k, v]) => `    ${py(k)}: open(${py(v.slice(1))}, "rb"),`).join("\n")}\n}`);
      args.push("files=files");
    }
  } else if (json) {
    lines.push(`payload = ${pyValue(jsonBody(r))}`);
    args.push("json=payload");
  } else if (isFormEncoded(r) && r.body) {
    lines.push(`data = ${pyValue(Object.fromEntries(formPairs(r.body)))}`);
    args.push("data=data");
  } else if (r.body) {
    lines.push(`data = ${py(r.body)}`);
    args.push("data=data");
  }
  if (r.basicAuth) args.push(`auth=(${py(r.basicAuth.user)}, ${py(r.basicAuth.pass)})`);
  if (r.insecure) args.push("verify=False");
  if (!r.followRedirects && r.method !== "GET") args.push("allow_redirects=False");
  args.push(`timeout=${r.timeout ?? 30}`);
  if (lines[lines.length - 1] !== "") lines.push("");
  const m = r.method.toLowerCase();
  const call = ["get", "post", "put", "patch", "delete", "head", "options"].includes(m) ? `requests.${m}(${args.join(", ")})` : `requests.request(${py(r.method)}, ${args.join(", ")})`;
  lines.push(`response = ${call}`, "response.raise_for_status()", (getHeader(r, "accept") ?? "").includes("json") || json ? "print(response.json())" : "print(response.text)");
  return `${lines.join("\n")}\n`;
}

export function toPhp(r: RequestSpec): string {
  const php = (s: string) => `'${s.replace(/\\/g, "\\\\").replace(/'/g, "\\'")}'`;
  const opts: string[] = [`CURLOPT_URL => ${php(r.url)}`, "CURLOPT_RETURNTRANSFER => true"];
  if (r.method !== "GET") opts.push(`CURLOPT_CUSTOMREQUEST => ${php(r.method)}`);
  if (r.headers.length) opts.push(`CURLOPT_HTTPHEADER => [\n${r.headers.map(([k, v]) => `        ${php(`${k}: ${v}`)},`).join("\n")}\n    ]`);
  if (r.form.length) opts.push(`CURLOPT_POSTFIELDS => [\n${r.form.map(([k, v]) => `        ${php(k)} => ${v.startsWith("@") ? `new CURLFile(${php(v.slice(1))})` : php(v)},`).join("\n")}\n    ]`);
  else if (r.body) opts.push(`CURLOPT_POSTFIELDS => ${php(r.body)}`);
  if (r.basicAuth) opts.push(`CURLOPT_USERPWD => ${php(`${r.basicAuth.user}:${r.basicAuth.pass}`)}`);
  if (r.followRedirects) opts.push("CURLOPT_FOLLOWLOCATION => true");
  if (r.insecure) opts.push("CURLOPT_SSL_VERIFYPEER => false", "CURLOPT_SSL_VERIFYHOST => 0");
  if (r.compressed) opts.push("CURLOPT_ENCODING => ''");
  opts.push(`CURLOPT_TIMEOUT => ${r.timeout ?? 30}`);
  return `<?php\n$ch = curl_init();\ncurl_setopt_array($ch, [\n    ${opts.join(",\n    ")},\n]);\n$response = curl_exec($ch);\nif ($response === false) {\n    throw new RuntimeException(curl_error($ch));\n}\n$status = curl_getinfo($ch, CURLINFO_HTTP_CODE);\ncurl_close($ch);\necho $response;\n`;
}

export function toGo(r: RequestSpec): string {
  const lines: string[] = ["package main", "", "import (", '\t"fmt"', '\t"io"', '\t"net/http"'];
  const hasBody = !!r.body && !r.form.length;
  if (hasBody) lines.push('\t"strings"');
  if (r.timeout) lines.push('\t"time"');
  if (r.insecure) lines.push('\t"crypto/tls"');
  lines.push(")", "", "func main() {");
  const bodyVar = hasBody ? `strings.NewReader(${"`"}${r.body.replace(/`/g, "` + \"`\" + `")}${"`"})` : "nil";
  lines.push(`\treq, err := http.NewRequest(${js(r.method)}, ${js(r.url)}, ${bodyVar})`, "\tif err != nil {", "\t\tpanic(err)", "\t}");
  for (const [k, v] of r.headers) lines.push(`\treq.Header.Set(${js(k)}, ${js(v)})`);
  if (r.basicAuth) lines.push(`\treq.SetBasicAuth(${js(r.basicAuth.user)}, ${js(r.basicAuth.pass)})`);
  if (r.form.length) lines.push("\t// multipart -F fields: build the body with mime/multipart.Writer");
  const client: string[] = [];
  if (r.timeout) client.push(`Timeout: ${r.timeout} * time.Second`);
  if (r.insecure) client.push("Transport: &http.Transport{TLSClientConfig: &tls.Config{InsecureSkipVerify: true}}");
  if (!r.followRedirects) client.push("CheckRedirect: func(req *http.Request, via []*http.Request) error { return http.ErrUseLastResponse }");
  lines.push(`\tclient := &http.Client{${client.length ? `\n\t\t${client.join(",\n\t\t")},\n\t` : ""}}`);
  lines.push("\tres, err := client.Do(req)", "\tif err != nil {", "\t\tpanic(err)", "\t}", "\tdefer res.Body.Close()", "\tbody, _ := io.ReadAll(res.Body)", '\tfmt.Println(res.Status)', "\tfmt.Println(string(body))", "}");
  return `${lines.join("\n")}\n`;
}

export function toPowerShell(r: RequestSpec): string {
  const ps = (s: string) => `'${s.replace(/'/g, "''")}'`;
  const lines: string[] = [];
  const headers = [...r.headers];
  if (r.basicAuth) headers.push(["Authorization", `Basic ${typeof btoa === "function" ? btoa(`${r.basicAuth.user}:${r.basicAuth.pass}`) : ""}`]);
  if (headers.length) lines.push(`$headers = @{\n${headers.map(([k, v]) => `    ${ps(k)} = ${ps(v)}`).join("\n")}\n}`);
  const args = [`-Uri ${ps(r.url)}`, `-Method ${r.method}`];
  if (headers.length) args.push("-Headers $headers");
  if (r.form.length) {
    lines.push(`$form = @{\n${r.form.map(([k, v]) => `    ${ps(k)} = ${v.startsWith("@") ? `Get-Item ${ps(v.slice(1))}` : ps(v)}`).join("\n")}\n}`);
    args.push("-Form $form");
  } else if (r.body) {
    lines.push(`$body = ${ps(r.body)}`);
    args.push("-Body $body");
  }
  if (r.insecure) args.push("-SkipCertificateCheck");
  if (r.timeout) args.push(`-TimeoutSec ${r.timeout}`);
  if (!r.followRedirects) args.push("-MaximumRedirection 0");
  lines.push(`$response = Invoke-RestMethod ${args.join(" ")}`, "$response");
  return `${lines.join("\n")}\n`;
}

export function toTarget(r: RequestSpec, t: Target): string {
  switch (t) {
    case "curl":
      return toCurl(r);
    case "curl-windows":
      return toCurl(r, { windows: true });
    case "fetch":
      return toFetch(r);
    case "fetch-node":
      return toFetch(r, { node: true });
    case "axios":
      return toAxios(r);
    case "httpie":
      return toHttpie(r);
    case "python":
      return toPython(r);
    case "php":
      return toPhp(r);
    case "go":
      return toGo(r);
    case "powershell":
      return toPowerShell(r);
  }
}

export const METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"];
