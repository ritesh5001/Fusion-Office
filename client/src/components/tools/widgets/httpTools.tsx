"use client";

/** cURL in and out (lib/tools/engines/http.ts). Nothing is sent: these tools only write code. */
import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import * as H from "@/lib/tools/engines/http";
import type { ToolDef } from "@/lib/tools/registry";
import { Segmented, Select, TextArea, TextInput, Toggle } from "../controls";
import { BuilderShell, type BuilderOutput } from "../shells/BuilderShell";
import { TextShell, type TextToolSpec } from "../shells/TextShell";
import { plural, preset } from "./kit";

const EXT: Record<H.Target, string> = { curl: "sh", "curl-windows": "cmd", fetch: "js", "fetch-node": "mjs", axios: "js", httpie: "sh", python: "py", php: "php", go: "go", powershell: "ps1" };

const SAMPLE_CURL = `curl -X POST 'https://api.example.com/v1/invoices?draft=false' \\
  -H 'Authorization: Bearer sk_test_51Habc' \\
  -H 'Content-Type: application/json' \\
  --data-raw '{"customer":"cus_8421","items":[{"sku":"NOVA-SB-1L","qty":2}],"currency":"INR"}' \\
  --compressed -L`;

const converterSpec: TextToolSpec<{ target: H.Target }> = {
  defaults: { target: "fetch" },
  sample: SAMPLE_CURL,
  inputLabel: "cURL command",
  outputLabel: "Code",
  mono: true,
  placeholder: "Paste a cURL command, e.g. from Chrome DevTools → Network → Copy as cURL (bash).",
  outputFilename: (o) => `request.${EXT[o.target]}`,
  Options: ({ options: o, set }) => <Select<H.Target> label="Convert to" value={o.target} onChange={(target) => set({ target })} options={H.TARGETS} />,
  transform: (input, o) => {
    const r = H.parseCurl(input);
    return {
      output: H.toTarget(r, o.target),
      stats: [`${r.method} ${(() => { try { return new URL(r.url).host; } catch { return r.url; } })()}`, plural(r.headers.length, "header"), ...(r.ignored.length ? [`Ignored: ${r.ignored.join(" ")}`] : [])],
    };
  },
};

// ── Request form ─────────────────────────────────────────────────────────

type BodyKind = "none" | "json" | "form" | "text" | "multipart";

interface FormState {
  method: string;
  url: string;
  headers: [string, string][];
  bodyKind: BodyKind;
  body: string;
  auth: "none" | "bearer" | "basic";
  token: string;
  user: string;
  pass: string;
  follow: boolean;
  insecure: boolean;
}

function toSpec(f: FormState): { spec: H.RequestSpec; warnings: string[] } {
  const warnings: string[] = [];
  const headers = f.headers.filter(([k]) => k.trim()).map(([k, v]) => [k.trim(), v] as [string, string]);
  const spec: H.RequestSpec = { ...H.emptyRequest(), method: f.method, url: f.url.trim(), headers, followRedirects: f.follow, insecure: f.insecure };
  if (f.auth === "bearer" && f.token) spec.headers.push(["Authorization", `Bearer ${f.token}`]);
  if (f.auth === "basic") spec.basicAuth = { user: f.user, pass: f.pass };
  if (f.bodyKind !== "none" && (f.method === "GET" || f.method === "HEAD")) warnings.push(`${f.method} requests normally have no body; many servers and fetch() reject one.`);
  if (f.bodyKind === "json") {
    try {
      JSON.parse(f.body || "null");
    } catch (e) {
      warnings.push(`The body isn't valid JSON: ${(e as Error).message}`);
    }
    spec.body = f.body;
    if (!H.hasHeader(spec, "content-type")) spec.headers.push(["Content-Type", "application/json"]);
  } else if (f.bodyKind === "form") {
    spec.body = f.body
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean)
      .map((l) => {
        const [k, ...v] = l.split("=");
        return `${encodeURIComponent(k.trim())}=${encodeURIComponent(v.join("=").trim())}`;
      })
      .join("&");
    if (!H.hasHeader(spec, "content-type")) spec.headers.push(["Content-Type", "application/x-www-form-urlencoded"]);
  } else if (f.bodyKind === "multipart") {
    spec.form = f.body
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean)
      .map((l) => {
        const [k, ...v] = l.split("=");
        return [k.trim(), v.join("=").trim()] as [string, string];
      });
  } else if (f.bodyKind === "text") spec.body = f.body;
  if (!spec.url) warnings.push("Enter a URL.");
  else {
    try {
      new URL(spec.url);
    } catch {
      warnings.push("The URL needs to start with http:// or https://.");
    }
  }
  return { spec, warnings };
}

const GEN_TABS: Record<string, H.Target[]> = {
  "curl-generator": ["curl", "curl-windows", "powershell"],
  "fetch-generator": ["fetch", "fetch-node"],
  "axios-generator": ["axios"],
  "httpie-generator": ["httpie"],
};
const ALSO: H.Target[] = ["curl", "fetch", "axios", "httpie", "python", "go", "php"];

