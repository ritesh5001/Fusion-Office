"use client";

/** Markdown ⇄ HTML and the table-of-contents builder (lib/tools/engines/markdown.ts). */
import * as M from "@/lib/tools/engines/markdown";
import { Segmented, Select } from "../controls";
import type { TextToolSpec } from "../shells/TextShell";
import { Check, plural, preset, textWidget } from "./kit";

const MD_SAMPLE = `# Fusion Office release notes

Version **2.4** is out. Everything still runs *in your browser*: [see how](https://example.com/privacy).

## What's new

- Over 100 text and developer tools
- Faster PDF merge
- [x] Dark mode everywhere
- [ ] Offline install

## Shortcuts

| Keys | Does |
| --- | --- |
| \`Ctrl+K\` | Search tools |
| \`Ctrl+Enter\` | Run |

\`\`\`js
const words = text.trim().split(/\\s+/).length;
\`\`\`

> Tip: links that start with javascript: are removed. <script>alert(1)</script>
`;

/** The preview frame: a sandbox with no scripts, forms or same-origin access, styled to read like a document. */
function Preview({ html }: { html: string }) {
  const doc = `<!doctype html><html><head><meta charset="utf-8"><base target="_blank"><style>
  :root{color-scheme:light}body{font:15px/1.6 system-ui,sans-serif;margin:0;padding:14px 18px;color:#1c1c22;background:#fff}
  img{max-width:100%}pre{background:rgba(127,127,127,.12);padding:10px 12px;border-radius:8px;overflow:auto}
  code{font:13px ui-monospace,monospace}table{border-collapse:collapse}th,td{border:1px solid rgba(127,127,127,.35);padding:4px 10px}
  blockquote{margin:0;padding-left:12px;border-left:3px solid #d4d4dc;color:#55555f}a{color:#4f46e5}
  </style></head><body>${html}</body></html>`;
  return <iframe title="Preview" sandbox="allow-popups" srcDoc={doc} className="h-full min-h-[260px] w-full rounded-lg bg-white" />;
}

type ToHtml = M.MdToHtmlOptions & { show: "preview" | "html" };

const toHtml: TextToolSpec<ToHtml> = {
  defaults: { show: "preview", rawHtml: "escape", breaks: false, headingIds: true },
  sample: MD_SAMPLE,
  accept: ".md,.markdown,.txt",
  inputLabel: "Markdown",
  outputType: "text/html",
  placeholder: "Paste Markdown or open a .md file.",
  outputFilename: () => "document.html",
  Options: ({ options: o, set }) => (
    <>
      <Segmented<ToHtml["show"]>
        label="Show"
        value={o.show}
        onChange={(show) => set({ show })}
        options={[
          { value: "preview", label: "Preview" },
          { value: "html", label: "HTML code" },
        ]}
      />
      <Select<M.MdToHtmlOptions["rawHtml"]>
        label="HTML inside the Markdown"
        value={o.rawHtml}
        onChange={(rawHtml) => set({ rawHtml })}
        options={[
          { value: "escape", label: "Show it as text" },
          { value: "remove", label: "Leave it out" },
        ]}
      />
      <Check label="Line break = <br>" checked={o.breaks} onChange={(breaks) => set({ breaks })} />
      <Check label="IDs on headings" checked={o.headingIds} onChange={(headingIds) => set({ headingIds })} />
    </>
  ),
  transform: (input, o) => {
    const output = M.markdownToHtml(input, o);
    return { output, stats: [plural(M.headings(input).length, "heading")], view: o.show === "preview" ? <Preview html={output} /> : undefined };
  },
};

const HTML_SAMPLE = `<article>
  <h1>Order received</h1>
  <p>Thanks, <strong>Asha</strong>! Your order <a href="https://example.com/orders/1042">#1042</a> is <em>confirmed</em>.</p>
  <h2>Items</h2>
  <ul><li>Pens × 3</li><li>Notebook × 1</li></ul>
  <table><tr><th>Item</th><th>Price</th></tr><tr><td>Pens</td><td>₹60</td></tr><tr><td>Notebook</td><td>₹145.50</td></tr></table>
  <pre><code>Tracking: FO-1042-PUNE</code></pre>
  <script>track()</script>
</article>`;

