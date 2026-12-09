"use client";

/** Searchable references. HTTP status codes first; MIME types, headers and the rest reuse this module. */
import { HTTP_STATUS, STATUS_CLASSES, classOf, type HttpStatus } from "@/lib/tools/data/httpStatus";
import { MIME_GROUPS, MIME_TYPES, type MimeType } from "@/lib/tools/data/mimeTypes";
import { HEADER_GROUPS, HTTP_HEADERS, type HttpHeader } from "@/lib/tools/data/httpHeaders";
import { GIT_COMMANDS, GIT_GROUPS, type GitCommand } from "@/lib/tools/data/gitCommands";
import type { ToolDef } from "@/lib/tools/registry";
import { ReferenceShell, type ReferenceSpec } from "../shells/ReferenceShell";
import { CopyButton } from "../shells/parts";
import { cn } from "@/lib/cn";

const TINT: Record<string, string> = {
  "1xx": "bg-sky-500/10 text-sky-300",
  "2xx": "bg-emerald-500/10 text-emerald-300",
  "3xx": "bg-violet-500/10 text-violet-300",
  "4xx": "bg-amber-500/10 text-amber-300",
  "5xx": "bg-rose-500/10 text-rose-300",
};

const httpStatus: ReferenceSpec<HttpStatus> = {
  rows: HTTP_STATUS,
  id: (s) => String(s.code),
  group: (s) => classOf(s.code),
  groups: STATUS_CLASSES,
  placeholder: "Search a code or word, like 404, redirect or timeout",
  haystack: (s) => `${s.code} ${s.name} ${s.meaning} ${s.tip ?? ""}`,
  Row: ({ row: s }) => (
    <div className="flex gap-4">
      <a href={`#${s.code}`} className={cn("flex h-9 w-14 shrink-0 items-center justify-center rounded-lg font-mono text-[15px] font-semibold", TINT[classOf(s.code)])} aria-label={`Link to ${s.code}`}>
        {s.code}
      </a>
      <div className="min-w-0 flex-1">
        <h3 className="text-[15px] font-semibold text-fg">
          {s.code} {s.name}
        </h3>
        <p className="mt-0.5 text-[14px] leading-relaxed text-fg-muted">{s.meaning}</p>
        {s.tip && <p className="mt-1 text-[13.5px] leading-relaxed text-fg">{s.tip}</p>}
        {s.spec && <p className="mt-1 text-[12px] text-fg-subtle">Defined in {s.spec}</p>}
      </div>
      <CopyButton text={`${s.code} ${s.name}`} label="Copy" className="hidden self-start sm:inline-flex" />
    </div>
  ),
};

// ── MIME types ───────────────────────────────────────────────────────────

const mime: ReferenceSpec<MimeType> = {
  rows: MIME_TYPES,
  id: (m) => m.type,
  group: (m) => m.group,
  groups: MIME_GROUPS,
  placeholder: "Search an extension or type, like .webp, docx or application/json",
  haystack: (m) => `${m.type} ${m.ext.map((e) => `.${e} ${e}`).join(" ")} ${m.name} ${m.note ?? ""}`,
  Row: ({ row: m }) => (
    <div className="flex gap-4">
      <div className="min-w-0 flex-1">
        <h3 className="break-all font-mono text-[14.5px] font-semibold text-fg">{m.type}</h3>
        <p className="mt-0.5 text-[14px] text-fg-muted">
          {m.name} · {m.ext.map((e) => `.${e}`).join(", ")}
        </p>
        {m.note && <p className="mt-1 text-[13.5px] leading-relaxed text-fg">{m.note}</p>}
      </div>
      <CopyButton text={m.type} label="Copy" className="self-start" />
    </div>
  ),
};

// ── HTTP headers ─────────────────────────────────────────────────────────

const DIR: Record<HttpHeader["dir"], string> = { request: "Request", response: "Response", both: "Request and response" };

const headers: ReferenceSpec<HttpHeader> = {
  rows: HTTP_HEADERS,
  id: (h) => h.name.toLowerCase(),
  group: (h) => h.group,
  groups: HEADER_GROUPS,
  placeholder: "Search a header or topic, like cache, CORS or Content-Security-Policy",
  haystack: (h) => `${h.name} ${h.meaning} ${h.example} ${h.tip ?? ""} ${h.dir}`,
  Row: ({ row: h }) => (
    <div className="min-w-0">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h3 className="font-mono text-[15px] font-semibold text-fg">{h.name}</h3>
        <span className="rounded bg-sunken px-1.5 py-0.5 text-[11.5px] text-fg-muted">{DIR[h.dir]}</span>
      </div>
      <p className="mt-1 text-[14px] leading-relaxed text-fg-muted">{h.meaning}</p>
      <div className="mt-1.5 flex items-start gap-2">
        <code className="min-w-0 flex-1 break-all rounded-md bg-sunken px-2 py-1 font-mono text-[12.5px] text-fg">
          {h.name}: {h.example}
        </code>
        <CopyButton text={`${h.name}: ${h.example}`} label="" />
      </div>
      {h.tip && <p className="mt-1.5 text-[13.5px] leading-relaxed text-fg">{h.tip}</p>}
    </div>
  ),
};

// ── Git commands ─────────────────────────────────────────────────────────

