"use client";

/** URL tools (lib/tools/engines/web.ts): parse, clean, UTM links, query strings, GitHub URLs. */
import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import * as W from "@/lib/tools/engines/web";
import type { ToolDef } from "@/lib/tools/registry";
import { Segmented, Select, TextArea, TextInput, Toggle } from "../controls";
import { BuilderShell } from "../shells/BuilderShell";
import { PresetChips } from "../shells/CalcShell";
import { KeyValues } from "../shells/parts";
import { TextShell, type TextToolSpec } from "../shells/TextShell";
import { Check, ItemTable, ReportHeading, plural, preset } from "./kit";

const lines = (s: string) => s.split("\n").map((l) => l.trim()).filter(Boolean);

// ── URL parser ───────────────────────────────────────────────────────────

const parserSpec: TextToolSpec<Record<string, never>> = {
  defaults: {},
  sample: "https://user:pa55@shop.example.co.in:8443/en/products/steel-bottle?colour=blue&size=1%20L&utm_source=newsletter#reviews",
  inputLabel: "URL",
  outputLabel: "Parts",
  report: true,
  mono: true,
  placeholder: "Paste a URL. https:// is added if it's missing.",
  outputFilename: () => "url-parts.json",
  outputType: "application/json",
  transform: (input) => {
    const u = W.parseUrl(input);
    const rows: [string, string][] = [
      ["Protocol", u.protocol],
      ["Username", u.username],
      ["Password", u.password ? "•".repeat(u.password.length) : ""],
      ["Host", u.hostname + (u.unicodeHost ? `  (${u.unicodeHost})` : "")],
      ["Port", u.port || `${u.defaultPort || "none"} (default)`],
      ["Path", u.pathname],
      ["Query", u.search],
      ["Fragment", u.hash],
      ["Origin", u.origin],
      ["Top-level domain", u.tld],
    ];
    return {
      output: JSON.stringify({ ...u, params: Object.fromEntries(u.params) }, null, 2),
      stats: [plural(u.params.length, "parameter"), plural(u.segments.length, "path segment")],
      view: (
        <div className="space-y-2">
          {u.notes.map((n) => (
            <p key={n} className="text-[13.5px] text-amber-300">
              {n}
            </p>
          ))}
          <KeyValues mono rows={rows.filter(([, v]) => v)} />
          {u.segments.length > 0 && (
            <>
              <ReportHeading>Path segments</ReportHeading>
              <ItemTable empty="" rows={u.segments.map((s, i) => ({ key: String(i), cells: [String(i + 1), s] }))} />
            </>
          )}
          {u.params.length > 0 && (
            <>
              <ReportHeading>Query parameters (decoded)</ReportHeading>
              <ItemTable empty="" rows={u.params.map(([k, v], i) => ({ key: `${k}-${i}`, cells: [k, v || "(empty)", W.isTracking(k) ? "tracking" : ""] }))} />
            </>
          )}
        </div>
      ),
    };
  },
};

// ── Cleaners ─────────────────────────────────────────────────────────────

const cleanerSpec = (scope: W.CleanOptions["scope"]): TextToolSpec<W.CleanOptions> => ({
  defaults: { scope, keep: "", removeHash: false, unwrap: true, canonical: false },
  sample:
    scope === "utm"
      ? "https://www.example.com/sale?utm_source=instagram&utm_medium=social&utm_campaign=diwali_2026&ref=story&colour=red"
      : "https://www.google.com/url?q=https://www.example.com/blog/gst-guide?utm_source=google%26fbclid=IwAR2xyz%26page=2&sa=D\nhttps://www.amazon.in/dp/B0C1234567/ref=sr_1_3?crid=2KXYZ&keywords=bottle&qid=1712345678&sr=8-3&tag=affiliate-21\nhttps://youtu.be/dQw4w9WgXcQ?si=Ab12Cd34Ef56&t=42",
  inputLabel: "Links",
  outputLabel: "Clean links",
  mono: true,
  placeholder: "Paste one link per line.",
  outputFilename: () => "clean-links.txt",
  Options: ({ options: o, set }) => (
    <>
      {scope !== "utm" && (
        <Segmented<W.CleanOptions["scope"]>
          label="Remove"
          value={o.scope}
          onChange={(s) => set({ scope: s })}
          options={[
            { value: "utm", label: "utm_ only" },
            { value: "tracking", label: "All trackers" },
            { value: "all", label: "Whole query" },
          ]}
        />
      )}
      <TextInput label="Always keep" value={o.keep} onChange={(keep) => set({ keep })} placeholder="page, id, t" />
      <Check label="Remove #fragment" checked={o.removeHash} onChange={(removeHash) => set({ removeHash })} />
      <Check label="Unwrap redirect links" checked={o.unwrap} onChange={(unwrap) => set({ unwrap })} />
      {scope !== "utm" && <Check label="Drop AMP / m. versions" checked={o.canonical} onChange={(canonical) => set({ canonical })} />}
    </>
  ),
  transform: (input, o) => {
    const out: string[] = [];
    const rows: { key: string; cells: string[] }[] = [];
    let removed = 0;
    lines(input).forEach((l, i) => {
      try {
        const r = W.cleanUrl(l, o);
        out.push(r.url);
        removed += r.removed.length;
        rows.push({ key: String(i), cells: [r.url, [r.unwrapped ? "unwrapped redirect" : "", r.removed.join(", ")].filter(Boolean).join("; ") || "already clean"] });
      } catch (e) {
        out.push(l);
        rows.push({ key: String(i), cells: [l, (e as Error).message] });
      }
    });
    return { output: out.join("\n"), stats: [plural(out.length, "link"), plural(removed, "parameter") + " removed"], view: out.length > 1 || removed ? <ItemTable empty="" rows={rows} /> : undefined };
  },
});

