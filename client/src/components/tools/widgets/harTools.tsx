"use client";

/** Reads a .har export from DevTools (lib/tools/engines/har.ts). The file is read in this tab and never uploaded. */
import { analyzeHar, bytes, ms, type HarEntry } from "@/lib/tools/engines/har";
import { InspectorShell, type Report } from "../shells/InspectorShell";

const MAX = 200 * 1024 * 1024;

const short = (url: string) => {
  try {
    const u = new URL(url);
    const p = u.pathname.length > 48 ? `…${u.pathname.slice(-46)}` : u.pathname;
    return `${u.host}${p}${u.search ? "?…" : ""}`;
  } catch {
    return url.slice(0, 60);
  }
};

const Url = ({ e }: { e: HarEntry }) => (
  <span title={e.url} className="break-all">
    {e.method} {short(e.url)}
  </span>
);

async function inspect(file: File): Promise<Report> {
  if (file.size > MAX) throw new Error(`This HAR is ${bytes(file.size)}. Files up to 200 MB can be read in the browser; record a shorter session.`);
  const h = analyzeHar(await file.text());
  const alerts: Report["alerts"] = [];
  if (h.secrets.length) alerts.push({ tone: "warn", text: `${h.secrets.length} request${h.secrets.length === 1 ? " carries" : "s carry"} cookies or auth headers (${[...new Set(h.secrets.map((s) => s.header))].join(", ")}). Remove them before sharing this file: anyone with it can act as you.` });
  if (h.failed.length) alerts.push({ tone: "warn", text: `${h.failed.length} request${h.failed.length === 1 ? "" : "s"} failed (status 4xx, 5xx or no response).` });
  if (h.uncompressed.length) alerts.push({ tone: "info", text: `${h.uncompressed.length} text response${h.uncompressed.length === 1 ? " was" : "s were"} sent without gzip or Brotli.` });
  if (h.duplicates.length) alerts.push({ tone: "info", text: `${h.duplicates.length} URL${h.duplicates.length === 1 ? " was" : "s were"} requested more than once.` });
  if (!alerts.length) alerts.push({ tone: "ok", text: "No failed requests, exposed credentials or duplicates found." });

  const page = h.pages[0];
  return {
    alerts,
    sections: [
      {
        title: "Summary",
        rows: [
          ["Requests", h.requests.toLocaleString("en-IN")],
          ["Transferred", bytes(h.transfer)],
          ["Uncompressed size", bytes(h.size)],
          ["First to last request", ms(h.span)],
          ...(page?.onContentLoad ? ([["DOMContentLoaded", ms(page.onContentLoad)]] as [string, string][]) : []),
          ...(page?.onLoad ? ([["Load event", ms(page.onLoad)]] as [string, string][]) : []),
          ...(page?.title ? ([["Page", page.title]] as [string, string][]) : []),
          ["Recorded with", h.creator || "Unknown"],
        ],
      },
      { title: "Slowest requests", mono: true, rows: h.slowest.map((e) => [ms(e.time), <Url key={e.url + e.started} e={e} />]) },
      { title: "Largest downloads", mono: true, rows: h.largest.map((e) => [bytes(e.transfer), <Url key={e.url + e.started} e={e} />]) },
      { title: "By type", rows: h.byType.map((t) => [t.type, `${t.count} · ${bytes(t.transfer)} · ${ms(t.time)} total`]) },
      { title: "By domain", mono: true, rows: h.byDomain.slice(0, 25).map((d) => [d.domain, `${d.count} · ${bytes(d.transfer)}`]) },
      { title: "By status", rows: h.byStatus.map((s) => [s.status, String(s.count)]) },
      ...(h.failed.length ? [{ title: "Failed requests", mono: true, rows: h.failed.slice(0, 50).map((e) => [String(e.status || "no response"), <Url key={e.url + e.started} e={e} />] as [string, React.ReactNode]) }] : []),
      ...(h.duplicates.length ? [{ title: "Requested more than once", mono: true, collapsed: true, rows: h.duplicates.slice(0, 50).map((d) => [`${d.count}×`, short(d.url)] as [string, string]) }] : []),
      ...(h.secrets.length ? [{ title: "Sensitive headers", mono: true, collapsed: true, rows: h.secrets.slice(0, 50).map((s) => [s.header, short(s.url)] as [string, string]) }] : []),
    ],
  };
}

export default function HarTools() {
  return <InspectorShell accept=".har,application/json" label="Choose a .har file" inspect={inspect} />;
}
