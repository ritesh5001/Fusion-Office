"use client";

/** What this browser is and does: User-Agent parsing, browser capabilities, and a keyboard event inspector. */
import { useEffect, useRef, useState } from "react";
import { parseUserAgent, SAMPLE_UAS } from "@/lib/tools/engines/userAgent";
import type { ToolDef } from "@/lib/tools/registry";
import { CopyButton, KeyValues, Panel } from "../shells/parts";
import { TextShell, type TextToolSpec } from "../shells/TextShell";
import { ReportHeading, preset } from "./kit";
import { cn } from "@/lib/cn";

// ── User-Agent ───────────────────────────────────────────────────────────

const uaSpec: TextToolSpec<Record<string, never>> = {
  defaults: {},
  sample: SAMPLE_UAS.map((s) => s.ua).join("\n"),
  inputLabel: "User-Agent string",
  outputLabel: "Parsed",
  report: true,
  mono: true,
  placeholder: "Paste a User-Agent, one per line, or leave it to read your own.",
  initial: () => ({ input: navigator.userAgent }),
  outputFilename: () => "user-agents.json",
  outputType: "application/json",
  transform: (input) => {
    const uas = input.split("\n").map((l) => l.trim()).filter(Boolean);
    const parsed = uas.map((ua) => ({ ua, ...parseUserAgent(ua) }));
    return {
      output: JSON.stringify(parsed.length === 1 ? parsed[0] : parsed, null, 2),
      stats: [parsed.length === 1 ? `${parsed[0].browser} on ${parsed[0].os}` : `${parsed.length} User-Agents`],
      view: (
        <div className="space-y-4">
          {parsed.map((p, i) => (
            <div key={i} className={cn(parsed.length > 1 && "rounded-xl border border-line px-3 py-2")}>
              {parsed.length > 1 && <p className="mb-1 truncate font-mono text-[11.5px] text-fg-subtle">{p.ua}</p>}
              <KeyValues
                rows={(
                  [
                    ["Browser", [p.browser, p.browserVersion].filter(Boolean).join(" ")],
                    ["Engine", p.engine],
                    ["Operating system", [p.os, p.osVersion].filter(Boolean).join(" ")],
                    ["Device", [p.device, p.vendor, p.model].filter(Boolean).join(" · ")],
                    ["Bot", p.bot ?? ""],
                  ] as [string, string][]
                ).filter(([, v]) => v)}
              />
              {p.notes.map((n) => (
                <p key={n} className="mt-1.5 text-[13px] text-fg-muted">
                  {n}
                </p>
              ))}
            </div>
          ))}
        </div>
      ),
    };
  },
};

// ── Browser info ─────────────────────────────────────────────────────────

type Row = [string, string];