function RequestBuilder({ slug }: { slug: string }) {
  const [f, setF] = useState<FormState>({
    method: "POST",
    url: "https://api.example.com/v1/orders",
    headers: [["Accept", "application/json"]],
    bodyKind: "json",
    body: JSON.stringify({ customer: "Asha Verma", items: [{ sku: "NOVA-SB-1L", qty: 2 }], pincode: "411004" }, null, 2),
    auth: "bearer",
    token: "YOUR_API_TOKEN",
    user: "",
    pass: "",
    follow: true,
    insecure: false,
  });
  const set = (p: Partial<FormState>) => setF((x) => ({ ...x, ...p }));
  const setHeader = (i: number, h: [string, string]) => set({ headers: f.headers.map((x, j) => (j === i ? h : x)) });
  const { spec, warnings } = toSpec(f);
  const main = GEN_TABS[slug] ?? ["curl"];
  const targets = [...main, ...ALSO.filter((t) => !main.includes(t))];
  const label = (t: H.Target) => H.TARGETS.find((x) => x.value === t)?.label ?? t;
  const outputs: BuilderOutput[] = targets.map((t) => ({ label: label(t), code: spec.url ? H.toTarget(spec, t) : "", filename: `request.${EXT[t]}` }));
  return (
    <BuilderShell
      wide
      title="Request"
      controls={
        <>
          <div className="flex gap-2">
            <div className="w-32 shrink-0">
              <Select<string> label="Method" value={f.method} onChange={(method) => set({ method })} options={H.METHODS.map((m) => ({ value: m, label: m }))} />
            </div>
            <div className="min-w-0 flex-1">
              <TextInput label="URL" value={f.url} onChange={(url) => set({ url })} placeholder="https://api.example.com/v1/items?page=1" type="url" />
            </div>
          </div>
          <div className="space-y-2">
            <p className="text-[12.5px] font-medium text-fg-muted">Headers</p>
            {f.headers.map(([k, v], i) => (
              <div key={i} className="flex items-center gap-2">
                <input className="h-10 min-w-0 flex-1 rounded-lg bg-sunken px-3 font-mono text-[13px] text-fg ring-1 ring-line-strong outline-none placeholder:text-fg-subtle focus:ring-2 focus:ring-brand-500" aria-label="Header name" value={k} onChange={(e) => setHeader(i, [e.target.value, v])} placeholder="X-Request-Id" />
                <input className="h-10 min-w-0 flex-[1.4] rounded-lg bg-sunken px-3 font-mono text-[13px] text-fg ring-1 ring-line-strong outline-none placeholder:text-fg-subtle focus:ring-2 focus:ring-brand-500" aria-label="Header value" value={v} onChange={(e) => setHeader(i, [k, e.target.value])} placeholder="value" />
                <button type="button" className="btn btn-ghost btn-sm" aria-label={`Remove ${k || "header"}`} onClick={() => set({ headers: f.headers.filter((_, j) => j !== i) })}>
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            ))}
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => set({ headers: [...f.headers, ["", ""]] })}>
              <Plus className="h-3.5 w-3.5" aria-hidden="true" /> Add header
            </button>
          </div>
          <Segmented<FormState["auth"]>
            label="Auth"
            value={f.auth}
            onChange={(auth) => set({ auth })}
            options={[
              { value: "none", label: "None" },
              { value: "bearer", label: "Bearer token" },
              { value: "basic", label: "Basic" },
            ]}
          />
          {f.auth === "bearer" && <TextInput label="Token" value={f.token} onChange={(token) => set({ token })} />}
          {f.auth === "basic" && (
            <div className="grid grid-cols-2 gap-3">
              <TextInput label="Username" value={f.user} onChange={(user) => set({ user })} autoComplete="off" />
              <TextInput label="Password" value={f.pass} onChange={(pass) => set({ pass })} autoComplete="off" />
            </div>
          )}
          <Select<BodyKind>
            label="Body"
            value={f.bodyKind}
            onChange={(bodyKind) => set({ bodyKind })}
            options={[
              { value: "none", label: "No body" },
              { value: "json", label: "JSON" },
              { value: "form", label: "Form (x-www-form-urlencoded)" },
              { value: "multipart", label: "Multipart (files and fields)" },
              { value: "text", label: "Raw text" },
            ]}
          />
          {f.bodyKind !== "none" && <TextArea label={f.bodyKind === "form" || f.bodyKind === "multipart" ? "Fields, one name=value per line" : "Body"} value={f.body} onChange={(body) => set({ body })} rows={6} placeholder={f.bodyKind === "multipart" ? "title=Invoice\nfile=@invoice.pdf" : f.bodyKind === "form" ? "name=Asha\ncity=Pune" : ""} hint={f.bodyKind === "multipart" ? "Start a value with @ for a file path" : undefined} />}
          <div className="flex flex-wrap gap-x-5 gap-y-2">
            <Toggle label="Follow redirects" checked={f.follow} onChange={(follow) => set({ follow })} />
            <Toggle label="Skip TLS checks" hint="Only for local testing" checked={f.insecure} onChange={(insecure) => set({ insecure })} />
          </div>
        </>
      }
      outputs={outputs}
      warnings={warnings.length ? warnings : undefined}
      ok="This page writes the code; it doesn't send the request. Run it from your terminal or app."
    />
  );
}

export default function HttpTools({ tool }: { tool: ToolDef }) {
  if (tool.slug === "curl-converter") return <TextShell spec={preset(converterSpec)} />;
  return <RequestBuilder slug={tool.slug} />;
}