// ── Query strings ────────────────────────────────────────────────────────

const queryParserSpec: TextToolSpec<{ as: "table" | "json" | "lines" }> = {
  defaults: { as: "table" },
  sample: "https://api.example.com/search?q=steel%20bottle&category=kitchen&tags[]=eco&tags[]=steel&price[min]=200&price[max]=900&sort=-rating&page=2&empty=",
  inputLabel: "URL or query string",
  outputLabel: "Parameters",
  mono: true,
  report: true,
  placeholder: "Paste a URL, ?a=1&b=2, or just a=1&b=2.",
  outputFilename: (o) => (o.as === "json" ? "query.json" : "query.txt"),
  Options: ({ options: o, set }) => (
    <Segmented<"table" | "json" | "lines">
      label="Show as"
      value={o.as}
      onChange={(as) => set({ as })}
      options={[
        { value: "table", label: "Table" },
        { value: "json", label: "JSON" },
        { value: "lines", label: "key = value" },
      ]}
    />
  ),
  transform: (input, o) => {
    const { params, base } = W.parseQuery(input);
    const obj = W.queryToObject(params);
    const jsonText = JSON.stringify(obj, null, 2);
    const linesText = params.map((p) => `${p.key} = ${p.value}`).join("\n");
    const keys = new Set(params.map((p) => p.key));
    const stats = [plural(params.length, "parameter"), ...(keys.size < params.length ? [`${params.length - keys.size} repeated`] : []), ...(base ? [`Base: ${base}`] : [])];
    if (o.as === "json") return { output: jsonText, stats };
    if (o.as === "lines") return { output: linesText, stats };
    return { output: linesText, stats, view: <ItemTable empty="No parameters found." rows={params.map((p, i) => ({ key: `${p.key}-${i}`, cells: [p.key, p.value || "(empty)", W.isTracking(p.key) ? "tracking" : ""] }))} /> };
  },
};

