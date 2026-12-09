/**
 * Markdown ⇄ HTML and a table of contents with GitHub-style anchors.
 * Markdown → HTML is safe to paste into a page: raw HTML is escaped or
 * removed, and only http(s), mailto, tel and relative links are kept.
 */
import { Marked, type Tokens } from "marked";

const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** Links that can't run code: web, mail, phone, and relative paths or #anchors. */
export const safeUrl = (href: string) => {
  const h = href.trim();
  if (/^(https?:|mailto:|tel:)/i.test(h)) return h;
  if (/^[a-z][a-z0-9+.-]*:/i.test(h)) return null;
  return h;
};

// ── Heading anchors ──────────────────────────────────────────────────────

/** Plain text of inline Markdown (for headings in a TOC). */
export const inlineText = (md: string) =>
  md
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]*)\]\[[^\]]*\]/g, "$1")
    .replace(/`([^`]*)`/g, "$1")
    .replace(/(\*\*|__)(.+?)\1/g, "$2")
    .replace(/(\*|_)(.+?)\1/g, "$2")
    .replace(/~~(.+?)~~/g, "$1")
    .replace(/<[^>]+>/g, "")
    .trim();

/** GitHub's anchor rule: lower case, punctuation removed, spaces → "-"; repeats get -1, -2… */
export function anchorMaker() {
  const used = new Map<string, number>();
  return (text: string) => {
    const base = inlineText(text)
      .toLowerCase()
      .replace(/[^\p{L}\p{M}\p{N}\s_-]/gu, "")
      .replace(/\s/g, "-");
    const n = used.get(base) ?? 0;
    used.set(base, n + 1);
    return n ? `${base}-${n}` : base;
  };
}

// ── Markdown → HTML ──────────────────────────────────────────────────────

export interface MdToHtmlOptions {
  /** Raw HTML inside the Markdown: shown as text, or left out. */
  rawHtml: "escape" | "remove";
  /** A single line break becomes <br> (as in chat apps and GitHub comments). */
  breaks: boolean;
  headingIds: boolean;
}

export function markdownToHtml(md: string, o: MdToHtmlOptions): string {
  const anchor = anchorMaker();
  type Parser = { parser: { parseInline: (t: Tokens.Generic[]) => string } };
  const marked = new Marked({
    gfm: true,
    breaks: o.breaks,
    renderer: {
      html: (t: Tokens.HTML | Tokens.Tag) => (o.rawHtml === "remove" ? "" : escapeHtml(t.text)),
      heading(this: Parser, t: Tokens.Heading) {
        const inner = this.parser.parseInline(t.tokens);
        return o.headingIds ? `<h${t.depth} id="${escapeHtml(anchor(t.text))}">${inner}</h${t.depth}>\n` : `<h${t.depth}>${inner}</h${t.depth}>\n`;
      },
      link(this: Parser, t: Tokens.Link) {
        const text = this.parser.parseInline(t.tokens);
        const href = safeUrl(t.href);
        if (!href) return text;
        const external = /^https?:/i.test(href);
        return `<a href="${escapeHtml(href)}"${t.title ? ` title="${escapeHtml(t.title)}"` : ""}${external ? ' rel="noopener noreferrer"' : ""}>${text}</a>`;
      },
      image: (t: Tokens.Image) => {
        const src = safeUrl(t.href);
        return src ? `<img src="${escapeHtml(src)}" alt="${escapeHtml(t.text)}"${t.title ? ` title="${escapeHtml(t.title)}"` : ""}>` : escapeHtml(t.text);
      },
    },
  });
  return (marked.parse(md, { async: false }) as string).trim();
}

// ── HTML → Markdown ──────────────────────────────────────────────────────

export interface HtmlToMdOptions {
  headings: "atx" | "setext";
  bullet: "-" | "*" | "+";
  emphasis: "_" | "*";
  /** Keep images as ![alt](src). */
  images: boolean;
}

/** Converts HTML to Markdown. Scripts, styles, forms and embedded frames are dropped; tables become GFM tables. */
export async function htmlToMarkdown(html: string, o: HtmlToMdOptions): Promise<string> {
  const { default: TurndownService } = await import("turndown");
  const td = new TurndownService({ headingStyle: o.headings, bulletListMarker: o.bullet, emDelimiter: o.emphasis, codeBlockStyle: "fenced", hr: "---" });
  td.remove(["script", "style", "noscript", "iframe", "object", "embed", "form", "button", "select", "textarea", "template", "head"] as never);
  if (!o.images) td.remove("img");
  td.addRule("unsafe-links", {
    filter: (n) => n.nodeName === "A" && !safeUrl(n.getAttribute("href") ?? ""),
    replacement: (content) => content,
  });
  const cell = (n: Node) => (n.textContent ?? "").replace(/\s+/g, " ").trim().replace(/\|/g, "\\|");
  td.addRule("table", {
    filter: "table",
    replacement: (_content, node) => {
      // getElementsByTagName and childNodes work in browsers and in the DOM turndown uses on servers.
      const trs = (node as Element).getElementsByTagName("tr");
      const rows: string[][] = [];
      for (let i = 0; i < trs.length; i++) {
        const cells: string[] = [];
        trs[i].childNodes.forEach((c) => /^T[DH]$/.test(c.nodeName) && cells.push(cell(c)));
        rows.push(cells);
      }
      if (!rows.length) return "";
      const width = Math.max(...rows.map((r) => r.length));
      const pad = (r: string[]) => [...r, ...Array(width - r.length).fill("")];
      const [head, ...body] = rows.map(pad);
      return `\n\n| ${head.join(" | ")} |\n| ${head.map(() => "---").join(" | ")} |\n${body.map((r) => `| ${r.join(" | ")} |`).join("\n")}\n\n`;
    },
  });
  // "- item" rather than turndown's "-   item"; nested lines indent to the text.
  td.addRule("listItem", {
    filter: "li",
    replacement: (content, node, opts) => {
      const parent = node.parentNode as Element | null;
      let prefix = `${opts.bulletListMarker} `;
      if (parent?.nodeName === "OL") {
        let index = 0;
        for (let p = node.previousSibling; p; p = p.previousSibling) if (p.nodeName === "LI") index++;
        prefix = `${Number(parent.getAttribute("start") ?? 1) + index}. `;
      }
      const body = content.replace(/^\n+/, "").replace(/\n+$/, "\n").replace(/\n/gm, `\n${" ".repeat(prefix.length)}`);
      return prefix + body + (node.nextSibling && !/\n$/.test(body) ? "\n" : "");
    },
  });
  td.addRule("strike", { filter: ["del", "s", "strike"] as never, replacement: (c) => `~~${c}~~` });
  return td.turndown(html).replace(/\n{3,}/g, "\n\n").trim();
}

// ── Table of contents ────────────────────────────────────────────────────

export interface Heading {
  level: number;
  text: string;
  anchor: string;
  line: number;
}

/** ATX (# …) and setext (underlined) headings, outside code blocks. */
export function headings(md: string): Heading[] {
  const anchor = anchorMaker();
  const out: Heading[] = [];
  const lines = md.replace(/\r\n?/g, "\n").split("\n");
  let fence: string | null = null;
  lines.forEach((line, i) => {
    const f = /^\s{0,3}(`{3,}|~{3,})/.exec(line);
    if (f) {
      if (!fence) fence = f[1][0];
      else if (f[1][0] === fence) fence = null;
      return;
    }
    if (fence) return;
    const atx = /^\s{0,3}(#{1,6})\s+(.+?)\s*#*\s*$/.exec(line);
    if (atx) {
      out.push({ level: atx[1].length, text: inlineText(atx[2]), anchor: anchor(atx[2]), line: i + 1 });
      return;
    }
    const next = lines[i + 1];
    if (line.trim() && next && /^\s{0,3}(=+|-+)\s*$/.test(next) && !/^\s{0,3}([-*+]|\d+[.)])\s/.test(line)) {
      out.push({ level: next.trim()[0] === "=" ? 1 : 2, text: inlineText(line.trim()), anchor: anchor(line.trim()), line: i + 1 });
    }
  });
  return out;
}

