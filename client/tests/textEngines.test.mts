// Phase 1 engines: case, count, encode, extract, lines, unicode styles, diff,
// markdown, format, regex, JSON flatten, lorem and redaction.
import { test } from "node:test";
import assert from "node:assert/strict";
import { convertCase, sentenceCase, slugify, SLUG_DEFAULTS, splitWords, titleCase } from "../src/lib/tools/engines/case.ts";
import { doubledWords, lines, repeatedPhrases, sentences, textStats } from "../src/lib/tools/engines/count.ts";
import * as E from "../src/lib/tools/engines/encode.ts";
import { extractEmails, extractHashtags, extractMarkdownLinks, extractMentions, extractNumbers, extractPhones, extractUrls } from "../src/lib/tools/engines/extract.ts";
import * as L from "../src/lib/tools/engines/lines.ts";
import { STYLES, stylize, toPlain } from "../src/lib/tools/engines/unicodeStyle.ts";
import { diffJson, diffText } from "../src/lib/tools/engines/diff.ts";
import { headings, htmlToMarkdown, insertToc, markdownToHtml, tableOfContents } from "../src/lib/tools/engines/markdown.ts";
import { formatSql, formatXml, minifyCss, minifyGraphql, minifyHtml, minifySql, minifyXml, prettierFormat, processYaml, SyntaxProblem } from "../src/lib/tools/engines/format.ts";
import { PATTERNS, regexError, runRegex } from "../src/lib/tools/engines/regex.ts";
import { flattenJson, lorem, redactText, unflattenJson } from "../src/lib/tools/engines/textMisc.ts";

test("case: words split on humps and acronyms, per line", () => {
  assert.deepEqual(splitWords("XMLHttpRequest version2Beta don't"), ["XML", "Http", "Request", "version2", "Beta", "dont"]);
  const t = "get HTTP response code\nuser's first-name";
  assert.equal(convertCase(t, "camel"), "getHttpResponseCode\nusersFirstName");
  assert.equal(convertCase(t, "snake"), "get_http_response_code\nusers_first_name");
  assert.equal(convertCase(t, "constant"), "GET_HTTP_RESPONSE_CODE\nUSERS_FIRST_NAME");
  assert.equal(convertCase(t, "path"), "get/http/response/code\nusers/first/name");
});

test("case: title and sentence case", () => {
  assert.equal(titleCase("the lord of the rings: the return of the king"), "The Lord of the Rings: The Return of the King");
  assert.equal(titleCase("how to use an iPhone with NASA data"), "How to Use an iPhone with NASA Data");
  assert.equal(titleCase("WHAT IS THE BEST WAY TO LEARN"), "What Is the Best Way to Learn");
  assert.equal(sentenceCase("HELLO WORLD. THIS IS A TEST! i think i'm fine"), "Hello world. This is a test! I think I'm fine");
  assert.equal(sentenceCase("the NASA report is out. read it"), "The NASA report is out. Read it");
});

test("case: slugs", () => {
  assert.equal(slugify("Crème Brûlée & Straße: 10 Best Recipes (2026)!", SLUG_DEFAULTS), "creme-brulee-and-strasse-10-best-recipes-2026");
  assert.equal(slugify("नमस्ते दुनिया Hello", { ...SLUG_DEFAULTS, asciiOnly: false }), "नमस्ते-दुनिया-hello");
  assert.equal(slugify("The quick brown fox jumps", { ...SLUG_DEFAULTS, maxLength: 15 }), "the-quick-brown");
});

test("count: words, sentences, lines and repetition", () => {
  const t = "The quick brown fox jumps over the the lazy dog. At the end of the day, we ship.\n\nAt the end of the day, it works! Dr. Smith said so.\n";
  const s = textStats(t);
  assert.equal(s.words, 30);
  assert.equal(s.sentences, 4);
  assert.equal(s.paragraphs, 2);
  assert.equal(s.lines, 3);
  assert.equal(textStats("👍🏽 hi").characters, 4);
  assert.equal(textStats("नमस्ते दुनिया। आप कैसे हैं?").words, 5);
  assert.deepEqual(sentences("J. K. Rowling wrote it! Done."), ["J. K. Rowling wrote it!", "Done."]);
  assert.equal(lines("a\nb\n").length, 2);
  assert.deepEqual(doubledWords(t).map((d) => d.word), ["the"]);
  assert.deepEqual(repeatedPhrases(t)[0], { phrase: "at the end of the day", count: 2, words: 6 });
});