const toMarkdown: TextToolSpec<M.HtmlToMdOptions> = {
  defaults: { headings: "atx", bullet: "-", emphasis: "_", images: true },
  sample: HTML_SAMPLE,
  accept: ".html,.htm,.txt",
  inputLabel: "HTML",
  outputLabel: "Markdown",
  outputType: "text/markdown",
  loading: "Loading the converter…",
  placeholder: "Paste HTML (a whole page or a fragment) or open an .html file.",
  outputFilename: () => "converted.md",
  Options: ({ options: o, set }) => (
    <>
      <Segmented<M.HtmlToMdOptions["headings"]>
        label="Headings"
        value={o.headings}
        onChange={(headings) => set({ headings })}
        options={[
          { value: "atx", label: "# Heading" },
          { value: "setext", label: "Underlined" },
        ]}
      />
      <Segmented<M.HtmlToMdOptions["bullet"]>
        label="Bullets"
        value={o.bullet}
        onChange={(bullet) => set({ bullet })}
        options={[
          { value: "-", label: "-" },
          { value: "*", label: "*" },
          { value: "+", label: "+" },
        ]}
      />
      <Segmented<M.HtmlToMdOptions["emphasis"]>
        label="Italics"
        value={o.emphasis}
        onChange={(emphasis) => set({ emphasis })}
        options={[
          { value: "_", label: "_text_" },
          { value: "*", label: "*text*" },
        ]}
      />
      <Check label="Keep images" checked={o.images} onChange={(images) => set({ images })} />
    </>
  ),
  transform: async (input, o) => {
    const output = await M.htmlToMarkdown(input, o);
    return { output, stats: [plural(output ? output.split("\n").length : 0, "line")] };
  },
};

type TocOpts = M.TocOptions & { insert: boolean };

const LEVELS = [1, 2, 3, 4, 5, 6].map((l) => ({ value: String(l), label: `H${l}` }));

const toc: TextToolSpec<TocOpts> = {
  defaults: { minLevel: 2, maxLevel: 3, ordered: false, links: true, insert: false },
  sample: `# User guide\n\n<!-- toc -->\n\n## Getting started\n\n### Install\n\n### Your first file\n\n## Tools\n\n### PDF tools\n\n### Text tools\n\n## FAQ\n\n\`\`\`md\n## Not a heading (inside code)\n\`\`\`\n\n## FAQ\n`,
  accept: ".md,.markdown,.txt",
  inputLabel: "Markdown",
  outputType: "text/markdown",
  placeholder: "Paste a Markdown document with headings.",
  emptyOutput: "No headings in the chosen levels.",
  outputFilename: (o) => (o.insert ? "document.md" : "toc.md"),
  Options: ({ options: o, set }) => (
    <>
      <Select label="From" value={String(o.minLevel)} onChange={(v) => set({ minLevel: Number(v), maxLevel: Math.max(o.maxLevel, Number(v)) })} options={LEVELS} />
      <Select label="To" value={String(o.maxLevel)} onChange={(v) => set({ maxLevel: Number(v), minLevel: Math.min(o.minLevel, Number(v)) })} options={LEVELS} />
      <Segmented<"list" | "numbered">
        label="Style"
        value={o.ordered ? "numbered" : "list"}
        onChange={(v) => set({ ordered: v === "numbered" })}
        options={[
          { value: "list", label: "Bullets" },
          { value: "numbered", label: "Numbered" },
        ]}
      />
      <Check label="Link to headings" checked={o.links} onChange={(links) => set({ links })} />
      <Check label="Output the whole document" hint="Puts the contents at <!-- toc -->, or after the title." checked={o.insert} onChange={(insert) => set({ insert })} />
    </>
  ),
  transform: (input, o) => {
    const list = M.tableOfContents(input, o);
    const count = M.headings(input).filter((h) => h.level >= o.minLevel && h.level <= o.maxLevel).length;
    return { output: list && o.insert ? M.insertToc(input, list) : list, stats: [plural(count, "heading")] };
  },
};

export default textWidget({
  "markdown-to-html": preset(toHtml),
  "html-to-markdown": preset(toMarkdown),
  "markdown-toc": preset(toc),
});