export interface TocOptions {
  minLevel: number;
  maxLevel: number;
  ordered: boolean;
  links: boolean;
}

export function tableOfContents(md: string, o: TocOptions): string {
  const hs = headings(md).filter((h) => h.level >= o.minLevel && h.level <= o.maxLevel);
  if (!hs.length) return "";
  const top = Math.min(...hs.map((h) => h.level));
  const counters: number[] = [];
  return hs
    .map((h) => {
      const depth = h.level - top;
      counters.length = depth + 1;
      counters[depth] = (counters[depth] ?? 0) + 1;
      const label = o.links ? `[${h.text.replace(/([\[\]])/g, "\\$1")}](#${h.anchor})` : h.text;
      return `${"  ".repeat(depth)}${o.ordered ? `${counters[depth]}.` : "-"} ${label}`;
    })
    .join("\n");
}

/** The document with the TOC placed at a <!-- toc --> marker (replacing an older TOC there), or after the first H1. */
export function insertToc(md: string, toc: string): string {
  const block = `<!-- toc -->\n${toc}\n<!-- tocstop -->`;
  if (/<!--\s*toc\s*-->/i.test(md)) {
    return md.replace(/<!--\s*toc\s*-->[\s\S]*?(<!--\s*tocstop\s*-->|$(?![\s\S]))/i, (m, stop) => (stop ? block : `${block}\n`));
  }
  const h1 = headings(md).find((h) => h.level === 1);
  if (!h1) return `${block}\n\n${md}`;
  const lines = md.split("\n");
  const at = /^\s{0,3}(=+)\s*$/.test(lines[h1.line] ?? "") ? h1.line + 1 : h1.line;
  return [...lines.slice(0, at), "", block, ...lines.slice(at)].join("\n");
}
