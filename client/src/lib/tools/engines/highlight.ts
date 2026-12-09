/**
 * A small syntax highlighter for code screenshots: comments, strings,
 * numbers, keywords, functions and tags for common languages. Not a parser,
 * so rare syntax may be coloured as plain text.
 */

export type TokenKind = "plain" | "comment" | "string" | "number" | "keyword" | "type" | "function" | "tag" | "attr" | "punct" | "property" | "variable";

export interface Token {
  text: string;
  kind: TokenKind;
}

export type Lang = "javascript" | "typescript" | "python" | "html" | "css" | "json" | "sql" | "bash" | "go" | "java" | "rust" | "php" | "c" | "plain";

export const LANGS: { value: Lang; label: string }[] = [
  { value: "javascript", label: "JavaScript" },
  { value: "typescript", label: "TypeScript" },
  { value: "python", label: "Python" },
  { value: "html", label: "HTML" },
  { value: "css", label: "CSS" },
  { value: "json", label: "JSON" },
  { value: "sql", label: "SQL" },
  { value: "bash", label: "Shell" },
  { value: "go", label: "Go" },
  { value: "java", label: "Java / Kotlin" },
  { value: "rust", label: "Rust" },
  { value: "php", label: "PHP" },
  { value: "c", label: "C / C++ / C#" },
  { value: "plain", label: "Plain text" },
];

const KW: Record<string, string> = {
  javascript: "await async break case catch class const continue debugger default delete do else export extends finally for from function if import in instanceof let new of return static super switch this throw try typeof var void while with yield true false null undefined",
  typescript: "await async break case catch class const continue declare default delete do else enum export extends finally for from function if implements import in instanceof interface let namespace new of private protected public readonly return satisfies static super switch this throw try type typeof var void while yield keyof as is true false null undefined never unknown any",
  python: "and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield True False None self match case",
  sql: "select from where and or not insert into values update set delete create table alter drop index view join left right inner outer full cross on group by order having limit offset as distinct union all case when then else end null is in like between exists primary key foreign references default with returning asc desc count sum avg min max coalesce",
  bash: "if then else elif fi for while do done case esac in function return local export echo exit set unset source cd sudo",
  go: "break case chan const continue default defer else fallthrough for func go goto if import interface map package range return select struct switch type var nil true false",
  java: "abstract boolean break byte case catch char class const continue default do double else enum extends final finally float for if implements import instanceof int interface long native new package private protected public return short static super switch synchronized this throw throws try void volatile while val var fun when object data true false null",
  rust: "as async await break const continue crate dyn else enum extern false fn for if impl in let loop match mod move mut pub ref return self Self static struct super trait true type unsafe use where while Some None Ok Err",
  php: "abstract and array as break case catch class clone const continue declare default do echo else elseif empty enddeclare endfor endforeach endif endswitch endwhile extends final finally fn for foreach function global if implements include instanceof interface isset list match namespace new or print private protected public readonly require return static switch throw trait try unset use var while yield true false null",
  c: "auto break case char const continue default do double else enum extern float for goto if inline int long register return short signed sizeof static struct switch typedef union unsigned void volatile while class namespace public private protected virtual template typename using new delete this true false nullptr include define string var async await",
  css: "",
  json: "true false null",
  html: "",
  plain: "",
};

const TYPES = /^(string|number|boolean|object|symbol|bigint|int|float|double|char|bool|str|list|dict|tuple|set|void|u8|u16|u32|u64|i32|i64|f32|f64|usize|String|Vec|Option|Result|Promise|Array|Map|Set|Record|Partial)$/;

type Rule = [RegExp, TokenKind];