function gather(): { group: string; rows: Row[] }[] {
  const n = navigator as Navigator & { deviceMemory?: number; connection?: { effectiveType?: string; downlink?: number; saveData?: boolean }; userAgentData?: { brands: { brand: string; version: string }[]; mobile: boolean; platform: string } };
  const yes = (b: boolean) => (b ? "Yes" : "No");
  const mq = (q: string) => window.matchMedia(q).matches;
  const canvas = document.createElement("canvas");
  let webgl = "No";
  try {
    const gl = (canvas.getContext("webgl2") ?? canvas.getContext("webgl")) as WebGLRenderingContext | null;
    if (gl) {
      const dbg = gl.getExtension("WEBGL_debug_renderer_info");
      webgl = `${canvas.getContext("webgl2") ? "WebGL 2" : "WebGL 1"}${dbg ? ` · ${gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)}` : ""}`;
    }
  } catch {
    /* no WebGL */
  }
  const ua = parseUserAgent(n.userAgent);
  return [
    {
      group: "Browser",
      rows: [
        ["Browser", `${ua.browser} ${ua.browserVersion}`.trim()],
        ["Engine", ua.engine],
        ["Operating system", `${ua.os} ${ua.osVersion}`.trim()],
        ["Brands (Client Hints)", n.userAgentData ? n.userAgentData.brands.map((b) => `${b.brand} ${b.version}`).join(", ") : "Not supported"],
        ["Languages", (n.languages ?? [n.language]).join(", ")],
        ["Time zone", Intl.DateTimeFormat().resolvedOptions().timeZone],
        ["Cookies enabled", yes(n.cookieEnabled)],
        ["Do Not Track", n.doNotTrack === "1" ? "On" : "Off"],
        ["Online", yes(n.onLine)],
        ["User-Agent", n.userAgent],
      ],
    },
    {
      group: "Screen",
      rows: [
        ["Screen size", `${screen.width} × ${screen.height}`],
        ["Window (viewport)", `${window.innerWidth} × ${window.innerHeight}`],
        ["Available area", `${screen.availWidth} × ${screen.availHeight}`],
        ["Device pixel ratio", String(window.devicePixelRatio)],
        ["Screen in device pixels", `${Math.round(screen.width * devicePixelRatio)} × ${Math.round(screen.height * devicePixelRatio)}`],
        ["Colour depth", `${screen.colorDepth}-bit`],
        ["Orientation", screen.orientation?.type ?? "Unknown"],
        ["Wide colour (P3)", yes(mq("(color-gamut: p3)"))],
        ["HDR", yes(mq("(dynamic-range: high)"))],
      ],
    },
    {
      group: "Device",
      rows: [
        ["CPU threads", String(n.hardwareConcurrency ?? "Unknown")],
        ["Memory (rounded)", n.deviceMemory ? `${n.deviceMemory} GB or more` : "Not shared"],
        ["Touch points", String(n.maxTouchPoints ?? 0)],
        ["Pointer", mq("(pointer: coarse)") ? "Touch (coarse)" : mq("(pointer: fine)") ? "Mouse or trackpad (fine)" : "None"],
        ["Hover", yes(mq("(hover: hover)"))],
        ["Connection", n.connection ? `${n.connection.effectiveType ?? "?"}${n.connection.downlink ? `, ~${n.connection.downlink} Mbit/s` : ""}${n.connection.saveData ? ", Data Saver on" : ""}` : "Not shared"],
        ["Graphics", webgl],
      ],
    },
    {
      group: "Preferences",
      rows: [
        ["Colour scheme", mq("(prefers-color-scheme: dark)") ? "Dark" : "Light"],
        ["Reduced motion", yes(mq("(prefers-reduced-motion: reduce)"))],
        ["More contrast", yes(mq("(prefers-contrast: more)"))],
        ["Forced colours", yes(mq("(forced-colors: active)"))],
        ["Reduced data", yes(mq("(prefers-reduced-data: reduce)"))],
      ],
    },
    {
      group: "Features",
      rows: [
        ["WebAssembly", yes(typeof WebAssembly === "object")],
        ["Service workers", yes("serviceWorker" in n)],
        ["WebGPU", yes("gpu" in n)],
        ["WebRTC", yes(typeof RTCPeerConnection === "function")],
        ["Web Share", yes("share" in n)],
        ["Clipboard API", yes(!!n.clipboard)],
        ["Notifications", "Notification" in window ? Notification.permission : "Not supported"],
        ["Bluetooth", yes("bluetooth" in n)],
        ["USB", yes("usb" in n)],
        ["File System Access", yes("showOpenFilePicker" in window)],
        ["View Transitions", yes("startViewTransition" in document)],
        ["IndexedDB", yes(!!window.indexedDB)],
        ["Local storage", (() => { try { localStorage.setItem("__t", "1"); localStorage.removeItem("__t"); return "Yes"; } catch { return "Blocked"; } })()],
        ["AVIF images", "Checking…"],
        ["WebP images", "Checking…"],
      ],
    },
  ];
}

function imageSupport(src: string) {
  return new Promise<boolean>((res) => {
    const img = new Image();
    img.onload = () => res(img.width > 0);
    img.onerror = () => res(false);
    img.src = src;
  });
}