test("encode: JSON strings, Base64, Base32, URL", () => {
  assert.equal(E.jsonEscape('He said "hi"\n'), '"He said \\"hi\\"\\n"');
  assert.equal(E.jsonUnescape('"caf\\u00e9\\t"'), "café\t");
  assert.throws(() => E.jsonUnescape('abc "def'), E.DecodeError);
  const b64 = E.base64Encode(E.utf8("Héllo 👋"));
  assert.equal(E.utf8Text(E.base64Decode(b64).bytes), "Héllo 👋");
  assert.equal(E.utf8Text(E.base64Decode("Pz8-").bytes), "??>");
  assert.equal(E.base64Decode("data:text/plain;base64,aGk=").mime, "text/plain");
  assert.equal(E.base32Encode(E.utf8("foobar")), "MZXW6YTBOI======");
  assert.equal(E.utf8Text(E.base32Decode("mzxw6ytboi")), "foobar");
  assert.equal(E.urlEncode("a b&c/é!"), "a%20b%26c%2F%C3%A9%21");
  assert.equal(E.urlDecode("a%20b+c", true), "a b c");
  assert.throws(() => E.urlDecode("100%"), E.DecodeError);
  assert.deepEqual(E.queryParams("https://x.com/?a=1&b=two%20words&a=3"), [["a", "1"], ["b", "two words"], ["a", "3"]]);
});

test("encode: entities, numbers, escapes, ciphers, bases", () => {
  assert.equal(E.htmlEncode('<a href="x">&</a>'), "&lt;a href=&quot;x&quot;&gt;&amp;&lt;/a&gt;");
  assert.equal(E.htmlDecode("&lt;p&gt; &amp;amp; &copy &#x1F44B; &unknown;"), "<p> &amp; © 👋 &unknown;");
  const hex = { base: 16, unit: "bytes", separator: " ", pad: true, uppercase: false, prefix: "" } as const;
  assert.equal(E.toNumbers("Hi é", hex), "48 69 20 c3 a9");
  assert.equal(E.fromNumbers("4869", 16, "bytes"), "Hi");
  assert.equal(E.fromNumbers("0100100001101001", 2, "bytes"), "Hi");
  assert.equal(E.fromNumbers("72 105 233", 10, "codepoints"), "Hié");
  assert.throws(() => E.fromNumbers("48 6g", 16, "bytes"), E.DecodeError);
  assert.equal(E.unicodeEscape("é👋", "js"), "\\u00E9\\uD83D\\uDC4B");
  assert.equal(E.unicodeUnescape("\\ud83d\\udc4b \\u{1F600} U+0041 &#x263A;"), "👋 😀 A ☺");
  assert.equal(E.toCodePoints("A👋"), "U+0041 U+1F44B");
  assert.equal(E.rotate("Hello, World!"), "Uryyb, Jbeyq!");
  assert.equal(E.rotate(E.rotate("abc")), "abc");
  assert.equal(E.toMorse("SOS 1").output, "... --- ... / .----");
  assert.equal(E.fromMorse("... --- ... / ·−·−·−").output, "SOS .");
  assert.equal(E.regexEscape("1+1=2? $5.00"), "1\\+1=2\\? \\$5\\.00");
  assert.equal(E.formatBigInt(E.parseBigInt("0xFF", "auto"), 2), "11111111");
  // Longest first, so "a.bc" is matched whole rather than stopping at "a.b".
  assert.equal(E.regexAlternation("a.b\r\na.bc\nx-y\na.b"), "(?:a\\.bc|a\\.b|x-y)");
  assert.equal(new RegExp(E.regexAlternation("a.b\na.bc")).exec("a.bc")?.[0], "a.bc");
  assert.equal(E.parseBigInt("zz", 36), 1295n);
  assert.equal(E.formatBigInt(E.parseBigInt("123456789012345678901234567890", 10), 16), "18ee90ff6c373e0ee4e3f0ad2");
  assert.throws(() => E.parseBigInt("129", 8), E.DecodeError);
  assert.equal(E.inspectChars("a​")[1].name, "Zero-width space");
});