function rules(lang: Lang): Rule[] {
  const hashComment = ["python", "bash"].includes(lang);
  const sqlLang = lang === "sql";
  const out: Rule[] = [];
  if (lang === "json") {
    out.push([/^"(?:[^"\\]|\\.)*"(?=\s*:)/, "property"], [/^"(?:[^"\\]|\\.)*"/, "string"], [/^-?\d+(\.\d+)?([eE][-+]?\d+)?/, "number"], [/^(true|false|null)\b/, "keyword"], [/^[{}[\],:]/, "punct"]);
    return out;
  }
  if (lang === "css") {
    out.push([/^\/\*[\s\S]*?(\*\/|$)/, "comment"], [/^"(?:[^"\\]|\\.)*"|^'(?:[^'\\]|\\.)*'/, "string"], [/^#[0-9a-fA-F]{3,8}\b/, "number"], [/^-?\d*\.?\d+(px|rem|em|%|vh|vw|s|ms|deg|fr)?/, "number"], [/^@[\w-]+/, "keyword"], [/^[\w-]+(?=\s*:[^{]*[;}])/, "property"], [/^[.#]?[\w-]+(?=[^{};]*\{)/, "tag"], [/^[{}();:,]/, "punct"]);
    return out;
  }
  if (lang === "html") {
    out.push([/^<!--[\s\S]*?(-->|$)/, "comment"], [/^<\/?[\w-]+/, "tag"], [/^\/?>/, "tag"], [/^[\w-:@]+(?==)/, "attr"], [/^"[^"]*"|^'[^']*'/, "string"], [/^&[#\w]+;/, "keyword"]);
    return out;
  }
  if (sqlLang) out.push([/^--.*/, "comment"]);
  if (hashComment) out.push([/^#.*/, "comment"]);
  if (!hashComment) out.push([/^\/\/.*/, "comment"], [/^\/\*[\s\S]*?(\*\/|$)/, "comment"]);
  if (lang === "php") out.push([/^#.*/, "comment"]);
  if (lang === "python") out.push([/^("""|''')[\s\S]*?(\1|$)/, "string"], [/^[rbfu]{0,2}"(?:[^"\\\n]|\\.)*"|^[rbfu]{0,2}'(?:[^'\\\n]|\\.)*'/i, "string"], [/^@\w+/, "keyword"]);
  else out.push([/^`(?:[^`\\]|\\.)*`/, "string"], [/^"(?:[^"\\\n]|\\.)*"|^'(?:[^'\\\n]|\\.)*'/, "string"]);
  if (lang === "bash" || lang === "php") out.push([/^\$\{?[\w@#?*!-]+\}?/, "variable"]);
  out.push([/^0[xob][\da-f_]+|^\d[\d_]*(\.\d+)?([eE][-+]?\d+)?[nfLdu]?/i, "number"]);
  out.push([/^[A-Za-z_$][\w$]*(?=\s*\()/, "function"]);
  out.push([/^[A-Za-z_$][\w$]*/, "plain"]);
  out.push([/^[{}()[\];,.:<>=+\-*/%!&|^~?]+/, "punct"]);
  return out;
}

export function tokenize(code: string, lang: Lang): Token[][] {
  const lines: Token[][] = [[]];
  if (lang === "plain") return code.split("\n").map((l) => [{ text: l, kind: "plain" }]);
  const kw = new Set((KW[lang] ?? "").split(" ").filter(Boolean));
  const ci = lang === "sql";
  const rs = rules(lang);
  const push = (text: string, kind: TokenKind) => {
    // Tokens can span lines (block comments, strings): split them.
    const parts = text.split("\n");
    parts.forEach((p, i) => {
      if (i > 0) lines.push([]);
      if (p) {
        const line = lines[lines.length - 1];
        const last = line[line.length - 1];
        if (last && last.kind === kind) last.text += p;
        else line.push({ text: p, kind });
      }
    });
  };
  let s = code;
  while (s.length) {
    const ws = s.match(/^[ \t]+|^\n/);
    if (ws) {
      push(ws[0], "plain");
      s = s.slice(ws[0].length);
      continue;
    }
    let matched = false;
    for (const [re, kind] of rs) {
      const m = s.match(re);
      if (!m || !m[0]) continue;
      let k = kind;
      const word = m[0];
      if (kind === "plain" || kind === "function") {
        const w = ci ? word.toLowerCase() : word;
        if (kw.has(w)) k = "keyword";
        else if (TYPES.test(word) || (/^[A-Z][a-z]\w*$/.test(word) && lang !== "sql" && kind === "plain")) k = "type";
      }
      push(word, k);
      s = s.slice(word.length);
      matched = true;
      break;
    }
    if (!matched) {
      push(s[0], "plain");
      s = s.slice(1);
    }
  }
  return lines;
}

export interface CodeTheme {
  id: string;
  label: string;
  bg: string;
  fg: string;
  dim: string;
  colors: Record<TokenKind, string>;
}

export const CODE_THEMES: CodeTheme[] = [
  { id: "midnight", label: "Midnight", bg: "#0f1222", fg: "#e6e8f2", dim: "#6b7194", colors: { plain: "#e6e8f2", comment: "#6b7194", string: "#a5e075", number: "#f7a76c", keyword: "#c792ea", type: "#ffcb6b", function: "#82aaff", tag: "#f07178", attr: "#ffcb6b", punct: "#89ddff", property: "#82aaff", variable: "#f07178" } },
  { id: "dracula", label: "Dracula", bg: "#282a36", fg: "#f8f8f2", dim: "#6272a4", colors: { plain: "#f8f8f2", comment: "#6272a4", string: "#f1fa8c", number: "#bd93f9", keyword: "#ff79c6", type: "#8be9fd", function: "#50fa7b", tag: "#ff79c6", attr: "#50fa7b", punct: "#f8f8f2", property: "#8be9fd", variable: "#ffb86c" } },
  { id: "github-light", label: "Light", bg: "#ffffff", fg: "#1f2328", dim: "#6e7781", colors: { plain: "#1f2328", comment: "#6e7781", string: "#0a3069", number: "#0550ae", keyword: "#cf222e", type: "#953800", function: "#8250df", tag: "#116329", attr: "#0550ae", punct: "#1f2328", property: "#0550ae", variable: "#953800" } },
  { id: "solarized", label: "Solarized", bg: "#002b36", fg: "#93a1a1", dim: "#586e75", colors: { plain: "#93a1a1", comment: "#586e75", string: "#2aa198", number: "#d33682", keyword: "#859900", type: "#b58900", function: "#268bd2", tag: "#268bd2", attr: "#b58900", punct: "#93a1a1", property: "#268bd2", variable: "#cb4b16" } },
  { id: "monokai", label: "Monokai", bg: "#272822", fg: "#f8f8f2", dim: "#75715e", colors: { plain: "#f8f8f2", comment: "#75715e", string: "#e6db74", number: "#ae81ff", keyword: "#f92672", type: "#66d9ef", function: "#a6e22e", tag: "#f92672", attr: "#a6e22e", punct: "#f8f8f2", property: "#66d9ef", variable: "#fd971f" } },
  { id: "nord", label: "Nord", bg: "#2e3440", fg: "#d8dee9", dim: "#616e88", colors: { plain: "#d8dee9", comment: "#616e88", string: "#a3be8c", number: "#b48ead", keyword: "#81a1c1", type: "#8fbcbb", function: "#88c0d0", tag: "#81a1c1", attr: "#8fbcbb", punct: "#eceff4", property: "#88c0d0", variable: "#d08770" } },
];

/** Guesses the language from a file name or the first lines of code. */
export function guessLang(code: string): Lang {
  const s = code.trim();
  if (/^[{[]/.test(s)) {
    try {
      JSON.parse(s);
      return "json";
    } catch {
      /* not JSON */
    }
  }
  if (/^<(!doctype|html|div|[a-z]+[\s>])/i.test(s)) return "html";
  if (/^\s*(select|insert|update|delete|create|with)\b/i.test(s)) return "sql";
  if (/^#!\/bin\/(ba|z)?sh|^\$ /.test(s)) return "bash";
  if (/^\s*(def |import \w+$|from \w+ import|class \w+:)/m.test(s)) return "python";
  if (/^package \w+|func \w+\(/m.test(s)) return "go";
  if (/^\s*fn \w+|let mut |impl /m.test(s)) return "rust";
  if (/<\?php/.test(s)) return "php";
  if (/^\s*(public|private) (static )?(class|void)|System\.out/m.test(s)) return "java";
  if (/#include|std::|printf\(/.test(s)) return "c";
  if (/:\s*(string|number|boolean)\b|interface \w+ \{|type \w+ = /.test(s)) return "typescript";
  if (/^[.#]?[\w-]+\s*\{[^}]*:[^}]*\}/m.test(s)) return "css";
  return "javascript";
}