const git: ReferenceSpec<GitCommand> = {
  rows: GIT_COMMANDS,
  id: (c) => c.id,
  group: (c) => c.group,
  groups: GIT_GROUPS,
  placeholder: "Search what you want to do, like undo commit, rename branch or stash",
  haystack: (c) => `${c.cmd} ${c.task} ${c.note ?? ""}`,
  Row: ({ row: c }) => (
    <div className="min-w-0">
      <p className="text-[14.5px] font-medium text-fg">{c.task}</p>
      <div className="mt-1 flex items-start gap-2">
        <code className={cn("min-w-0 flex-1 break-all rounded-md px-2 py-1 font-mono text-[13px]", c.danger ? "bg-rose-500/10 text-rose-200" : "bg-sunken text-fg")}>{c.cmd}</code>
        <CopyButton text={c.cmd} label="" />
      </div>
      {c.note && <p className={cn("mt-1 text-[13.5px] leading-relaxed", c.danger ? "text-rose-300" : "text-fg-muted")}>{c.danger && "Careful: "}{c.note}</p>}
    </div>
  ),
};

// ── ASCII ────────────────────────────────────────────────────────────────

interface Ascii {
  code: number;
  char: string;
  name: string;
}

const CONTROL = ["NUL Null", "SOH Start of heading", "STX Start of text", "ETX End of text", "EOT End of transmission", "ENQ Enquiry", "ACK Acknowledge", "BEL Bell", "BS Backspace", "HT Horizontal tab (\\t)", "LF Line feed (\\n)", "VT Vertical tab", "FF Form feed", "CR Carriage return (\\r)", "SO Shift out", "SI Shift in", "DLE Data link escape", "DC1 Device control 1 (XON)", "DC2 Device control 2", "DC3 Device control 3 (XOFF)", "DC4 Device control 4", "NAK Negative acknowledge", "SYN Synchronous idle", "ETB End of transmission block", "CAN Cancel", "EM End of medium", "SUB Substitute", "ESC Escape", "FS File separator", "GS Group separator", "RS Record separator", "US Unit separator"];

const ASCII: Ascii[] = Array.from({ length: 128 }, (_, code) => {
  if (code < 32) {
    const [abbr, ...rest] = CONTROL[code].split(" ");
    return { code, char: abbr, name: rest.join(" ") };
  }
  if (code === 32) return { code, char: "SP", name: "Space" };
  if (code === 127) return { code, char: "DEL", name: "Delete" };
  const ch = String.fromCharCode(code);
  const name = /[0-9]/.test(ch) ? `Digit ${ch}` : /[A-Z]/.test(ch) ? `Capital ${ch}` : /[a-z]/.test(ch) ? `Small ${ch}` : "Symbol";
  return { code, char: ch, name };
});

const ASCII_GROUP = (a: Ascii) => (a.code < 32 || a.code === 127 ? "control" : /[0-9]/.test(a.char) && a.char.length === 1 ? "digits" : /[A-Za-z]/.test(a.char) && a.char.length === 1 ? "letters" : "symbols");

const ascii: ReferenceSpec<Ascii> = {
  rows: ASCII,
  id: (a) => String(a.code),
  group: ASCII_GROUP,
  groups: [
    { id: "control", label: "Control characters" },
    { id: "symbols", label: "Space and symbols" },
    { id: "digits", label: "Digits" },
    { id: "letters", label: "Letters" },
  ],
  placeholder: "Search a character, code or name, like 65, 0x41, @ or tab",
  haystack: (a) => `${a.code} 0x${a.code.toString(16)} ${a.code.toString(16).toUpperCase()} ${a.char} ${a.name}`,
  Row: ({ row: a }) => {
    const printable = a.code > 32 && a.code < 127;
    return (
      <div className="flex items-center gap-4">
        <span className={cn("flex h-10 w-12 shrink-0 items-center justify-center rounded-lg bg-sunken font-mono text-fg", printable ? "text-[20px] font-semibold" : "text-[12px] text-fg-muted")}>{a.char}</span>
        <dl className="grid min-w-0 flex-1 grid-cols-2 gap-x-4 gap-y-0.5 font-mono text-[13px] sm:grid-cols-5">
          {[
            ["Dec", String(a.code)],
            ["Hex", `0x${a.code.toString(16).toUpperCase().padStart(2, "0")}`],
            ["Oct", a.code.toString(8).padStart(3, "0")],
            ["Bin", a.code.toString(2).padStart(8, "0")],
            ["HTML", `&#${a.code};`],
          ].map(([k, v]) => (
            <div key={k} className="flex gap-1.5">
              <dt className="text-fg-subtle">{k}</dt>
              <dd className="text-fg">{v}</dd>
            </div>
          ))}
        </dl>
        <p className="hidden w-48 shrink-0 text-[13px] text-fg-muted md:block">{a.name}</p>
      </div>
    );
  },
};

const REFERENCES: Record<string, ReferenceSpec<never>> = {
  "http-status": httpStatus as unknown as ReferenceSpec<never>,
  "mime-lookup": mime as unknown as ReferenceSpec<never>,
  "http-headers-reference": headers as unknown as ReferenceSpec<never>,
  "git-commands": git as unknown as ReferenceSpec<never>,
  "ascii-table": ascii as unknown as ReferenceSpec<never>,
};

export default function ReferenceTools({ tool }: { tool: ToolDef }) {
  const spec = REFERENCES[tool.slug];
  return spec ? <ReferenceShell spec={spec} /> : null;
}
