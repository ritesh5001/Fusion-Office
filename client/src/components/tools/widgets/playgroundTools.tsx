"use client";

/**
 * HTML / CSS / JS playgrounds. Code runs in a sandboxed iframe (allow-scripts,
 * no allow-same-origin), so it gets an opaque origin: it can't read this
 * site's cookies or storage, and its own CSP blocks network requests.
 */
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { Download, Play, RotateCcw } from "lucide-react";
import type { ToolDef } from "@/lib/tools/registry";
import { Panel } from "../shells/parts";
import { cn } from "@/lib/cn";

type Lang = "html" | "css" | "js";
interface Code {
  html: string;
  css: string;
  js: string;
}

const STARTERS: Record<string, { code: Code; first: Lang; tabs: Lang[] }> = {
  "html-playground": {
    first: "html",
    tabs: ["html", "css", "js"],
    code: {
      html: `<main class="card">\n  <h1>Hello, Pune 👋</h1>\n  <p>Edit the HTML, CSS and JavaScript tabs. The preview updates as you type.</p>\n  <button id="count">Clicked 0 times</button>\n</main>`,
      css: `body {\n  font-family: system-ui, sans-serif;\n  display: grid;\n  place-items: center;\n  min-height: 100vh;\n  margin: 0;\n  background: #f5f3ff;\n}\n.card {\n  background: white;\n  padding: 2rem 2.5rem;\n  border-radius: 16px;\n  box-shadow: 0 10px 30px rgb(0 0 0 / 0.08);\n  max-width: 28rem;\n}\nbutton {\n  font: inherit;\n  padding: 0.6rem 1.1rem;\n  border: 0;\n  border-radius: 10px;\n  background: #6d28d9;\n  color: white;\n  cursor: pointer;\n}`,
      js: `let n = 0;\nconst btn = document.querySelector("#count");\nbtn.addEventListener("click", () => {\n  n++;\n  btn.textContent = \`Clicked \${n} time\${n === 1 ? "" : "s"}\`;\n  console.log("clicks:", n);\n});`,
    },
  },
  "css-playground": {
    first: "css",
    tabs: ["css", "html"],
    code: {
      html: `<div class="grid">\n  <div class="box">1</div>\n  <div class="box">2</div>\n  <div class="box">3</div>\n  <div class="box">4</div>\n  <div class="box">5</div>\n</div>`,
      css: `.grid {\n  display: grid;\n  grid-template-columns: repeat(auto-fill, minmax(120px, 1fr));\n  gap: 12px;\n  padding: 16px;\n}\n.box {\n  aspect-ratio: 1;\n  display: grid;\n  place-items: center;\n  font: 600 28px system-ui;\n  color: white;\n  border-radius: 14px;\n  background: linear-gradient(135deg, #8b5cf6, #ec4899);\n  transition: transform 0.2s;\n}\n.box:hover {\n  transform: scale(1.06) rotate(-2deg);\n}`,
      js: "",
    },
  },
  "javascript-playground": {
    first: "js",
    tabs: ["js", "html"],
    code: {
      html: `<p id="out">Output appears in the console below.</p>`,
      js: `// console.log, console.table and errors appear below.\nconst orders = [\n  { id: 1, city: "Pune", total: 1499 },\n  { id: 2, city: "Delhi", total: 820 },\n  { id: 3, city: "Pune", total: 2300 },\n];\n\nconst byCity = Object.groupBy(orders, (o) => o.city);\nconsole.table(orders);\n\nfor (const [city, list] of Object.entries(byCity)) {\n  const sum = list.reduce((s, o) => s + o.total, 0);\n  console.log(city, new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(sum));\n}\n\ndocument.querySelector("#out").textContent = \`\${orders.length} orders\`;`,
      css: `body { font: 15px system-ui, sans-serif; padding: 1rem; }`,
    },
  },
};

const LABEL: Record<Lang, string> = { html: "HTML", css: "CSS", js: "JavaScript" };

