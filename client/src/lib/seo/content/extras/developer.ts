// FAQs and limits for the developer and data tools (SEO phase D, docs/SEO_PLAN.md).
import type { ToolExtra } from "./types";

const BIG = "Very large inputs (several MB) can make the page slow, since everything runs in your browser.";
const CASE = "Words are split by rule, so brand names with unusual capitals (iPhone, eBay) may need a manual fix.";
const BYTES = "Decoding reads the bytes as UTF-8; text saved in another encoding, such as Windows-1252, can show � for some characters.";
const CSV = "Built for files up to about 25 MB; bigger exports are better handled by a database or a script.";
const XLSX = "Excel files (.xlsx) need saving as CSV first.";
const REFERENCE = "A quick reference, not the full specification; check the standard for edge cases.";
const CODEGEN = "This page writes the code; it doesn't send the request.";
const NET = "Calculations only: nothing is checked against a live network.";

/** Case converters share their FAQ about acronyms. */
const caseFaq = (example: string): [string, string][] => [
  ["Does it handle acronyms like ID and HTML?", `Yes. userID and HTMLParser are split as user ID and HTML Parser, so you get ${example}.`],
  ["Can I convert many names at once?", "Yes. Paste one name per line and each line is converted separately."],
];

export const DEVELOPER_EXTRAS: Record<string, ToolExtra> = {
  "http-status": { limits: [REFERENCE, "Some services use codes in their own way, such as 499 in nginx; check your server's documentation."] },
  "camel-case": { faq: caseFaq("userId and htmlParser"), limits: [CASE] },
  "pascal-case": { faq: caseFaq("UserId and HtmlParser"), limits: [CASE] },
  "snake-case": { faq: caseFaq("user_id and html_parser"), limits: [CASE] },
  "kebab-case": { faq: caseFaq("user-id and html-parser"), limits: [CASE] },
  "constant-case": { faq: caseFaq("USER_ID and HTML_PARSER"), limits: [CASE] },
  "dot-case": { faq: caseFaq("user.id and html.parser"), limits: [CASE] },
  "path-case": { faq: caseFaq("user/id and html/parser"), limits: [CASE] },
  "slug-generator": {
    faq: [
      ["What makes a good URL slug?", "Short, lower case, words separated by hyphens, and only the words that describe the page, such as best-budget-phones-2026."],
      ["Does it work with Hindi titles?", "Yes. Hindi and other scripts are kept by default; turn on English letters only for plain ASCII slugs."],
    ],
    limits: ["Check new slugs are unique on your site; the tool can't see your existing pages."],
  },
  "json-escape": {
    faq: [["When do I need to escape text for JSON?", "Whenever you put text with quotes, backslashes or line breaks inside a JSON string by hand, such as in a config file or a curl command."]],
    limits: ["It escapes a single text value; to check a whole JSON document, use the JSON validator."],
  },
  "json-unescape": {
    faq: [["Why does my log show \\n and \\\" instead of line breaks?", "The text was saved as a JSON string. Unescaping turns \\n into a real line break and \\\" into a quote."]],
    limits: ["One escaped string at a time; to read a whole JSON document, use the JSON formatter."],
  },
  base64: { limits: ["Base64 makes files about 33% bigger; avoid it for large images on web pages.", BIG] },
  "base64-decode": {
    faq: [["How do I turn Base64 back into an image?", "Paste the Base64 (with or without the data: prefix). If it's an image, PDF or ZIP, it's recognised and you can preview and download it."]],
    limits: ["Files are recognised by their first bytes; unusual types download as a plain .bin file.", BIG],
  },
  "url-encoder": { limits: ["Encode each value separately; encoding a whole URL with the component mode also encodes its / and ?."] },
  "url-decoder": {
    faq: [["Why does my link have %20 and %3D in it?", "Spaces, = and other special characters must be encoded in links: %20 is a space, %3D is =. Decoding shows the original text."]],
    limits: ["A + stays a plus sign unless you tick \"Read + as a space\", which form-encoded links need."],
  },
  "html-entities": {
    faq: [["Why escape HTML?", "So code shows as text on a page instead of being run: <b> becomes &lt;b&gt; and is displayed, not turned bold."]],
    limits: ["Escaping is for showing text; it's not a full defence against XSS on its own."],
  },
  "html-decode": {
    faq: [["What does &amp;amp; mean?", "It's an & that was escaped twice. Decode twice to get back to a single &."]],
    limits: ["Only entities are decoded; tags are left as they are, and nothing is rendered."],
  },
  "hex-encoder": {
    faq: [["Why does ₹ give three hex bytes?", "Characters outside ASCII take 2 to 4 bytes in UTF-8; ₹ is e2 82 b9. Choose code points for one value per character."]],
    limits: [BYTES],
  },
  "hex-decoder": {
    faq: [["What separators can the hex use?", "Spaces, commas, new lines or none, with or without 0x or \\x prefixes."]],
    limits: [BYTES],
  },
  "binary-converter": {
    faq: [["How do I read binary as text?", "Paste groups of 8 bits, such as 01001000 01101001, and switch to decode: that's Hi."]],
    limits: [BYTES],
  },
  "ascii-converter": {
    faq: [["Is ASCII the same as UTF-8?", "For the first 128 characters, yes. Characters like é or ₹ aren't ASCII; in UTF-8 they take several byte values."]],
    limits: [BYTES],
  },
  "octal-converter": {
    faq: [["Where is octal still used?", "Mostly in Unix file permissions (755) and escape sequences in older C and shell code."]],
    limits: [BYTES],
  },
  "unicode-converter": {
    faq: [["What is \\u20b9?", "A Unicode escape for ₹ (code point U+20B9), common in JSON, Java and JavaScript source."]],
    limits: ["Escapes are converted as text; the tool doesn't run or check the surrounding code."],
  },
  "code-point-converter": {
    faq: [["Why does an emoji have two \\u escapes in JavaScript?", "JavaScript strings use UTF-16, which stores emoji as a pair of halves. The code point (such as U+1F600) is the single real number."]],
    limits: ["Emoji made of several characters, such as flags and family emoji, show several code points."],
  },
  "unicode-inspector": {
    faq: [["Why don't two identical-looking strings match?", "One may contain an invisible character, such as a zero-width space or a no-break space. The inspector names each one."]],
    limits: ["Character names cover the common confusables; very rare characters show their code point and category only."],
  },
  "base32-encoder": {
    faq: [["Where is Base32 used?", "In 2FA secret keys, some file systems and IDs meant to be read aloud, because it avoids lower case and look-alike characters."]],
    limits: ["Uses the standard RFC 4648 alphabet; Crockford and z-base-32 variants aren't supported."],
  },
  rot13: { faq: [["Why does ROT13 decode itself?", "The alphabet has 26 letters; shifting by 13 twice brings every letter back where it started."]] },
  "morse-code": {
    faq: [["How do I separate letters and words in Morse?", "A space between letters and a slash (/) between words, as in .... .. / - .... . .-. ."]],
    limits: ["Characters without an international Morse code, such as emoji, are listed and skipped."],
  },
  "regex-escape": {
    faq: [["Which characters need escaping in a regex?", "These have special meanings: . * + ? ^ $ { } ( ) | [ ] \\ and /. The tool puts a backslash before each."]],
    limits: ["Escaped for JavaScript-style regex; most other engines accept the same escapes."],
  },
  "number-base-converter": { faq: [["Can it convert 64-bit IDs exactly?", "Yes. Numbers of any size are converted with BigInt, so long IDs don't lose digits as they would in a normal JavaScript number."]] },
  "json-validator": {
    faq: [["Why is my JSON invalid?", "The usual causes are a trailing comma, single quotes instead of double, keys without quotes, or a comment. The validator names the problem and its line."]],
    limits: ["Checks syntax only; to check fields and types, generate a JSON Schema and validate against it.", BIG],
  },
  "json-minifier": {
    faq: [["Does minifying change the data?", "No. Only whitespace outside strings is removed; values and key order stay the same unless you choose to sort keys."]],
    limits: [BIG],
  },
  "json-sort-keys": {
    faq: [["Why sort JSON keys?", "Sorted keys make two versions of the same data look the same, so diffs and reviews show only real changes."]],
    limits: ["Arrays keep their order on purpose; their order usually matters."],
  },
  "json-flatten": {
    faq: [["What does flattened JSON look like?", "Each value gets one key with its full path: {\"a\":{\"b\":1}} becomes {\"a.b\":1}."]],
    limits: ["Keys that already contain the separator (such as a dot) become ambiguous; choose another separator."],
  },
  "json-unflatten": {
    faq: [["How are arrays rebuilt?", "Numeric path parts become array positions, so items.0.name becomes an array with an object in it."]],
    limits: ["Paths that conflict, such as a and a.b both with values, can't both be kept."],
  },
  "sql-formatter": {
    faq: [["Which SQL dialects are supported?", "12, including PostgreSQL, MySQL, SQL Server, SQLite, Oracle PL/SQL and BigQuery, so their special syntax is understood."]],
    limits: ["Formatting doesn't check the query against your database; a nicely formatted query can still fail.", BIG],
  },
  "sql-minifier": {
    faq: [["Is it safe to remove comments?", "Yes for -- and /* */ comments. Database hints written as comments, such as /*+ INDEX */ in Oracle, are removed too, so keep those queries unminified."]],
    limits: ["Optimizer hints written as comments are removed along with other comments."],
  },
  "yaml-formatter": { faq: [["Why does my YAML fail to load?", "Usually tabs instead of spaces, wrong indentation, or a value with : that needs quotes. The formatter shows the line and column."]] },
  "xml-formatter": {
    faq: [["Will formatting change my XML?", "Only whitespace between elements. Mixed content like text with <b> tags stays on one line, so the text itself isn't changed."]],
    limits: ["Checks that the XML is well-formed, not that it matches a schema.", BIG],
  },
  "xml-validator": { faq: [["What does well-formed mean?", "Every tag is closed and nested correctly, attributes are quoted, and there's one root element. That's what any XML parser needs."]] },
  "html-formatter": {
    faq: [["Does formatting change how the page looks?", "Almost never. Prettier keeps whitespace where it matters, such as inside <pre>, so the page renders the same."]],
    limits: [BIG],
  },
  "html-minifier": {
    faq: [["How much does minifying HTML save?", "Usually 10 to 30%. Turning on gzip or Brotli on the server saves far more; do both for the best result."]],
    limits: ["Inline scripts and styles are kept as they are; minify them with the JS or CSS minifier."],
  },
  "css-formatter": {
    faq: [["Can it format SCSS and Less?", "Yes. CSS, SCSS and Less are all formatted with Prettier."]],
    limits: [BIG],
  },
  "css-minifier": {
    faq: [["Is minified CSS faster?", "Smaller files download faster. The saving is largest on big stylesheets and adds up with gzip or Brotli."]],
    limits: ["It doesn't remove unused rules or merge selectors; tools like PurgeCSS do that."],
  },
  "graphql-formatter": {
    faq: [["Can it format schema files too?", "Yes. Queries, mutations, fragments and SDL schema files are formatted with Prettier."]],
    limits: ["It doesn't check fields against your schema; your GraphQL server does that."],
  },
  "markdown-formatter": {
    faq: [["Will it change my code blocks?", "No. Code blocks are left exactly as they are; only headings, lists and tables are tidied."]],
    limits: ["Front matter and extensions such as MDX components are kept but not formatted."],
  },
  "markdown-to-html": {
    faq: [["Is the HTML safe to put on my site?", "Raw HTML in the Markdown is escaped or removed and javascript: links are dropped, so the output is safe to embed."]],
    limits: ["Raw HTML in the Markdown isn't kept; write the content in Markdown instead."],
  },
  "html-to-markdown": { faq: [["Can I convert a web page to Markdown for an AI tool?", "Yes. Paste the page's HTML; scripts, styles and forms are dropped, leaving clean text, headings, links and tables."]] },
  "markdown-toc": {
    faq: [["Do the links work on GitHub?", "Yes. Anchors are made with GitHub's rules, including repeated headings, so the links jump to the right place."]],
    limits: ["Anchors follow GitHub's rules; other sites, such as some static site generators, may make anchors differently."],
  },
  "diff-checker": {
    faq: [["Can I ignore whitespace changes?", "Yes. Ignore whitespace, case or blank lines so only real changes are shown."]],
    limits: ["Compares text line by line; for JSON, use JSON diff so key order isn't counted as a change.", BIG],
  },
  "json-diff": {
    faq: [["Why not use a normal text diff for JSON?", "Two JSON files can hold the same data with keys in a different order or different spacing. JSON diff compares the data, not the text."]],
    limits: ["Arrays are compared by position, so an item inserted near the start shows the later items as changed."],
  },
  "regex-tester": { faq: [["Why does my regex work here but not in Python?", "This tester uses JavaScript's engine. Most syntax is shared, but lookbehind, named groups and flags are written slightly differently in some languages."]] },
  "regex-match-extractor": {
    faq: [["How do I pull out just part of each match?", "Put that part in brackets to make a group, then choose Group 1. For example, order #(\\d+) gives only the numbers."]],
    limits: ["Uses JavaScript's regex engine; other languages differ in a few features."],
  },
  "regex-splitter": {
    faq: [["How do I split on several separators at once?", "Use a character class or alternatives, such as [,;|] or \\s*(?:,|and)\\s*."]],
    limits: ["Uses JavaScript's regex engine; other languages differ in a few features."],
  },
  "regex-library": { faq: [["Can I trust a regex for PAN or GSTIN?", "It checks the format only. A GSTIN in the right format can still be wrong; confirm on the GST portal when it matters."]] },
  "whitespace-visualizer": {
    faq: [["What's the difference between LF and CRLF?", "Line endings: Mac and Linux use LF (¶), Windows uses CRLF (␍¶). Mixing them can break scripts and diffs."]],
    limits: ["Shows characters; to remove them, use the text cleaner or a find-and-replace."],
  },
  "timestamp-converter": { limits: ["Dates before 1970 and far in the future work, but historical time zone rules before about 1970 may be approximate."] },
  "unix-timestamp": { limits: ["Uses your device's clock; if it's set wrong, the live time is wrong too."] },
  "cron-builder": { limits: ["Standard five-field cron; Quartz and AWS formats with seconds or years need adjusting.", "Next runs are shown in your time zone; servers often run cron in UTC."] },
  "uuid-generator": { limits: ["Up to 50 at a time; generate more in batches or in code."] },
  "nanoid-generator": { limits: ["Shorter IDs collide sooner: check the collision estimate before using short ones at scale."] },
  "random-string": { limits: ["Strings live only in this page; copy them before you leave or refresh."] },
  "jwt-inspect": { faq: [["Is it safe to paste a JWT here?", "The token is checked in your browser and not sent anywhere. Still, treat a live token like a password and prefer expired or test tokens."]] },
  "jwt-generator": { faq: [["Which algorithm should I pick?", "HS256 with a long secret for simple tests. RS256 or ES256 when another service must verify the token with a public key."]] },
  "totp-generator": { faq: [["Why don't my codes match the authenticator app?", "Usually the clocks differ. Check your device's time is set automatically; codes change every 30 seconds."]] },
  "key-pair-generator": { faq: [["Which key type should I choose?", "Ed25519 for SSH and new systems; RSA 3072 or 4096 when older software needs RSA; ECDSA P-256 for web and JWT signing."]] },
  "ssh-key-generator": { faq: [["How do I add the key to GitHub?", "Copy the .pub line, open GitHub → Settings → SSH and GPG keys → New SSH key, and paste it. Save the private key in ~/.ssh with chmod 600."]] },
  "rsa-key-generator": { faq: [["PKCS#1 or PKCS#8?", "PKCS#8 (BEGIN PRIVATE KEY) for modern libraries. PKCS#1 (BEGIN RSA PRIVATE KEY) only when an older tool asks for it."]] },
  "csv-studio": { faq: [["Is my CSV uploaded?", "No. Files are read and processed in your browser, so customer lists and exports stay on your device."]] },
  "csv-analyzer": {
    faq: [["How do I check a CSV before importing it?", "Open it here to see each column's type, blanks and top values, then run the CSV validator for structural problems."]],
    limits: [CSV, XLSX],
  },
  "csv-cleaner": {
    faq: [["Why won't my VLOOKUP match?", "Usually stray spaces or different case. Trim cells and change case here, then try again."]],
    limits: [CSV, XLSX],
  },
  "csv-duplicates": {
    faq: [["Can I find duplicates by email only?", "Yes. Choose the email column as the key; rows with the same email are treated as duplicates even if other columns differ."]],
    limits: ["The first copy is kept; sort the file first if you want to keep the newest.", CSV],
  },
  "csv-missing": {
    faq: [["Mean, median or mode: which should I fill with?", "Median for numbers with outliers, such as prices; mean for evenly spread numbers; mode for categories."]],
    limits: ["Filling gaps changes your data; keep the original file for analysis that needs to know what was missing.", CSV],
  },
  "csv-split-column": {
    faq: [["How do I split a full name into first and last name?", "Split on a space with a limit of 2 parts, so middle names stay with the last name."]],
    limits: [CSV, XLSX],
  },
  "csv-merge-columns": {
    faq: [["How do I combine first and last name?", "Choose both columns in order, set a space as the separator, and name the new column."]],
    limits: [CSV, XLSX],
  },
  "csv-sort-filter": {
    faq: [["Why does 10 sort before 9 in my spreadsheet?", "It's sorting as text. Here numbers sort as numbers and dates as dates."]],
    limits: [CSV, XLSX],
  },
  "csv-validator": {
    faq: [["Why does my import fail on one row?", "Usually an unclosed quote or a row with more cells than the header. The validator gives the line number of each."]],
    limits: [CSV],
  },
  "csv-chart": {
    faq: [["Can I chart totals by category?", "Yes. Pick the category as the label and the number column as the value; repeated labels are added up."]],
    limits: ["One value column per chart.", CSV],
  },
  "csv-delimiter-converter": {
    faq: [["Why does Excel open my CSV in one column?", "In many countries Excel expects semicolons. Convert the file to semicolons, or comma, to match your Excel."]],
    limits: [CSV],
  },
  "tsv-to-csv": {
    faq: [["How do I turn copied spreadsheet cells into CSV?", "Copy the cells in Excel or Google Sheets, paste them here (they arrive as tab-separated), and download the CSV."]],
    limits: [CSV],
  },
  "csv-to-tsv": {
    faq: [["Why use TSV instead of CSV?", "Tabs rarely appear in data, so TSV needs less quoting, and it pastes straight into spreadsheets as columns."]],
    limits: [CSV],
  },
  "csv-formatter": {
    faq: [["LF or CRLF line endings?", "CRLF for Excel and Windows tools, LF for Mac, Linux and most code."]],
    limits: [CSV],
  },
  "csv-to-json": {
    faq: [["Can it make nested JSON?", "Yes. Turn on nesting and headers such as address.city become nested objects."]],
    limits: [CSV, "Every row becomes an object; to group rows under a key, edit the JSON afterwards."],
  },
  "json-to-csv": {
    faq: [["What happens to nested objects?", "They become columns with dotted names, such as address.city. Lists of plain values are joined with semicolons in one cell; lists of objects are kept as JSON text."]],
    limits: ["Arrays of objects inside a record go into a single cell as JSON text.", BIG],
  },
  "json-schema": { faq: [["Which schema draft should I choose?", "Draft 2020-12 for new projects; draft-07 for tools that haven't caught up, which is still common."]] },
  "yaml-json": {
    faq: [["Are YAML comments kept in JSON?", "No. JSON has no comments, so they're dropped when converting to JSON."]],
    limits: ["Comments are lost when converting to JSON.", "Anchors and aliases are expanded into full copies in JSON."],
  },
  "json-path": {
    faq: [["JSONPath or jq?", "JSONPath is used inside many tools and test frameworks; jq is a command-line tool with its own syntax. This page tests JSONPath."]],
    limits: ["JSONPath implementations differ slightly; check filters in the library you'll use."],
  },
  "json-to-typescript": {
    faq: [["Interfaces or types?", "Both work for API data. The output uses named types; switch to interface in your editor if your codebase prefers it."]],
    limits: ["Types come from the sample only; fields missing from it won't appear. Paste several samples for better types."],
  },
  "csv-to-sql": {
    faq: [["Which databases are supported?", "PostgreSQL, MySQL, SQLite, SQL Server and Oracle; the CREATE TABLE and INSERTs use the quoting rules of the one you pick."]],
    limits: ["Column types are guessed from the data; check them before loading into production.", CSV],
  },
  "json-to-sql": {
    faq: [["What happens to nested objects?", "They're stored as JSON strings, ready for JSON or JSONB columns."]],
    limits: ["Column types are guessed from the data; check them before loading into production.", BIG],
  },
  "sql-insert-generator": {
    faq: [["How do I insert without failing on duplicates?", "Pick ON CONFLICT DO NOTHING (PostgreSQL, SQLite) or INSERT IGNORE (MySQL), or the update forms to overwrite existing rows."]],
    limits: ["SQL Server and Oracle need MERGE for upserts; the page explains when."],
  },
  "sql-in-clause": {
    faq: [["Is there a limit to IN lists?", "Oracle allows 1,000 values per list, so longer lists are split into OR-ed chunks. Very long lists are faster as a temporary table."]],
    limits: ["For many thousands of values, a temporary table or JOIN is faster than IN."],
  },
  "markdown-table-generator": {
    faq: [["How do I put a spreadsheet table in a README?", "Copy the cells, paste them here and copy the Markdown table into your README."]],
    limits: ["Markdown tables can't merge cells or hold multi-line content."],
  },
  "toml-to-json": {
    faq: [["Where is TOML used?", "Rust's Cargo.toml, Python's pyproject.toml, Hugo and many other tools' config files."]],
    limits: ["Comments are lost when converting to JSON."],
  },
  "svg-to-jsx": {
    faq: [["Why won't my SVG work in React as is?", "JSX needs className instead of class, camelCase attributes such as strokeWidth, and style objects. This converts all of them."]],
    limits: ["Scripts and event handlers inside the SVG are removed."],
  },
  "schema-jsonld-generator": { faq: [["Where do I put the JSON-LD?", "In a <script type=\"application/ld+json\"> tag in the page's head or body. Test it with Google's Rich Results Test."]] },
  "gitignore-generator": { faq: [["Should I commit .env files?", "No. Keep secrets out of git; commit a .env.example with the keys and dummy values instead. The generated file does this."]] },
  "conventional-commit": {
    faq: [["What is a conventional commit?", "A message like feat(auth): add Google login. Tools read the type to build changelogs and choose the next version."]],
    limits: ["It checks the format; it can't tell whether the type matches the change."],
  },
  "git-branch-name": {
    faq: [["What's a good branch name format?", "type/ticket-short-description, such as feat/PROJ-218-google-login. Keep it short, lower case and hyphenated."]],
    limits: ["Follows common conventions; adjust the prefix to your team's rules."],
  },
  "semver-calculator": {
    faq: [["When do I bump major, minor or patch?", "Major for breaking changes, minor for new features that don't break anything, patch for bug fixes."]],
    limits: ["Follows npm's rules; other package managers treat pre-releases slightly differently."],
  },
  "semver-parser": {
    faq: [["What's the difference between ^ and ~?", "^1.2.3 allows any 1.x.x from 1.2.3 up; ~1.2.3 allows only 1.2.x from 1.2.3 up."]],
    limits: ["Follows npm's rules; Composer, Cargo and others read some ranges differently."],
  },
  "chmod-calculator": {
    faq: [["What does chmod 755 mean?", "The owner can read, write and run (7); the group and everyone else can read and run (5)."]],
    limits: ["Permissions only; file ownership (chown) is a separate command."],
  },
  "env-validator": { faq: [["Why is my app reading the wrong value?", "A key may be defined twice (the last usually wins), or have spaces around = or an unclosed quote. The validator flags each."]] },
  "robots-txt-generator": { faq: [["Can I block AI crawlers?", "Yes. One switch adds rules for the main AI training and answer crawlers, such as GPTBot and Google-Extended. Well-behaved crawlers follow them."]] },
  "url-parser": {
    faq: [["What parts does a URL have?", "Protocol, host, port, path, query string and fragment. The parser shows each, with every query parameter decoded."]],
    limits: ["It reads the URL's text; it doesn't visit the link or follow redirects."],
  },
  "url-cleaner": {
    faq: [["Does removing tracking parameters break the link?", "Usually not; trackers don't change the page. Keep parameters like page or id if a link stops working."]],
    limits: ["Short links (bit.ly and similar) can't be expanded, since the page doesn't visit links."],
  },
  "utm-cleaner": {
    faq: [["Why remove UTM tags before sharing?", "They make links long and tell the site where you found it. Removing them doesn't change the page."]],
    limits: ["Only utm_ parameters are removed by default; use URL cleaner for fbclid, gclid and other trackers."],
  },
  "query-string-builder": {
    faq: [["How should arrays be written in a query string?", "It depends on the server: repeat (a=1&a=2) for most, brackets (a[]=1) for PHP and Rails, comma (a=1,2) for some APIs."]],
    limits: ["Check how your server reads arrays before choosing a style."],
  },
  "query-string-parser": {
    faq: [["Is + a space in query strings?", "In HTML form encoding, yes. The parser treats + and %20 both as spaces, as most servers do."]],
    limits: ["Servers read repeated and bracket keys differently; the grouping shown matches the common behaviour."],
  },
  "utm-builder": {
    faq: [["Which UTM parameters are required?", "utm_source and utm_medium, plus utm_campaign to group links. utm_term and utm_content are optional."]],
    limits: ["UTM tags only work if the site uses analytics that read them, such as Google Analytics."],
  },
  "github-url-parser": {
    faq: [["How do I get the raw link to a GitHub file?", "Paste the file's normal GitHub link; the raw.githubusercontent.com address is shown, ready for curl or scripts."]],
    limits: ["Works from the URL alone, so private repositories still need your own access to open the links."],
  },
  "mime-lookup": {
    faq: [["What MIME type should JavaScript use?", "text/javascript. Older types like application/javascript still work, but the standard now names text/javascript."]],
    limits: [REFERENCE],
  },
  "http-headers-reference": {
    faq: [["What Cache-Control should HTML pages use?", "Usually no-cache, so browsers check for updates, while files with hashed names get a long max-age and immutable."]],
    limits: [REFERENCE],
  },
  "git-commands": {
    faq: [["How do I undo the last commit?", "git reset --soft HEAD~1 keeps the changes staged. If it's already pushed, git revert HEAD is the safe way."]],
    limits: ["Commands marked as risky can lose work; read the note before running them."],
  },
  "ascii-table": {
    faq: [["What are control characters?", "The first 32 codes (0–31) and 127, such as tab (9), line feed (10) and carriage return (13). They control text rather than print."]],
    limits: ["Covers ASCII (0–127) only; for other characters, use the Unicode inspector."],
  },
  "user-agent": { faq: [["Why do all Chrome versions look the same in User-Agents?", "Chrome now reduces its User-Agent, freezing parts such as the OS version. Client hints give the details instead."]] },
  "browser-info": {
    faq: [["What should I include in a bug report?", "Copy the list: browser and version, OS, screen and viewport sizes and settings like dark mode are usually what developers need."]],
    limits: ["Shows what this browser reports; privacy settings and extensions can change some values."],
  },
  "keyboard-tester": { faq: [["key or code: which should my shortcut check?", "code for position-based controls such as WASD, which stay in place on any layout; key for shortcuts tied to a letter."]] },
  "curl-converter": {
    faq: [["Which languages can it write?", "Ten targets, including JavaScript fetch, Node, Python requests, Go, PHP and PowerShell."]],
    limits: ["Options it can't carry over, such as some TLS flags, are listed instead of guessed."],
  },
  "curl-generator": { faq: [["How do I send JSON with curl?", "Use -H 'Content-Type: application/json' and --data '{...}'. Fill in the form here and the quoting is done for you."]] },
  "fetch-generator": {
    faq: [["Why check response.ok?", "fetch only rejects on network errors; a 404 or 500 still resolves. Checking response.ok catches those."]],
    limits: [CODEGEN],
  },
  "axios-generator": {
    faq: [["Axios or fetch?", "fetch is built in; Axios adds interceptors, automatic JSON and request cancelling. Both handle most requests."]],
    limits: [CODEGEN],
  },
  "httpie-generator": {
    faq: [["What does := mean in HTTPie?", "It sends a typed JSON value: count:=5 sends the number 5, while count=5 sends the string \"5\"."]],
    limits: [CODEGEN],
  },
  "subnet-calculator": {
    faq: [["How many usable hosts are in a /24?", "254: 256 addresses minus the network and broadcast addresses. /31 and /32 are special cases with 2 and 1."]],
    limits: [NET],
  },
  "cidr-splitter": {
    faq: [["How do I split a /16 into /24s?", "Enter the /16 and choose /24 (or 256 subnets); each block is listed with its range."]],
    limits: ["Subnets are equal in size; for different sizes, split again or use the subnet calculator.", NET],
  },
  "ip-range-to-cidr": {
    faq: [["Why does one range give several CIDR blocks?", "A CIDR block must start on a boundary of its size, so most ranges need a few blocks to cover them exactly."]],
    limits: [NET],
  },
  "ipv6-calculator": {
    faq: [["How do I shorten an IPv6 address?", "Drop leading zeros in each group and replace the longest run of zero groups with ::, as RFC 5952 describes."]],
    limits: [NET],
  },
  "ip-converter": {
    faq: [["Why store an IP as a number?", "Integers sort and compare correctly and use less space, which helps range lookups in databases."]],
    limits: [NET],
  },
  "html-playground": { faq: [["Is my code saved?", "Yes, in this browser, so it's there next time. It isn't uploaded, so it won't appear on another device."]] },
  "javascript-playground": { faq: [["Can I use npm packages?", "No. The sandbox has no network, so imports from npm or CDNs don't load. Plain JavaScript and browser APIs work."]] },
  "meta-tag-previewer": { faq: [["How long should a title tag be?", "Google cuts titles by pixel width, about 580 px, which is roughly 50–60 characters. The preview shows exactly where yours is cut."]] },
  "mock-data-generator": { faq: [["Can I get the same data again?", "Yes. Use the same seed and settings, and you get exactly the same rows."]] },
  "mock-csv": {
    faq: [["Why add blank cells on purpose?", "Real files have gaps. Testing with blanks shows whether your import or formulas handle them."]],
    limits: ["Made-up data only; IDs like GSTIN and PAN are valid in format but don't belong to anyone."],
  },
  "mock-json": {
    faq: [["What is NDJSON?", "One JSON object per line, used by logging tools, streaming APIs and bulk imports such as Elasticsearch."]],
    limits: ["Made-up data only; IDs like GSTIN and PAN are valid in format but don't belong to anyone."],
  },
  "har-analyzer": {
    faq: [["How do I save a HAR file?", "Open developer tools (F12), go to Network, reload the page, then right-click a request and choose Save all as HAR."]],
    limits: ["Flags cookies and auth headers but doesn't remove them; edit the file before sharing it."],
  },
};