test("extract: URLs, emails, phones, numbers, social, Markdown links", () => {
  const t = "See https://en.wikipedia.org/wiki/Foo_(bar)). Mail asha@example.co.in, not a@b. Call +91 98765 43210 or 022-2345 6789. Order 1234567890123456. Total ₹1,25,000.50, COVID19. #launch #1 @fusion_office hi@there.com";
  assert.deepEqual(extractUrls(t).map((f) => f.value), ["https://en.wikipedia.org/wiki/Foo_(bar)"]);
  assert.deepEqual(extractEmails(t).map((f) => f.value), ["asha@example.co.in", "hi@there.com"]);
  assert.deepEqual(extractPhones(t).map((p) => [p.e164, p.kind]), [["+919876543210", "India mobile"], ["+912223456789", "India landline"]]);
  assert.ok(extractNumbers(t).some((n) => n.number === 125000.5));
  assert.ok(!extractNumbers(t).some((n) => n.value === "19"));
  assert.deepEqual(extractHashtags(t).map((f) => f.value), ["#launch"]);
  assert.deepEqual(extractMentions(t).map((f) => f.value), ["@fusion_office"]);
  const links = extractMarkdownLinks("[a](https://a.com) ![i](/i.png)\n```\n[no](x)\n```\n[r][1]\n\n[1]: https://r.com");
  assert.deepEqual(links.map((l) => `${l.type}:${l.url}`), ["link:https://a.com", "image:/i.png", "reference:https://r.com", "definition:https://r.com"]);
});

test("lines: sort, dedupe, numbers, replace, strip HTML, clean", () => {
  assert.equal(L.sortLines("item10\nb\nitem2\nA\n", { by: "natural", descending: false, caseSensitive: false, ignoreLeading: false, removeEmpty: false }), "A\nb\nitem2\nitem10\n");
  assert.deepEqual(L.dedupeLines("a\r\nB\r\nb\r\n", { caseSensitive: false, trim: true, keepBlank: true, removeAll: false }), { output: "a\r\nB\r\n", removed: 1 });
  assert.equal(L.removeLineNumbers("1. a\n12) b\n2026 was a year"), "a\nb\n2026 was a year");
  assert.equal(L.addLineNumbers("a\nb", { start: 9, format: "{n}. ", pad: true, skipEmpty: false }), " 9. a\n10. b");
  assert.deepEqual(L.findReplace("Cat cat concatenate", { find: "cat", replace: "dog", regex: false, caseSensitive: false, wholeWord: true, multiline: false }), { output: "dog dog concatenate", count: 2 });
  assert.equal(L.findReplace("2026-12-09", { find: "(?<y>\\d{4})-(\\d\\d)-(\\d\\d)", replace: "$3/$2/$<y> $$", regex: true, caseSensitive: true, wholeWord: false, multiline: false }).output, "09/12/2026 $");
  assert.equal(L.findReplace("x", { find: "x", replace: "$1$&", regex: false, caseSensitive: true, wholeWord: false, multiline: false }).output, "$1$&");
  assert.equal(L.stripHtml("<p>Hi&nbsp;<b>there</b></p><script>x()</script><ul><li>One</li><li>Two</li></ul>"), "Hi there\n\n• One\n• Two");
  assert.equal(L.straightenQuotes("“It’s”—fine…", { dashes: true, ellipsis: true }).output, `"It's"-fine...`);
  assert.equal(L.visualizeWhitespace("a b\t​"), "a·b→\t⟦U+200B⟧");
  const c = L.cleanText("  Hello  world \nthis line was\nbroken.\n\n\n\nNext​", { invisible: true, normalizeSpaces: true, trimLines: true, collapseSpaces: true, collapseBlankLines: true, removeBlankLines: false, straightQuotes: true, joinBrokenLines: true, dedupe: false, sort: false });
  assert.equal(c.output, "Hello world this line was broken.\n\nNext");
  const p = L.cleanPrompt("Do this​" + String.fromCodePoint(0xe0049));
  assert.equal(p.output, "Do this");
  assert.equal(p.hidden.length, 2);
});