/** Runs inside the frame before the user's script: forwards console output and errors to this page. */
const BRIDGE = `(() => {
  const send = (level, args) => {
    const fmt = (v) => {
      if (v instanceof Error) return v.stack || String(v);
      if (typeof v === "string") return v;
      if (v instanceof Node) return v.outerHTML ? v.outerHTML.slice(0, 300) : String(v);
      try { return JSON.stringify(v, (k, x) => typeof x === "bigint" ? x + "n" : x === undefined ? "undefined" : x, 2); } catch { return String(v); }
    };
    parent.postMessage({ __pg: 1, level, text: args.map(fmt).join(" ") }, "*");
  };
  for (const level of ["log", "info", "warn", "error", "debug"]) {
    const orig = console[level];
    console[level] = (...a) => { send(level, a); orig.apply(console, a); };
  }
  console.table = (d) => send("table", [d]);
  console.clear = () => parent.postMessage({ __pg: 1, level: "clear" }, "*");
  addEventListener("error", (e) => send("error", [e.error || e.message + (e.lineno ? " (line " + e.lineno + ")" : "")]));
  addEventListener("unhandledrejection", (e) => send("error", ["Unhandled promise rejection:", e.reason]));
  // The frame's own policy and the page's both fire for one blocked action; report it once.
  const seen = new Set();
  addEventListener("securitypolicyviolation", (e) => {
    const k = e.blockedURI + " " + e.lineNumber + " " + e.columnNumber;
    if (seen.has(k)) return;
    seen.add(k);
    setTimeout(() => seen.delete(k), 1000);
    send("warn", ["Blocked by the sandbox: " + (e.blockedURI === "eval" ? "eval" : e.blockedURI || e.violatedDirective)]);
  });
})();`;

const FRAME_CSP = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; media-src data: blob:";

function buildDoc(c: Code) {
  // </script> inside the user's JS would end the tag early.
  const js = c.js.replace(/<\/script/gi, "<\\/script");
  return `<!DOCTYPE html>
<html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${FRAME_CSP}"><meta name="viewport" content="width=device-width, initial-scale=1">
<script>${BRIDGE}</script>
<style>${c.css}</style></head>
<body>
${c.html}
<script>${js}\n//# sourceURL=playground.js</script>
</body></html>`;
}

function exportDoc(c: Code) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Playground</title>
  <style>
${c.css}
  </style>