function QueryBuilder() {
  const [base, setBase] = useState("https://api.example.com/v1/orders");
  const [params, setParams] = useState<W.QueryParam[]>([
    { key: "status", value: "paid" },
    { key: "from", value: "2026-04-01" },
    { key: "q", value: "Asha & Co" },
    { key: "page", value: "1" },
  ]);
  const [encoding, setEncoding] = useState<W.Encoding>("rfc3986");
  const [skipEmpty, setSkipEmpty] = useState(true);
  const [sort, setSort] = useState(false);
  const [jsonIn, setJsonIn] = useState("");
  const [arrays, setArrays] = useState<"brackets" | "repeat" | "index" | "comma">("repeat");
  const [jsonError, setJsonError] = useState("");
  const upd = (i: number, p: Partial<W.QueryParam>) => setParams(params.map((x, j) => (j === i ? { ...x, ...p } : x)));
  const qs = W.buildQuery(params, { encoding, skipEmpty, sort });
  const full = base.trim() ? `${base.trim().replace(/[?&]$/, "")}${qs ? (base.includes("?") ? "&" : "?") + qs : ""}` : qs ? `?${qs}` : "";
  const importJson = () => {
    try {
      setParams(W.objectToParams(JSON.parse(jsonIn), arrays));
      setJsonError("");
    } catch (e) {
      setJsonError((e as Error).message);
    }
  };
  return (
    <BuilderShell
      wide
      title="Parameters"
      controls={
        <>
          <TextInput label="Base URL (optional)" value={base} onChange={setBase} placeholder="https://example.com/search" />
          <div className="space-y-2">
            <p className="text-[13px] font-medium text-fg">Key and value</p>
            {params.map((p, i) => (
              <div key={i} className="flex items-center gap-2">
                <input className="h-10 min-w-0 rounded-lg bg-sunken px-3 font-mono text-[13px] text-fg ring-1 ring-line-strong outline-none placeholder:text-fg-subtle focus:ring-2 focus:ring-brand-500 flex-1" aria-label="Key" value={p.key} onChange={(e) => upd(i, { key: e.target.value })} placeholder="key" />
                <input className="h-10 min-w-0 rounded-lg bg-sunken px-3 font-mono text-[13px] text-fg ring-1 ring-line-strong outline-none placeholder:text-fg-subtle focus:ring-2 focus:ring-brand-500 flex-[1.4]" aria-label={`Value of ${p.key || "parameter"}`} value={p.value} onChange={(e) => upd(i, { value: e.target.value })} placeholder="value" />
                <button type="button" className="btn btn-ghost btn-sm" aria-label={`Remove ${p.key || "parameter"}`} onClick={() => setParams(params.filter((_, j) => j !== i))}>
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            ))}
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => setParams([...params, { key: "", value: "" }])}>
              <Plus className="h-3.5 w-3.5" aria-hidden="true" /> Add parameter
            </button>
          </div>
          <Segmented<W.Encoding>
            label="Spaces as"
            value={encoding}
            onChange={setEncoding}
            options={[
              { value: "rfc3986", label: "%20 (RFC 3986)" },
              { value: "form", label: "+ (HTML forms)" },
            ]}
          />
          <div className="flex flex-wrap gap-x-5 gap-y-2">
            <Toggle label="Skip empty values" checked={skipEmpty} onChange={setSkipEmpty} />
            <Toggle label="Sort keys" checked={sort} onChange={setSort} />
          </div>
          <details className="rounded-xl border border-line px-3 py-2">
            <summary className="cursor-pointer text-[13px] font-medium text-fg">Build from a JSON object</summary>
            <div className="mt-3 space-y-3">
              <TextArea label="JSON" value={jsonIn} onChange={setJsonIn} rows={4} placeholder={'{"q": "bottle", "tags": ["eco", "steel"], "price": {"min": 200}}'} />
              <Select<"brackets" | "repeat" | "index" | "comma">
                label="Arrays as"
                value={arrays}
                onChange={setArrays}
                options={[
                  { value: "repeat", label: "tags=a&tags=b" },
                  { value: "brackets", label: "tags[]=a&tags[]=b" },
                  { value: "index", label: "tags[0]=a&tags[1]=b" },
                  { value: "comma", label: "tags=a,b" },
                ]}
              />
              <button type="button" className="btn btn-secondary btn-sm" onClick={importJson} disabled={!jsonIn.trim()}>
                Replace parameters
              </button>
              {jsonError && <p className="text-[13px] text-rose-300">{jsonError}</p>}
            </div>
          </details>
        </>
      }
      outputs={[
        { label: "Full URL", code: full, filename: "url.txt" },
        { label: "Query string", code: qs, filename: "query.txt" },
      ]}
      ok={`${plural(qs ? qs.split("&").length : 0, "parameter")}, ${full.length} characters.`}
    />
  );
}

// ── UTM builder ──────────────────────────────────────────────────────────