test("unicode styles: every style is real Unicode and most convert back", () => {
  const t = "Hello Bridge 2026!";
  for (const { id } of STYLES) {
    const s = stylize(t, id);
    assert.ok(![...s].some((ch) => /\p{Cn}/u.test(ch)), `${id} produced an unassigned code point`);
    if (id !== "wide" && id !== "mirrored") assert.equal(toPlain(s).toLowerCase(), t.toLowerCase(), id);
  }
  assert.equal(stylize("BHL", "script"), "ℬℋℒ");
});

test("diff: lines with word changes, and JSON by path", () => {
  const r = diffText("one\ntwo\nthree\n", "one\nTwo apples\nthree\nfour", { ignoreCase: false, ignoreWhitespace: false, ignoreBlankLines: false });
  assert.deepEqual([r.added, r.removed, r.changed], [1, 0, 1]);
  assert.ok(diffText("A  b\n\nc", "a b\nc", { ignoreCase: true, ignoreWhitespace: true, ignoreBlankLines: true }).identical);
  assert.deepEqual(diffJson({ a: 1, b: { c: [1, 2] }, d: "s" }, { b: { c: [1] }, a: 1, d: 5, e: null }), [
    { path: "b.c[1]", kind: "removed", before: 2 },
    { path: "d", kind: "type", before: "s", after: 5 },
    { path: "e", kind: "added", after: null },
  ]);
  assert.deepEqual(diffJson([{ id: 1 }, { id: 2 }], [{ id: 2 }, { id: 1 }], { ignoreArrayOrder: true }), []);
});

