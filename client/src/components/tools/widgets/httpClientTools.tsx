"use client";

/**
 * HTTP client: send a request to any API and see the response. Requests go
 * from this browser through the sandboxed frame at /http-frame.html (the
 * only page allowed to reach other sites), never through our server.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Clock3, History, Plus, Send, Square, Trash2, X } from "lucide-react";
import type { ToolDef } from "@/lib/tools/registry";
import * as H from "@/lib/tools/engines/http";
import {
  buildRequest,
  explainFailure,
  extFor,
  formatMs,
  newRequest,
  pushHistory,
  splitUrl,
  STATUS_TEXT,
  statusTone,
  toSpec,
  viewBody,
  type AuthKind,
  type BodyKind,
  type ClientRequest,
  type Failure,
  type HistoryItem,
  type Row,
  withoutSecrets,
} from "@/lib/tools/engines/httpClient";
import { formatBytes } from "@/lib/tools/files";
import { NumberField, Segmented, Select, TextArea, TextInput, Toggle } from "../controls";
import { CopyButton, DownloadButton, Panel } from "../shells/parts";
import { Note, Working } from "./mediaKit";
import { cn } from "@/lib/cn";

const STORE = "fo:http-client";
const cell = "h-9 w-full rounded-md bg-sunken px-2 font-mono text-[12.5px] text-fg ring-1 ring-line-strong outline-none placeholder:text-fg-subtle focus:ring-2 focus:ring-brand-500";

interface Result {
  status: number;
  statusText: string;
  url: string;
  redirected: boolean;
  kind: string;
  headers: [string, string][];
  body: Uint8Array;
  ms: number;
  ttfb: number;
}

const EXAMPLES: { label: string; req: Partial<ClientRequest> }[] = [
  { label: "GET JSON", req: { method: "GET", url: "https://jsonplaceholder.typicode.com/todos/1" } },
  { label: "GET with query", req: { method: "GET", url: "https://jsonplaceholder.typicode.com/comments", params: [{ on: true, key: "postId", value: "1" }] } },
  {
    label: "POST JSON",
    req: { method: "POST", url: "https://jsonplaceholder.typicode.com/posts", bodyKind: "json", body: '{\n  "title": "Hello",\n  "body": "Sent from the Fusion Office HTTP client",\n  "userId": 1\n}' },
  },
  { label: "Image", req: { method: "GET", url: "https://httpbin.org/image/png" } },
];

// ── The sender frame ────────────────────────────────────────────────────

type FrameMsg =
  | { type: "ready" }
  | ({ type: "response"; id: number; body: ArrayBuffer } & Omit<Result, "body">)
  | { type: "error"; id: number; kind: "network" | "timeout" | "aborted" | "blocked"; message: string; ms: number };

function useSender() {
  const frame = useRef<HTMLIFrameElement>(null);
  const [ready, setReady] = useState(false);
  const pending = useRef(new Map<number, (m: FrameMsg) => void>());
  const nextId = useRef(1);

  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (!frame.current || e.source !== frame.current.contentWindow) return;
      const m = e.data as FrameMsg;
      if (m?.type === "ready") return setReady(true);
      if (m?.type === "response" || m?.type === "error") {
        pending.current.get(m.id)?.(m);
        pending.current.delete(m.id);
      }
    };
    window.addEventListener("message", onMessage);
    // The frame may have loaded (and said "ready") before this listener existed.
    frame.current?.contentWindow?.postMessage({ type: "ping" }, "*");
    return () => window.removeEventListener("message", onMessage);
  }, []);

  const send = useCallback((payload: Record<string, unknown>) => {
    const id = nextId.current++;
    const promise = new Promise<FrameMsg>((resolve) => {
      pending.current.set(id, resolve);
      // The frame is a sandboxed (opaque) origin, so it can only be addressed with "*"; it checks who's asking.
      frame.current?.contentWindow?.postMessage({ type: "send", id, ...payload }, "*");
    });
    return { id, promise };
  }, []);

  const cancel = useCallback((id: number) => frame.current?.contentWindow?.postMessage({ type: "cancel", id }, "*"), []);

  const element = <iframe ref={frame} src="/http-frame.html" sandbox="allow-scripts" title="HTTP request sender" onLoad={() => frame.current?.contentWindow?.postMessage({ type: "ping" }, "*")} className="hidden" aria-hidden="true" tabIndex={-1} />;
  return { element, ready, send, cancel };
}

// ── Editable key/value rows ─────────────────────────────────────────────

function Rows({ rows, setRows, keyLabel, valueLabel, keyHint, valueHint }: { rows: Row[]; setRows: (r: Row[]) => void; keyLabel: string; valueLabel: string; keyHint?: string; valueHint?: string }) {
  const list = rows.length ? rows : [];
  const patch = (i: number, p: Partial<Row>) => setRows(list.map((r, k) => (k === i ? { ...r, ...p } : r)));
  return (
    <div className="space-y-2">
      {list.map((r, i) => (
        <div key={i} className="flex items-center gap-2">
          <input type="checkbox" className="h-4 w-4 shrink-0 accent-brand-500" checked={r.on} onChange={(e) => patch(i, { on: e.target.checked })} aria-label={`Send ${r.key || `row ${i + 1}`}`} />
          <input className={cn(cell, "w-[38%]")} value={r.key} placeholder={keyHint ?? keyLabel} aria-label={keyLabel} onChange={(e) => patch(i, { key: e.target.value })} spellCheck={false} autoCapitalize="off" />
          <input className={cell} value={r.value} placeholder={valueHint ?? valueLabel} aria-label={valueLabel} onChange={(e) => patch(i, { value: e.target.value })} spellCheck={false} autoCapitalize="off" />
          <button type="button" className="btn btn-ghost btn-sm shrink-0" onClick={() => setRows(list.filter((_, k) => k !== i))} aria-label={`Remove ${r.key || `row ${i + 1}`}`}>
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      ))}
      <button type="button" className="btn btn-secondary btn-sm" onClick={() => setRows([...list, { on: true, key: "", value: "" }])}>
        <Plus className="h-3.5 w-3.5" aria-hidden="true" /> Add {keyLabel.toLowerCase()}
      </button>
    </div>
  );
}

const COMMON_HEADERS = ["Accept", "Authorization", "Content-Type", "Cache-Control", "If-None-Match", "User-Agent", "X-Requested-With"];

// ── The tool ────────────────────────────────────────────────────────────

type Tab = "params" | "headers" | "body" | "auth" | "settings";

function HttpClient() {
  const sender = useSender();
  const [req, setReq] = useState<ClientRequest>(newRequest);
  const [files, setFiles] = useState<File[]>([]);
  const [tab, setTab] = useState<Tab>("params");
  const [busy, setBusy] = useState<number | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [resTab, setResTab] = useState<"body" | "headers">("body");
  const [raw, setRaw] = useState(false);
  const [target, setTarget] = useState<H.Target>("curl");
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const set = (p: Partial<ClientRequest>) => setReq((r) => ({ ...r, ...p }));

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(STORE) ?? "null");
      if (saved?.history) setHistory(saved.history);
      if (saved?.last) setReq({ ...newRequest(), ...saved.last });
    } catch {
      /* private mode */
    }
  }, []);
  const save = (h: HistoryItem[], last: ClientRequest) => {
    try {
      localStorage.setItem(STORE, JSON.stringify({ history: h, last }));
    } catch {
      /* full or private */
    }
  };

  const built = useMemo(() => buildRequest(req), [req]);
  const spec = useMemo(() => toSpec(req, files.map((f) => f.name)), [req, files]);
  const code = useMemo(() => (built.url ? H.toTarget(spec, target) : ""), [spec, target, built.url]);
  const hasBody = !(req.method === "GET" || req.method === "HEAD");

  const run = async () => {
    if (built.errors.length || busy) return;
    if (req.bodyKind === "file" && !files[0]) return setFailure({ title: "Choose a file to send as the body.", reasons: [] });
    setFailure(null);
    setResult(null);
    const payload: Record<string, unknown> = { method: built.method, url: built.url, headers: built.headers, timeoutMs: (req.timeoutSec || 0) * 1000, follow: req.follow };
    if (req.bodyKind === "multipart") payload.multipart = [...req.fields.filter((f) => f.on && f.key.trim()).map((f) => [f.key.trim(), f.value]), ...files.map((f, i) => [`file${i ? i + 1 : ""}`, f, f.name])];
    else if (req.bodyKind === "file" && files[0]) payload.body = files[0];
    else if (built.body !== undefined) payload.body = built.body;
    const { id, promise } = sender.send(payload);
    setBusy(id);
    const m = await promise;
    setBusy(null);
    let status: number | undefined;
    if (m.type === "response") {
      status = m.status;
      setResult({ ...m, body: new Uint8Array(m.body) });
      setResTab("body");
    } else if (m.type === "error") {
      setFailure(explainFailure(m.kind, built.url, location.protocol));
    }
    const safe = withoutSecrets(req);
    const h = pushHistory(history, { at: Date.now(), method: built.method, url: withoutSecrets({ ...req, url: built.url }).url, status, request: safe });
    setHistory(h);
    save(h, safe);
  };

  const pasteUrl = (url: string) => {
    // A pasted cURL command fills the whole form.
    if (/^\s*curl\s/i.test(url)) {
      try {
        const c = H.parseCurl(url);
        const { base, params } = splitUrl(c.url);
        const ct = H.getHeader(c, "content-type") ?? "";
        setReq({
          ...newRequest(),
          method: c.method,
          url: base,
          params,
          headers: c.headers.map(([key, value]) => ({ on: true, key, value })),
          bodyKind: c.form.length ? "multipart" : c.body ? (/json/.test(ct) ? "json" : /urlencoded/.test(ct) ? "text" : "text") : "none",
          body: c.body,
          fields: c.form.filter(([, v]) => !v.startsWith("@")).map(([key, value]) => ({ on: true, key, value })),
          auth: c.basicAuth ? "basic" : "none",
          user: c.basicAuth?.user ?? "",
          pass: c.basicAuth?.pass ?? "",
          follow: c.followRedirects,
        });
        return;
      } catch {
        /* not a cURL command after all */
      }
    }
    const { base, params } = splitUrl(url);
    if (params.length) set({ url: base, params: [...req.params, ...params] });
    else set({ url });
  };

  const counts: Record<Tab, number> = {
    params: req.params.filter((p) => p.on && p.key).length,
    headers: req.headers.filter((p) => p.on && p.key).length,
    body: req.bodyKind === "none" ? 0 : 1,
    auth: req.auth === "none" ? 0 : 1,
    settings: 0,
  };

  return (
    <div className="space-y-4">
      {sender.element}
      <div className="card flex flex-wrap items-center gap-2 p-3">
        <select aria-label="Method" className="h-10 rounded-lg bg-sunken px-2 font-mono text-[13px] font-semibold text-fg ring-1 ring-line-strong outline-none focus:ring-2 focus:ring-brand-500" value={req.method} onChange={(e) => set({ method: e.target.value, ...(e.target.value === "GET" || e.target.value === "HEAD" ? { bodyKind: "none" as BodyKind } : {}) })}>
          {H.METHODS.map((m) => (
            <option key={m}>{m}</option>
          ))}
        </select>
        <input
          aria-label="URL"
          className="h-10 min-w-0 flex-1 rounded-lg bg-sunken px-3 font-mono text-[13px] text-fg ring-1 ring-line-strong outline-none placeholder:text-fg-subtle focus:ring-2 focus:ring-brand-500"
          placeholder="https://api.example.com/v1/items, or paste a cURL command"
          value={req.url}
          spellCheck={false}
          autoCapitalize="off"
          onChange={(e) => set({ url: e.target.value })}
          onPaste={(e) => {
            const t = e.clipboardData.getData("text");
            if (/^\s*curl\s/i.test(t) || /\?/.test(t)) {
              e.preventDefault();
              pasteUrl(t.trim());
            }
          }}
          onKeyDown={(e) => e.key === "Enter" && run()}
        />
        {busy ? (
          <button type="button" className="btn btn-secondary" onClick={() => sender.cancel(busy)}>
            <Square className="h-4 w-4" aria-hidden="true" /> Cancel
          </button>
        ) : (
          <button type="button" className="btn btn-primary" onClick={run} disabled={!sender.ready || built.errors.length > 0}>
            <Send className="h-4 w-4" aria-hidden="true" /> Send
          </button>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2 text-[12.5px] text-fg-muted">
        <span>Try:</span>
        {EXAMPLES.map((x) => (
          <button key={x.label} type="button" className="btn btn-ghost btn-sm" onClick={() => (setReq({ ...newRequest(), ...x.req }), setFiles([]), setTab(x.req.bodyKind ? "body" : "params"))}>
            {x.label}
          </button>
        ))}
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Panel
          title={
            <div role="tablist" aria-label="Request" className="flex flex-wrap gap-1">
              {(["params", "headers", "body", "auth", "settings"] as Tab[]).map((t) => (
                <button key={t} role="tab" aria-selected={tab === t} type="button" className={cn("rounded-md px-2.5 py-1 text-[13px] capitalize", tab === t ? "bg-brand-500/15 text-fg" : "text-fg-muted hover:text-fg")} onClick={() => setTab(t)}>
                  {t === "params" ? "Query" : t}
                  {counts[t] > 0 && <span className="ml-1 text-[11px] text-brand-300">{t === "body" || t === "auth" ? "•" : counts[t]}</span>}
                </button>
              ))}
            </div>
          }
          bodyClassName="space-y-3"
        >
          {tab === "params" && <Rows rows={req.params} setRows={(params) => set({ params })} keyLabel="Parameter" valueLabel="Value" />}
          {tab === "headers" && (
            <>
              <Rows rows={req.headers} setRows={(headers) => set({ headers })} keyLabel="Header" valueLabel="Value" keyHint="Accept" valueHint="application/json" />
              <div className="flex flex-wrap gap-1.5">
                {COMMON_HEADERS.filter((h) => !req.headers.some((r) => r.key.toLowerCase() === h.toLowerCase())).map((h) => (
                  <button key={h} type="button" className="rounded-full bg-sunken px-2.5 py-0.5 font-mono text-[11.5px] text-fg-muted ring-1 ring-line hover:text-fg" onClick={() => set({ headers: [...req.headers, { on: true, key: h, value: h === "Accept" ? "application/json" : h === "Content-Type" ? "application/json" : "" }] })}>
                    + {h}
                  </button>
                ))}
              </div>
            </>
          )}
          {tab === "body" &&
            (hasBody ? (
              <>
                <Segmented<BodyKind>
                  label="Body"
                  value={req.bodyKind}
                  onChange={(bodyKind) => set({ bodyKind })}
                  options={[
                    { value: "none", label: "None" },
                    { value: "json", label: "JSON" },
                    { value: "text", label: "Text" },
                    { value: "form", label: "Form" },
                    { value: "multipart", label: "Multipart" },
                    { value: "file", label: "File" },
                  ]}
                />
                {(req.bodyKind === "json" || req.bodyKind === "text") && (
                  <TextArea label={req.bodyKind === "json" ? "JSON" : "Text"} value={req.body} onChange={(body) => set({ body })} rows={10} placeholder={req.bodyKind === "json" ? '{ "name": "value" }' : ""} />
                )}
                {req.bodyKind === "json" && req.body.trim() && (
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => {
                      try {
                        set({ body: JSON.stringify(JSON.parse(req.body), null, 2) });
                      } catch {
                        /* the warning already says why */
                      }
                    }}
                  >
                    Format JSON
                  </button>
                )}
                {(req.bodyKind === "form" || req.bodyKind === "multipart") && <Rows rows={req.fields} setRows={(fields) => set({ fields })} keyLabel="Field" valueLabel="Value" />}
                {(req.bodyKind === "multipart" || req.bodyKind === "file") && (
                  <div className="space-y-2">
                    <label className="btn btn-secondary btn-sm cursor-pointer">
                      {req.bodyKind === "file" ? "Choose the file to send" : "Add files"}
                      <input type="file" className="sr-only" multiple={req.bodyKind === "multipart"} onChange={(e) => (setFiles(req.bodyKind === "file" ? [...(e.target.files ?? [])].slice(0, 1) : [...files, ...(e.target.files ?? [])]), (e.target.value = ""))} />
                    </label>
                    {files.map((f, i) => (
                      <div key={i} className="flex items-center gap-2 text-[13px]">
                        <span className="font-mono text-fg-muted">{req.bodyKind === "multipart" ? `file${i ? i + 1 : ""}` : "body"} =</span>
                        <span className="truncate text-fg">{f.name}</span>
                        <span className="text-fg-subtle">{formatBytes(f.size)}</span>
                        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setFiles(files.filter((_, k) => k !== i))} aria-label={`Remove ${f.name}`}>
                          <X className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </>
            ) : (
              <p className="text-[13px] text-fg-muted">{req.method} requests have no body. Choose POST, PUT or PATCH to send one.</p>
            ))}
          {tab === "auth" && (
            <>
              <Segmented<AuthKind> label="Authentication" value={req.auth} onChange={(auth) => set({ auth })} options={[{ value: "none", label: "None" }, { value: "bearer", label: "Bearer token" }, { value: "basic", label: "Basic" }, { value: "apikey", label: "API key" }]} />
              {req.auth === "bearer" && <TextInput label="Token" value={req.token} onChange={(token) => set({ token })} type="password" autoComplete="off" />}
              {req.auth === "basic" && (
                <div className="grid grid-cols-2 gap-3">
                  <TextInput label="Username" value={req.user} onChange={(user) => set({ user })} autoComplete="off" />
                  <TextInput label="Password" value={req.pass} onChange={(pass) => set({ pass })} type="password" autoComplete="off" />
                </div>
              )}
              {req.auth === "apikey" && (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <TextInput label="Key name" value={req.apiKeyName} onChange={(apiKeyName) => set({ apiKeyName })} />
                    <TextInput label="Value" value={req.apiKeyValue} onChange={(apiKeyValue) => set({ apiKeyValue })} type="password" autoComplete="off" />
                  </div>
                  <Segmented label="Send it in" value={req.apiKeyIn} onChange={(apiKeyIn) => set({ apiKeyIn })} options={[{ value: "header", label: "A header" }, { value: "query", label: "The query string" }]} />
                </>
              )}
              {req.auth !== "none" && <Note>Keys and tokens go straight from your browser to the API. They&apos;re never sent to us, and they aren&apos;t saved in the request history on this device.</Note>}
            </>
          )}
          {tab === "settings" && (
            <>
              <NumberField label="Timeout" value={req.timeoutSec} onChange={(timeoutSec) => set({ timeoutSec })} min={0} max={600} suffix="s" />
              <Toggle label="Follow redirects" checked={req.follow} onChange={(follow) => set({ follow })} hint="Off: a redirect is reported instead of followed." />
            </>
          )}
          {(built.errors.length > 0 || built.warnings.length > 0) && req.url.trim() && (
            <ul className="space-y-1 text-[12.5px]">
              {built.errors.map((e) => (
                <li key={e} className="text-rose-300">
                  {e}
                </li>
              ))}
              {built.warnings.map((w) => (
                <li key={w} className="text-amber-300">
                  {w}
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel
          title={
            result ? (
              <span className="flex flex-wrap items-center gap-2">
                <span className={cn("rounded-md px-2 py-0.5 font-mono text-[13px] font-semibold", { ok: "bg-emerald-500/15 text-emerald-300", info: "bg-sky-500/15 text-sky-300", warn: "bg-amber-500/15 text-amber-300", error: "bg-rose-500/15 text-rose-300" }[statusTone(result.status)])}>
                  {result.kind === "opaqueredirect" ? "Redirect" : `${result.status} ${result.statusText || STATUS_TEXT[result.status] || ""}`}
                </span>
                <span className="flex items-center gap-1 text-[12.5px] font-normal text-fg-muted">
                  <Clock3 className="h-3.5 w-3.5" aria-hidden="true" /> {formatMs(result.ms)}
                </span>
                <span className="text-[12.5px] font-normal text-fg-muted">{formatBytes(result.body.length)}</span>
              </span>
            ) : (
              "Response"
            )
          }
          actions={
            result && (
              <div role="tablist" aria-label="Response" className="flex gap-1">
                {(["body", "headers"] as const).map((t) => (
                  <button key={t} role="tab" aria-selected={resTab === t} type="button" className={cn("rounded-md px-2.5 py-1 text-[13px] capitalize", resTab === t ? "bg-brand-500/15 text-fg" : "text-fg-muted hover:text-fg")} onClick={() => setResTab(t)}>
                    {t}
                    {t === "headers" && <span className="ml-1 text-[11px] text-fg-subtle">{result.headers.length}</span>}
                  </button>
                ))}
              </div>
            )
          }
          bodyClassName="space-y-3"
        >
          {busy !== null && <Working label="Waiting for the server…" />}
          {failure && (
            <div className="space-y-2 rounded-xl bg-rose-500/[0.07] p-3 ring-1 ring-rose-400/30">
              <p className="text-[14px] font-medium text-fg">{failure.title}</p>
              {failure.reasons.length > 0 && (
                <ul className="list-disc space-y-1 pl-5 text-[13px] text-fg-muted">
                  {failure.reasons.map((r) => (
                    <li key={r}>{r}</li>
                  ))}
                </ul>
              )}
              {built.url && <CopyButton text={() => H.toCurl(spec)} label="Copy as cURL" />}
            </div>
          )}
          {!result && !failure && busy === null && (
            <p className="text-[13px] leading-relaxed text-fg-muted">
              Enter a URL and press Send. The request goes from your browser straight to the API; nothing passes through our server. APIs must allow requests from web pages (CORS) to answer here.
            </p>
          )}
          {result && resTab === "body" && <ResponseBody result={result} raw={raw} setRaw={setRaw} />}
          {result && resTab === "headers" && (
            <>
              <table className="w-full text-[12.5px]">
                <tbody>
                  {result.headers.map(([k, v]) => (
                    <tr key={k} className="border-b border-line align-top last:border-0">
                      <td className="py-1.5 pr-3 font-mono text-fg-muted">{k}</td>
                      <td className="break-all py-1.5 font-mono text-fg">{v}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="text-[12px] text-fg-subtle">Browsers only show the headers a server exposes to web pages (CORS). The full set is visible with cURL.</p>
            </>
          )}
          {result?.redirected && (
            <p className="text-[12.5px] text-fg-muted">
              Redirected to <span className="break-all font-mono">{result.url}</span>
            </p>
          )}
          {result?.kind === "opaqueredirect" && <p className="text-[12.5px] text-fg-muted">The server answered with a redirect. Browsers hide where it points; turn on Follow redirects in Settings to follow it.</p>}
        </Panel>
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
        <Panel title="Code for this request" actions={<CopyButton text={code} disabled={!code} />} bodyClassName="space-y-3">
          <Select<H.Target> label="Language" value={target} onChange={setTarget} options={H.TARGETS} />
          <pre className="max-h-[320px] overflow-auto rounded-lg bg-sunken p-3 font-mono text-[12.5px] leading-relaxed text-fg ring-1 ring-line">{code || "Enter a URL to see the code."}</pre>
        </Panel>
        <Panel
          title={
            <span className="flex items-center gap-2">
              <History className="h-4 w-4 text-fg-muted" aria-hidden="true" /> History
            </span>
          }
          actions={
            history.length > 0 && (
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => (setHistory([]), save([], withoutSecrets(req)))}>
                Clear
              </button>
            )
          }
          bodyClassName="p-0"
        >
          {history.length === 0 ? (
            <p className="px-4 py-3 text-[13px] text-fg-muted">Requests you send are listed here, on this device only.</p>
          ) : (
            <ul className="max-h-[360px] divide-y divide-line overflow-y-auto">
              {history.map((h) => (
                <li key={`${h.method} ${h.url}`}>
                  <button type="button" className="flex w-full items-center gap-2 px-4 py-2 text-left hover:bg-sunken" onClick={() => (setReq({ ...newRequest(), ...h.request }), setFiles([]))}>
                    <span className="w-14 shrink-0 font-mono text-[11.5px] font-semibold text-brand-300">{h.method}</span>
                    <span className="min-w-0 flex-1 truncate font-mono text-[12px] text-fg">{h.url.replace(/^https?:\/\//, "")}</span>
                    <span className={cn("shrink-0 font-mono text-[11.5px]", h.status ? (h.status < 400 ? "text-emerald-300" : "text-amber-300") : "text-rose-300")}>{h.status ?? "failed"}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </div>
  );
}

function ResponseBody({ result, raw, setRaw }: { result: Result; raw: boolean; setRaw: (v: boolean) => void }) {
  const ct = result.headers.find(([k]) => k.toLowerCase() === "content-type")?.[1] ?? "";
  const view = useMemo(() => viewBody(result.body, ct), [result.body, ct]);
  const [img, setImg] = useState("");
  useEffect(() => {
    if (view.kind !== "image") return;
    const url = URL.createObjectURL(new Blob([result.body as Uint8Array<ArrayBuffer>], { type: view.mime }));
    setImg(url);
    return () => URL.revokeObjectURL(url);
  }, [view, result.body]);
  const name = `response.${extFor(ct)}`;
  const text = view.kind === "json" ? (raw ? new TextDecoder().decode(result.body) : view.text) : view.kind === "text" ? view.text : "";
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        {view.kind === "json" && <Segmented label="Show" value={raw ? "raw" : "pretty"} onChange={(v) => setRaw(v === "raw")} options={[{ value: "pretty", label: "Pretty" }, { value: "raw", label: "Raw" }]} />}
        <div className="ml-auto flex gap-2">
          {text && <CopyButton text={text} />}
          <DownloadButton data={() => result.body} filename={name} type={ct || "application/octet-stream"} label="Save body" />
        </div>
      </div>
      {view.kind === "empty" && <p className="text-[13px] text-fg-muted">No body.</p>}
      {view.kind === "image" && img && <img src={img} alt="The image the server returned" className="max-h-[420px] max-w-full rounded-lg bg-[repeating-conic-gradient(#8882_0_25%,transparent_0_50%)] bg-[length:16px_16px] ring-1 ring-line" />}
      {view.kind === "binary" && <p className="text-[13px] text-fg-muted">Binary data ({view.mime}, {formatBytes(result.body.length)}). Save it to open it.</p>}
      {text && <pre className="max-h-[480px] overflow-auto whitespace-pre-wrap break-words rounded-lg bg-sunken p-3 font-mono text-[12.5px] leading-relaxed text-fg ring-1 ring-line">{text.length > 400_000 ? `${text.slice(0, 400_000)}\n\n… (cut at 400,000 characters; save the body for all of it)` : text}</pre>}
    </div>
  );
}

export default function HttpClientTools({ tool }: { tool: ToolDef }) {
  return tool.slug === "http-client" ? <HttpClient /> : null;
}