function UtmBuilder() {
  const [f, setF] = useState<W.UtmFields>({ url: "https://www.example.com/diwali-sale", source: "instagram", medium: "social", campaign: "Diwali Sale 2026", term: "", content: "story-1", id: "", lowercase: true, spaces: "underscore" });
  const set = (p: Partial<W.UtmFields>) => setF((x) => ({ ...x, ...p }));
  const r = W.buildUtm(f);
  return (
    <BuilderShell
      title="Campaign"
      controls={
        <>
          <TextInput label="Page URL" value={f.url} onChange={(url) => set({ url })} placeholder="https://www.example.com/landing" />
          <PresetChips label="Common sources" items={W.UTM_PRESETS.map((x) => ({ label: x.label, value: x }))} onPick={(x) => set({ source: x.source, medium: x.medium })} />
          <div className="grid grid-cols-2 gap-3">
            <TextInput label="Source (utm_source)" value={f.source} onChange={(source) => set({ source })} placeholder="google, newsletter" />
            <TextInput label="Medium (utm_medium)" value={f.medium} onChange={(medium) => set({ medium })} placeholder="cpc, email, social" />
          </div>
          <TextInput label="Campaign (utm_campaign)" value={f.campaign} onChange={(campaign) => set({ campaign })} placeholder="diwali_sale" />
          <div className="grid grid-cols-2 gap-3">
            <TextInput label="Term (utm_term)" value={f.term} onChange={(term) => set({ term })} placeholder="paid keyword" />
            <TextInput label="Content (utm_content)" value={f.content} onChange={(content) => set({ content })} placeholder="banner-a" />
          </div>
          <TextInput label="Campaign ID (utm_id)" value={f.id} onChange={(id) => set({ id })} placeholder="optional" />
          <div className="flex flex-wrap items-end gap-4">
            <Select<W.UtmFields["spaces"]>
              label="Spaces become"
              value={f.spaces}
              onChange={(spaces) => set({ spaces })}
              options={[
                { value: "underscore", label: "diwali_sale" },
                { value: "dash", label: "diwali-sale" },
                { value: "plus", label: "diwali+sale" },
                { value: "keep", label: "diwali%20sale" },
              ]}
            />
            <Toggle label="Lower case" hint="GA4 treats Email and email as two sources" checked={f.lowercase} onChange={(lowercase) => set({ lowercase })} />
          </div>
        </>
      }
      outputs={[
        { label: "Campaign URL", code: r.url, filename: "utm-link.txt" },
        { label: "HTML link", code: r.url ? `<a href="${r.url.replace(/&/g, "&amp;")}">${f.campaign || "Link"}</a>` : "", filename: "utm-link.html", type: "text/html" },
      ]}
      warnings={r.warnings}
      ok="Ready to share. GA4 shows it under Traffic acquisition by session source / medium."
    />
  );
}

// ── GitHub URLs ──────────────────────────────────────────────────────────

const KIND_LABEL: Record<W.GitHubInfo["kind"], string> = { repo: "Repository", file: "File", folder: "Folder", raw: "Raw file", issue: "Issue", pull: "Pull request", commit: "Commit", release: "Release", gist: "Gist", user: "User or organisation", compare: "Comparison", actions: "Actions", discussion: "Discussion" };

const githubSpec: TextToolSpec<Record<string, never>> = {
  defaults: {},
  sample: "https://github.com/vercel/next.js/blob/canary/packages/next/src/server/config.ts#L120-L148",
  inputLabel: "GitHub URL",
  outputLabel: "Details",
  report: true,
  mono: true,
  placeholder: "A repo, file, folder, raw, issue, PR, commit, release or git@github.com: URL.",
  outputFilename: () => "github-links.txt",
  transform: (input) => {
    const g = W.parseGitHub(input);
    const facts: [string, string][] = (
      [
        ["Type", KIND_LABEL[g.kind]],
        ["Owner", g.owner],
        ["Repository", g.repo],
        ["Branch or tag", g.ref ?? ""],
        ["Path", g.path ?? ""],
        ["Number", g.number ? `#${g.number}` : ""],
        ["Commit", g.sha ?? ""],
        ["Lines", g.lines ?? ""],
      ] as [string, string][]
    ).filter(([, v]) => v);
    return {
      output: [...facts.map(([k, v]) => `${k}: ${v}`), "", ...g.links.map(([k, v]) => `${k}: ${v}`)].join("\n"),
      stats: [KIND_LABEL[g.kind]],
      view: (
        <div className="space-y-2">
          <KeyValues mono rows={facts} />
          <ReportHeading>Links and commands</ReportHeading>
          <KeyValues mono rows={g.links} />
        </div>
      ),
    };
  },
};

const TEXT: Record<string, TextToolSpec<never>> = {
  "url-parser": preset(parserSpec),
  "url-cleaner": preset(cleanerSpec("tracking")),
  "utm-cleaner": preset(cleanerSpec("utm")),
  "query-string-parser": preset(queryParserSpec),
  "github-url-parser": preset(githubSpec),
};

export default function WebTools({ tool }: { tool: ToolDef }) {
  const spec = TEXT[tool.slug];
  if (spec) return <TextShell spec={spec} />;
  if (tool.slug === "query-string-builder") return <QueryBuilder />;
  if (tool.slug === "utm-builder") return <UtmBuilder />;
  return null;
}