function BrowserInfo() {
  const [groups, setGroups] = useState<{ group: string; rows: Row[] }[] | null>(null);
  useEffect(() => {
    const update = () => setGroups(gather());
    update();
    window.addEventListener("resize", update);
    (async () => {
      const [avif, webp] = await Promise.all([
        imageSupport("data:image/avif;base64,AAAAIGZ0eXBhdmlmAAAAAGF2aWZtaWYxbWlhZk1BMUIAAADybWV0YQAAAAAAAAAoaGRscgAAAAAAAAAAcGljdAAAAAAAAAAAAAAAAGxpYmF2aWYAAAAADnBpdG0AAAAAAAEAAAAeaWxvYwAAAABEAAABAAEAAAABAAABGgAAAB0AAAAoaWluZgAAAAAAAQAAABppbmZlAgAAAAABAABhdjAxQ29sb3IAAAAAamlwcnAAAABLaXBjbwAAABRpc3BlAAAAAAAAAAIAAAACAAAAEHBpeGkAAAAAAwgICAAAAAxhdjFDgQ0MAAAAABNjb2xybmNseAACAAIAAYAAAAAXaXBtYQAAAAAAAAABAAEEAQKDBAAAACVtZGF0EgAKCBgANogQEAwgMg8f8D///8WfhwB8+ErK42A="),
        imageSupport("data:image/webp;base64,UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA"),
      ]);
      setGroups((g) => g && g.map((x) => (x.group === "Features" ? { ...x, rows: x.rows.map(([k, v]) => [k, k === "AVIF images" ? (avif ? "Yes" : "No") : k === "WebP images" ? (webp ? "Yes" : "No") : v] as Row) } : x)));
    })();
    return () => window.removeEventListener("resize", update);
  }, []);
  if (!groups) return <Panel title="This browser"><p className="text-[14px] text-fg-muted">Reading your browser…</p></Panel>;
  const text = groups.map((g) => `## ${g.group}\n${g.rows.map(([k, v]) => `${k}: ${v}`).join("\n")}`).join("\n\n");
  return (
    <Panel title="This browser" actions={<CopyButton text={text} label="Copy all" />}>
      <p className="mb-3 text-[13px] text-fg-muted">Read from your browser on this page. Nothing is sent or stored. Handy to paste into a bug report.</p>
      <div className="grid gap-x-8 lg:grid-cols-2">
        {groups.map((g) => (
          <div key={g.group}>
            <ReportHeading>{g.group}</ReportHeading>
            <KeyValues rows={g.rows.map(([k, v]) => [k, <span key={k} className="break-all">{v}</span>])} />
          </div>
        ))}
      </div>
    </Panel>
  );
}

// ── Keyboard ─────────────────────────────────────────────────────────────

interface KeyEv {
  type: string;
  key: string;
  code: string;
  keyCode: number;
  location: number;
  mods: string[];
  repeat: boolean;
  t: number;
}

const LOCATION = ["Standard", "Left", "Right", "Numpad"];