</head>
<body>
${c.html}
${c.js.trim() ? `<script>\n${c.js}\n</script>\n` : ""}</body>
</html>
`;
}

interface Line {
  level: string;
  text: string;
}

const LEVEL_CLS: Record<string, string> = { error: "text-rose-300 bg-rose-500/[0.06]", warn: "text-amber-300 bg-amber-500/[0.06]", info: "text-sky-300", debug: "text-fg-subtle", log: "text-fg", table: "text-fg" };

function TableLine({ text }: { text: string }) {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return <>{text}</>;
  }
  const rows = Array.isArray(data) ? data : data && typeof data === "object" ? Object.values(data) : null;
  if (!rows || !rows.every((r) => r && typeof r === "object")) return <>{text}</>;
  const keys = [...new Set(rows.flatMap((r) => Object.keys(r as object)))];
  return (
    <table className="my-1 border-collapse text-[12px]">
      <thead>
        <tr>
          <th className="border border-line px-2 py-0.5 text-left text-fg-muted">(index)</th>
          {keys.map((k) => (
            <th key={k} className="border border-line px-2 py-0.5 text-left text-fg-muted">
              {k}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((r, i) => (
          <tr key={i}>
            <td className="border border-line px-2 py-0.5 text-fg-subtle">{i}</td>
            {keys.map((k) => (
              <td key={k} className="border border-line px-2 py-0.5">
                {JSON.stringify((r as Record<string, unknown>)[k]) ?? ""}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Playground({ slug }: { slug: string }) {
  const start = STARTERS[slug] ?? STARTERS["html-playground"];
  const storeKey = `fo:playground:${slug}`;
  const [code, setCode] = useState<Code>(start.code);
  const [tab, setTab] = useState<Lang>(start.first);
  const [auto, setAuto] = useState(true);
  const [doc, setDoc] = useState("");
  const [lines, setLines] = useState<Line[]>([]);
  const frame = useRef<HTMLIFrameElement>(null);
  const loaded = useRef(false);

  // Restore the last session's code from this browser.
  useEffect(() => {
    try {
      const saved = localStorage.getItem(storeKey);
      if (saved) setCode({ ...start.code, ...JSON.parse(saved) });
    } catch {
      /* storage blocked */
    }
    loaded.current = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storeKey]);

  useEffect(() => {
    if (!loaded.current) return;
    const t = setTimeout(() => {
      try {
        localStorage.setItem(storeKey, JSON.stringify(code));
      } catch {
        /* storage full or blocked */
      }
    }, 400);
    return () => clearTimeout(t);
  }, [code, storeKey]);

  const run = () => {
    setLines([]);
    setDoc(buildDoc(code));
  };
  useEffect(() => {
    if (!auto) return;
    const t = setTimeout(run, 500);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code, auto]);

  useEffect(() => {
    const on = (e: MessageEvent) => {
      if (e.source !== frame.current?.contentWindow || !e.data || e.data.__pg !== 1) return;
      const { level, text } = e.data as Line;
      setLines((l) => (level === "clear" ? [] : [...l, { level, text: String(text).slice(0, 20000) }].slice(-500)));
    };
    window.addEventListener("message", on);
    return () => window.removeEventListener("message", on);
  }, []);

  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Tab" && !e.shiftKey && !e.altKey && !e.metaKey && !e.ctrlKey) {
      e.preventDefault();
      const ta = e.currentTarget;
      const { selectionStart: a, selectionEnd: b, value } = ta;
      const next = `${value.slice(0, a)}  ${value.slice(b)}`;
      setCode((c) => ({ ...c, [tab]: next }));
      requestAnimationFrame(() => ta.setSelectionRange(a + 2, a + 2));
    }
    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      run();
    }
  };

  const errors = useMemo(() => lines.filter((l) => l.level === "error").length, [lines]);
  const download = () => {
    const url = URL.createObjectURL(new Blob([exportDoc(code)], { type: "text/html" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "playground.html";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel
          title={
            <span role="tablist" aria-label="Code" className="flex gap-1">
              {start.tabs.map((t) => (
                <button key={t} type="button" role="tab" aria-selected={t === tab} onClick={() => setTab(t)} className={cn("rounded-md px-2.5 py-1 text-[13px] font-medium", t === tab ? "bg-raised text-fg ring-1 ring-inset ring-line-strong" : "text-fg-muted hover:text-fg")}>
                  {LABEL[t]}
                </button>
              ))}
            </span>
          }
          actions={
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => {
                if (confirm("Replace your code with the starter example?")) setCode(start.code);
              }}
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" /> Reset
            </button>
          }
          bodyClassName="p-0"
        >
          <textarea
            role="tabpanel"
            aria-label={`${LABEL[tab]} code`}
            value={code[tab]}
            onChange={(e) => setCode({ ...code, [tab]: e.target.value })}
            onKeyDown={onKey}
            spellCheck={false}
            autoCapitalize="off"
            autoComplete="off"
            className="block h-[460px] w-full resize-y bg-sunken px-4 py-3 font-mono text-[13px] leading-relaxed text-fg outline-none"
            placeholder={tab === "js" ? "// JavaScript" : tab === "css" ? "/* CSS */" : "<!-- HTML -->"}
          />
        </Panel>
        <Panel
          title="Preview"
          actions={
            <div className="flex items-center gap-2">
              <label className="flex items-center gap-1.5 text-[12.5px] text-fg-muted">
                <input type="checkbox" className="h-3.5 w-3.5 accent-brand-500" checked={auto} onChange={(e) => setAuto(e.target.checked)} /> Auto-run
              </label>
              <button type="button" className="btn btn-secondary btn-sm" onClick={run} title="Ctrl+Enter">
                <Play className="h-3.5 w-3.5" aria-hidden="true" /> Run
              </button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={download}>
                <Download className="h-3.5 w-3.5" aria-hidden="true" /> .html
              </button>
            </div>
          }
          bodyClassName="p-0"
        >
          <iframe ref={frame} title="Preview" sandbox="allow-scripts allow-modals" srcDoc={doc} className="block h-[460px] w-full bg-white" />
        </Panel>
      </div>
      <Panel
        title={`Console${errors ? ` · ${errors} error${errors === 1 ? "" : "s"}` : ""}`}
        actions={
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setLines([])}>
            Clear
          </button>
        }
      >
        <div className="max-h-[260px] overflow-y-auto font-mono text-[12.5px]" aria-live="polite">
          {lines.length ? (
            lines.map((l, i) => (
              <div key={i} className={cn("whitespace-pre-wrap break-words border-b border-line px-2 py-1 last:border-0", LEVEL_CLS[l.level] ?? "text-fg")}>
                {l.level === "table" ? <TableLine text={l.text} /> : l.text}
              </div>
            ))
          ) : (
            <p className="px-2 py-1 text-fg-subtle">console.log output and errors show here.</p>
          )}
        </div>
      </Panel>
      <p className="text-[12.5px] leading-relaxed text-fg-subtle">Your code runs in a locked-down frame on this page: it can't reach the network, this site's data or other tabs, and only data: and blob: images load. It's saved in this browser, not uploaded. eval() and new Function() are blocked.</p>
    </div>
  );
}

export default function PlaygroundTools({ tool }: { tool: ToolDef }) {
  return <Playground slug={tool.slug} />;
}