test("markdown: safe HTML, GitHub anchors, TOC, HTML → Markdown", async () => {
  const html = markdownToHtml("# Q&A: what's `new`?\n\n<script>x</script> [bad](javascript:alert(1)) [ok](https://a.com)", { rawHtml: "escape", breaks: false, headingIds: true });
  assert.match(html, /<h1 id="qa-whats-new">/);
  assert.match(html, /&lt;script&gt;/);
  assert.doesNotMatch(html, /href="javascript/i);
  assert.equal(markdownToHtml("[bad](javascript:alert(1)) [ok](https://a.com)", { rawHtml: "escape", breaks: false, headingIds: false }), '<p>bad <a href="https://a.com" rel="noopener noreferrer">ok</a></p>');
  const md = "# T\n\n## A\n\n```\n# no\n```\n\n## A\n\nB\n---";
  assert.deepEqual(headings(md).map((h) => h.anchor), ["t", "a", "a-1", "b"]);
  assert.equal(tableOfContents(md, { minLevel: 2, maxLevel: 3, ordered: false, links: true }), "- [A](#a)\n- [A](#a-1)\n- [B](#b)");
  assert.match(insertToc(md, "- x"), /^# T\n\n<!-- toc -->\n- x\n<!-- tocstop -->/);
  const back = await htmlToMarkdown('<h2>Hi</h2><p><a href="javascript:x()">bad</a> <b>b</b></p><ul><li>one</li></ul><table><tr><th>A</th></tr><tr><td>x | y</td></tr></table><script>e()</script>', { headings: "atx", bullet: "-", emphasis: "_", images: true });
  assert.equal(back, "## Hi\n\nbad **b**\n\n- one\n\n| A |\n| --- |\n| x \\| y |");
});

test("format: SQL, YAML, XML", async () => {
  const sql = "select a, b -- c\nfrom t where n = 'it''s -- x' and x in (1, 2)";
  assert.equal(await formatSql(sql, { dialect: "sql", keywordCase: "upper", indent: "2" }), "SELECT\n  a,\n  b -- c\nFROM\n  t\nWHERE\n  n = 'it''s -- x'\n  AND x IN (1, 2)");
  assert.equal(minifySql(sql), "select a,b from t where n='it''s -- x' and x in (1,2)");
  await assert.rejects(formatSql("SELECT * FROM t WHERE a = (1", { dialect: "sql", keywordCase: "upper", indent: "2" }), SyntaxProblem);
  assert.equal((await processYaml("a: 1\nb:\n    - x\n", { mode: "format", indent: "2" })).output, "a: 1\nb:\n  - x");
  assert.equal((await processYaml("a: 1\n", { mode: "to-json", indent: "2" })).output, '{\n  "a": 1\n}');
  await assert.rejects(processYaml("a: [1,", { mode: "format", indent: "2" }), SyntaxProblem);
  const xml = '<r a="1"><i>Pen</i><p>Mixed <b>bold</b> text</p><e/></r>';
  assert.equal(await formatXml(xml, { indent: "2" }), '<r a="1">\n  <i>Pen</i>\n  <p>Mixed <b>bold</b> text</p>\n  <e/>\n</r>');
  assert.equal(await minifyXml("<r>\n  <i> x </i>\n</r>"), "<r><i>x</i></r>");
  await assert.rejects(formatXml("<a><b></a>", { indent: "2" }), (e: SyntaxProblem) => e.line === 1);
});

test("format: CSS, HTML and GraphQL minifiers keep meaning", async () => {
  assert.equal(minifyCss("/*! keep */ a :hover , b > c { width: calc( 1px + 2px ) ; content: 'a ; b' ; } /* x */"), "/*! keep */ a :hover,b>c{width:calc(1px + 2px);content:'a ; b'}");
  assert.equal(minifyHtml("<div>\n  <p>Hello   <b>bold</b> <i>it</i></p>\n  <pre>  keep\n this</pre>\n</div>"), "<div><p>Hello <b>bold</b> <i>it</i></p><pre>  keep\n this</pre></div>");
  assert.equal(minifyGraphql('query Q($id: ID!) {\n  user(id: $id) { name, ...F # c\n note(s: "a, b") }\n}'), 'query Q($id:ID!){user(id:$id){name...F note(s:"a, b")}}');
  assert.equal(await prettierFormat("a{color:red}", "css", { indent: "2", printWidth: 80 }), "a {\n  color: red;\n}\n");
});

test("regex: runs, replaces, splits, explains errors; library patterns hold", () => {
  const r = runRegex({ pattern: "(?<y>\\d{4})-(\\d\\d)", flags: "g", text: "2026-12 and 2025-01", replace: "$2/$<y>", split: false, limit: 100 });
  assert.equal(r.matches.length, 2);
  assert.equal(r.replaced, "12/2026 and 01/2025");
  assert.deepEqual(r.groupNames, ["y"]);
  assert.equal(runRegex({ pattern: "x*", flags: "g", text: "aaa", replace: null, split: false, limit: 100 }).matches.length, 4);
  assert.equal(regexError("(abc", ""), "Unterminated group.");
  for (const p of PATTERNS) {
    const re = new RegExp(p.pattern, p.flags.replace("g", ""));
    for (const s of p.matches) assert.ok(re.test(s), `${p.id} should match ${s}`);
    for (const s of p.rejects) assert.ok(!re.test(s), `${p.id} should reject ${s}`);
  }
});

test("JSON flatten round-trips; lorem is repeatable; redaction", () => {
  const v = { user: { name: "Asha", tags: ["a", "b"], meta: {} }, n: null };
  const o = { separator: ".", arrays: "brackets" } as const;
  assert.deepEqual(flattenJson(v, o), { "user.name": "Asha", "user.tags[0]": "a", "user.tags[1]": "b", "user.meta": {}, n: null });
  assert.deepEqual(unflattenJson(flattenJson(v, o), o), v);
  assert.deepEqual(unflattenJson({ "a.0.b": 1, "a.1.b": 2 }, { separator: ".", arrays: "dot" }), { a: [{ b: 1 }, { b: 2 }] });
  const seeded = () => {
    let s = 7;
    return () => ((s = (s * 16807) % 2147483647) / 2147483647);
  };
  assert.equal(lorem({ unit: "words", count: 5, startWithLorem: true, html: false }, seeded()), "Lorem ipsum dolor sit amet.");
  assert.equal(lorem({ unit: "paragraphs", count: 3, startWithLorem: false, html: false }, seeded()), lorem({ unit: "paragraphs", count: 3, startWithLorem: false, html: false }, seeded()));
  const r = redactText("Mail asha@example.com, PAN ABCPE1234F. Project Falcon.", { kinds: ["email", "pan"], custom: "project falcon", style: "label" });
  assert.equal(r.output, "Mail [EMAIL], PAN [PAN]. [REDACTED].");
  assert.deepEqual(r.counts, { email: 1, pan: 1, custom: 1 });
});