function Keyboard() {
  const [last, setLast] = useState<KeyEv | null>(null);
  const [log, setLog] = useState<KeyEv[]>([]);
  const [held, setHeld] = useState<string[]>([]);
  const [seen, setSeen] = useState<string[]>([]);
  const [block, setBlock] = useState(true);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      // Let Tab move focus out when blocking is off; stop browser shortcuts when it's on.
      if (block && e.type === "keydown" && !(e.metaKey && e.key.toLowerCase() === "r")) e.preventDefault();
      const ev: KeyEv = { type: e.type, key: e.key, code: e.code, keyCode: e.keyCode, location: e.location, mods: [e.ctrlKey && "Ctrl", e.altKey && "Alt", e.shiftKey && "Shift", e.metaKey && "Meta"].filter(Boolean) as string[], repeat: e.repeat, t: Math.round(e.timeStamp) };
      if (e.type === "keydown") {
        setLast(ev);
        setHeld((h) => (h.includes(e.code) ? h : [...h, e.code]));
        setSeen((s) => (s.includes(e.code) ? s : [...s, e.code]));
      } else setHeld((h) => h.filter((c) => c !== e.code));
      setLog((l) => [ev, ...l].slice(0, 40));
    };
    const clear = () => setHeld([]);
    window.addEventListener("keydown", on);
    window.addEventListener("keyup", on);
    window.addEventListener("blur", clear);
    return () => {
      window.removeEventListener("keydown", on);
      window.removeEventListener("keyup", on);
      window.removeEventListener("blur", clear);
    };
  }, [block]);

  const keyLabel = (k: string) => (k === " " ? "Space" : k);
  const js = last ? `if (event.code === "${last.code}") { … }   // key: ${JSON.stringify(last.key)}` : "";
  return (
    <div className="space-y-4">
      <div ref={box} tabIndex={0} className="card flex min-h-[220px] flex-col items-center justify-center gap-3 px-4 py-8 text-center outline-none focus-visible:ring-2 focus-visible:ring-brand-500" aria-live="polite">
        {last ? (
          <>
            <p className="font-display text-[56px] font-bold leading-none text-fg">{keyLabel(last.key)}</p>
            <div className="flex flex-wrap justify-center gap-1.5">
              {last.mods.map((m) => (
                <span key={m} className="rounded-md bg-brand-500/15 px-2 py-0.5 text-[12.5px] font-semibold text-fg">
                  {m}
                </span>
              ))}
              {last.repeat && <span className="rounded-md bg-amber-500/15 px-2 py-0.5 text-[12.5px] text-amber-300">Held (repeating)</span>}
            </div>
          </>
        ) : (
          <p className="text-[16px] text-fg-muted">Press any key</p>
        )}
        {held.length > 1 && <p className="text-[13px] text-fg-muted">Held together: {held.join(" + ")}</p>}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Event" actions={js ? <CopyButton text={js} label="Copy check" /> : undefined}>
          {last ? (
            <KeyValues
              mono
              rows={[
                ["event.key", JSON.stringify(last.key)],
                ["event.code", JSON.stringify(last.code)],
                ["event.keyCode (old)", String(last.keyCode)],
                ["event.location", `${last.location} (${LOCATION[last.location] ?? "?"})`],
                ["Modifiers", last.mods.join(" + ") || "none"],
              ]}
            />
          ) : (
            <p className="text-[14px] text-fg-muted">key is the character typed (it changes with layout and Shift). code is the physical key, the same on every layout: use it for game controls and shortcuts.</p>
          )}
          <label className="mt-3 flex items-center gap-2 text-[13px] text-fg-muted">
            <input type="checkbox" className="h-4 w-4 accent-brand-500" checked={block} onChange={(e) => setBlock(e.target.checked)} />
            Stop browser shortcuts while testing (Tab, Ctrl+S, F5…)
          </label>
        </Panel>
        <Panel
          title={`Log · ${seen.length} different keys`}
          actions={
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => (setLog([]), setSeen([]), setLast(null))}>
              Clear
            </button>
          }
        >
          <ol className="max-h-[260px] space-y-0.5 overflow-y-auto font-mono text-[12.5px]">
            {log.map((e, i) => (
              <li key={i} className={cn("flex gap-3", e.type === "keyup" ? "text-fg-subtle" : "text-fg")}>
                <span className="w-14 shrink-0">{e.type === "keydown" ? "down" : "up"}</span>
                <span className="w-20 shrink-0 truncate">{keyLabel(e.key)}</span>
                <span className="truncate">{e.code}</span>
              </li>
            ))}
            {!log.length && <li className="text-fg-subtle">Events appear here.</li>}
          </ol>
        </Panel>
      </div>
      <p className="text-[12.5px] text-fg-subtle">Some keys never reach a web page: the OS keeps Fn, Cmd+Tab, Alt+Tab, Ctrl+Alt+Del and media keys on many keyboards.</p>
    </div>
  );
}

export default function DeviceTools({ tool }: { tool: ToolDef }) {
  if (tool.slug === "user-agent") return <TextShell spec={preset(uaSpec)} />;
  if (tool.slug === "browser-info") return <BrowserInfo />;
  return <Keyboard />;
}
