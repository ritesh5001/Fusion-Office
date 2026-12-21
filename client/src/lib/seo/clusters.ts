/**
 * Topical clusters: one landing page per group of tools that people search
 * for as a group. Every registry category belongs to exactly one cluster
 * (that's the breadcrumb parent of its tools); a cluster may also feature
 * closely related tools from other categories.
 */
import type { Category } from "@/lib/tools/registry";
import { CATEGORY_CLUSTER, type ClusterId } from "./clusterPaths";

export { CATEGORY_CLUSTER, categoryHref, clusterPath, type ClusterId } from "./clusterPaths";

export interface ClusterSection {
  /** Tools of this registry category are listed in the section (with `slugs`: only those, from this category). */
  category?: Category;
  /** Or an explicit list (tools from other clusters worth featuring here). */
  slugs?: string[];
  heading: string;
  blurb: string;
}

export interface Cluster {
  id: ClusterId;
  path: string;
  /** Short name, used in breadcrumbs and navigation. */
  name: string;
  title: string;
  description: string;
  h1: string;
  intro: string[];
  sections: ClusterSection[];
  faq: [string, string][];
  guides: string[];
  /** Descriptive anchor text used when other pages link here. */
  anchor: string;
}

export const CLUSTERS: Cluster[] = [
  {
    id: "pdf-tools",
    path: "/pdf-tools",
    name: "PDF Tools",
    anchor: "Browse all PDF tools",
    title: "Free PDF Tools Online – Edit, Compress, Merge & Split PDFs",
    description:
      "Free online PDF tools that work in your browser: edit, compress, merge, split, rotate, sign, protect, unlock and redact PDF files. No sign-up and no watermarks.",
    h1: "Free online PDF tools",
    intro: [
      "Everything you need to fix, shrink, reorganize and secure PDF files, in one place. Pick a tool, add your PDF and download the result: there is no account to create and nothing is added to your pages.",
      "Almost all of these PDF tools run entirely inside your browser, so the file is never uploaded. That makes them fast, and safe for contracts, statements and other private documents.",
    ],
    sections: [
      {
        category: "edit",
        heading: "Edit and sign PDFs",
        blurb: "Change the text that is already in a PDF, add text, images, signatures, dates and margins, stamp watermarks or page numbers, and make bills, purchase orders and expense reports.",
      },
      {
        category: "optimize",
        heading: "Compress and repair PDFs",
        blurb: "Make PDFs small enough for email and upload portals, recover damaged files, turn scans into searchable text, and inspect a PDF's size, fonts, colours, pages and version.",
      },
      {
        category: "organize",
        heading: "Merge, split and organize PDFs",
        blurb: "Combine several PDFs into one, split a large file into parts, and reorder, rotate or delete pages.",
      },
      {
        category: "security",
        heading: "Protect, unlock and redact PDFs",
        blurb: "Add or remove passwords, permanently black out sensitive text, and check a PDF for personal data before you share it.",
      },
    ],
    faq: [
      [
        "Are these PDF tools really free?",
        "Yes. Every PDF tool on Fusion Office is free to use without an account, there is no daily task limit, and no watermark is added to your files.",
      ],
      [
        "Do my PDFs get uploaded?",
        "Not for the tools on this page: they process the PDF inside your browser. Only a few conversions (such as Word to PDF) and the AI tools need our server, and each of those tools says so before you use it.",
      ],
      [
        "Which PDF tool should I use to make a file smaller?",
        "Use Compress PDF first. If the file still has to fit a strict limit, such as a 5 MB upload portal, Split by size breaks it into parts that each stay under the limit.",
      ],
    ],
    guides: ["how-to-compress-a-pdf", "how-to-merge-pdf-files", "how-to-split-a-pdf", "how-to-edit-a-pdf", "how-to-password-protect-a-pdf", "how-to-redact-a-pdf"],
  },
  {
    id: "pdf-converter",
    path: "/pdf-converter",
    name: "PDF Converter",
    anchor: "Explore every PDF converter",
    title: "Free PDF Converter Online – Convert PDF to Word, JPG, Excel & More",
    description:
      "Convert PDF to Word, Excel, PowerPoint, JPG, Markdown, HTML, EPUB and CSV, or turn Word, Excel, PowerPoint, images, web pages and eBooks into PDF. Free, no sign-up.",
    h1: "Free online PDF converter",
    intro: [
      "Convert PDFs into files you can edit, and turn almost any document or image into a PDF. Each converter is its own tool with the settings that matter for that format, such as page size for images or tables for spreadsheets.",
      "Conversions from PDF run in your browser. Conversions to PDF from Office formats, web pages and eBooks use our server, which deletes your file as soon as the PDF is ready.",
    ],
    sections: [
      {
        category: "convert-from",
        heading: "Convert from PDF",
        blurb: "Get an editable Word document, a spreadsheet of the tables, slides, images or plain text out of a PDF.",
      },
      {
        category: "convert-to",
        heading: "Convert to PDF",
        blurb: "Turn Word, Excel and PowerPoint files, photos, web pages, Markdown, CSV and eBooks into PDFs that look the same everywhere.",
      },
    ],
    faq: [
      [
        "Can I convert a scanned PDF to Word?",
        "A scanned PDF is a picture of text, so there is nothing to convert yet. Run OCR PDF first to add a text layer, then use PDF to Word.",
      ],
      [
        "Will the converted file keep my formatting?",
        "PDF to Word keeps headings, paragraphs, lists and tables. Exact positioning of complex layouts can shift, because a Word document reflows text while a PDF fixes every line in place.",
      ],
      [
        "Which conversions upload my file?",
        "Word, Excel, PowerPoint, HTML, Markdown, CSV and eBook to PDF are converted on our server and deleted right after. Every conversion from PDF happens on your device.",
      ],
    ],
    guides: ["how-to-convert-pdf-to-word", "how-to-convert-jpg-to-pdf", "how-to-make-a-scanned-pdf-searchable"],
  },
  {
    id: "office-tools",
    path: "/office-tools",
    name: "Office Tools",
    anchor: "See all online office tools",
    title: "Free Online Office Tools – Edit Word, Excel & PowerPoint Files",
    description:
      "Open, edit and save Word (.docx), Excel (.xlsx, .csv) and PowerPoint (.pptx) files in your browser, and convert them to or from PDF. Free online office tools, no install.",
    h1: "Online office tools for Word, Excel and PowerPoint",
    intro: [
      "Open a Word document, spreadsheet or presentation in your browser and edit it without installing an office suite. Your work is saved as a draft on this device, and you can download it again as .docx, .xlsx, .pptx or PDF.",
      "The editors are built for everyday documents: letters, reports, budgets, invoices and slide decks. Older formats such as .doc, .xls and .ppt are converted to the modern format when you open them.",
    ],
    sections: [
      {
        category: "view",
        heading: "File viewers",
        blurb: "Open and read PDFs, Office files, images, emails, ZIPs, eBooks and JSON without installing anything. Files stay on your device.",
      },
      {
        category: "office",
        heading: "Word, Excel and PowerPoint editors",
        blurb: "Full editors for documents, spreadsheets and presentations, with templates to start from.",
      },
      {
        slugs: ["word-to-pdf", "excel-to-pdf", "powerpoint-to-pdf", "csv-to-pdf", "pdf-to-word", "pdf-to-excel", "pdf-to-powerpoint"],
        heading: "Convert Office files and PDFs",
        blurb: "Turn Office files into PDFs to share them, or get an editable Office file back from a PDF.",
      },
    ],
    faq: [
      [
        "Do I need Microsoft Office to use these tools?",
        "No. The editors run in your browser and read and write the same .docx, .xlsx and .pptx files that Microsoft Office, Google Docs and LibreOffice use.",
      ],
      [
        "Where are my documents saved?",
        "Drafts are kept in your browser on this device and appear under Recent when you return. Download the file to keep a copy elsewhere.",
      ],
    ],
    guides: ["how-to-convert-pdf-to-word"],
  },
  {
    id: "image-tools",
    path: "/image-tools",
    name: "Image Tools",
    anchor: "Browse all image tools",
    title: "Free Image Tools Online – Compress, Convert, Edit & Create",
    description:
      "Compress, resize, crop and convert images, add effects and frames, make GIFs, favicons and backgrounds, and strip photo metadata. Free and private, in your browser.",
    h1: "Free online image tools",
    intro: [
      "Get photos ready for forms, websites and messages: shrink them under an upload limit, resize them to exact pixels or a passport-photo size, crop, rotate and change the format.",
      "Go further with 21 photo effects, screenshot frames and device mock-ups, memes and captions, GIFs, sprite sheets, favicons and app icons, colour palettes, and generators for backgrounds, patterns and placeholders.",
      "Images are processed in your browser and never uploaded, and you can work on many images at once with most tools.",
    ],
    sections: [
      {
        category: "image",
        heading: "Edit, compress and resize",
        blurb: "A full photo editor, compression to a target size, resizing, cropping and rotating, for one image or a whole folder.",
        slugs: ["image-editor", "compress-image", "resize-image", "crop-image", "rotate-image", "image-optimizer", "batch-images", "image-transform", "image-flip", "batch-rotate", "batch-crop"],
      },
      {
        category: "image",
        heading: "Convert image formats",
        blurb: "Convert between JPG, PNG, WebP, AVIF, HEIC, TIFF, BMP, GIF and SVG, or encode an image as Base64.",
        slugs: ["convert-image", "heic-to-jpg", "webp-to-jpg", "png-to-jpg", "jpg-to-png", "tiff-to-jpg", "jpg-to-webp", "png-to-webp", "webp-to-png", "avif-to-jpg", "avif-to-png", "bmp-to-png", "bmp-to-jpg", "gif-to-png", "gif-to-jpg", "heic-to-png", "tiff-to-png", "jfif-to-jpg", "svg-to-png", "jpg-to-svg", "image-to-base64"],
      },
      {
        category: "image",
        heading: "Effects and filters",
        blurb: "Film looks, black and white, sepia, duotone, halftone, pencil sketch, edges, pixel art, grain and more, applied to many photos at once.",
        slugs: ["image-filters", "image-effects", "grayscale-image", "sepia-filter", "invert-image", "duotone-generator", "posterize-image", "threshold-image", "emboss-image", "edge-detection", "photo-to-sketch", "halftone-generator", "pixel-art-maker", "colorize-image", "vignette-effect", "film-grain", "sharpen-image", "gamma-correction", "hue-shift", "solarize-image"],
      },
      {
        category: "image",
        heading: "Cut-outs, ID photos and privacy",
        blurb: "Remove backgrounds and green screens, lift signatures, make passport and exam photos, hide details, and see or strip a photo's metadata.",
        slugs: ["remove-background", "green-screen-remover", "signature-extractor", "thumbmark-maker", "passport-photo-maker", "exam-photo-resizer", "remove-watermark-image", "blur-image", "watermark-image", "exif-viewer", "image-metadata", "remove-metadata", "exif-remover", "image-dimensions"],
      },
      {
        category: "image",
        heading: "Frames, mock-ups and text",
        blurb: "Beautify screenshots, put them in browser, window, phone or laptop frames, add borders, and write captions, memes and text on photos.",
        slugs: ["screenshot-studio", "browser-mockup", "macos-window-frame", "windows-window-frame", "phone-mockup", "laptop-mockup", "image-border", "rounded-corners", "circle-crop", "photo-collage", "meme-generator", "add-caption", "add-text-to-image"],
      },
      {
        category: "image",
        heading: "Combine, split, animate and compare",
        blurb: "Stitch screenshots, split images into grids, pack sprite sheets, make and split GIFs, and spot the differences between two images.",
        slugs: ["screenshot-stitch-vertical", "screenshot-stitch-horizontal", "image-split", "sprite-sheet-generator", "gif-maker", "images-to-gif", "gif-frames", "image-compare"],
      },
      {
        category: "image",
        heading: "Colours, icons and generators",
        blurb: "Pull palettes from photos, check colour blindness, make favicons and app icons, and generate placeholders, backgrounds, patterns and textures.",
        slugs: ["color-extractor", "image-palette", "image-color-blindness", "color-blindness-simulator", "favicon-generator", "text-favicon", "image-to-ico", "app-icon-generator", "placeholder-image", "background-generator", "mesh-gradient-generator", "pattern-generator", "noise-texture-generator", "image-to-ascii", "qr-code-generator"],
      },
      {
        category: "image",
        heading: "Text, files and camera",
        blurb: "Read text from images, rename batches of files, take photos with your camera, and estimate what modern formats save.",
        slugs: ["image-to-text", "batch-rename", "webcam-photo", "image-savings-calculator"],
      },
      {
        slugs: ["jpg-to-pdf", "pdf-to-jpg", "scan-to-pdf", "cdr-converter"],
        heading: "Images and PDFs",
        blurb: "Put photos into a PDF, scan paper with your camera, or turn PDF pages back into images.",
      },
    ],
    faq: [
      [
        "How do I get an image under 50 KB or 100 KB?",
        "Open Compress image, choose “File size” and enter the limit. The tool lowers quality and, if needed, dimensions until the file is that size or smaller.",
      ],
      [
        "Can I open iPhone HEIC photos?",
        "Yes, in any browser. HEIC to JPG and Convert image decode iPhone photos on your device and turn them into JPG, PNG or WEBP.",
      ],
      [
        "How do I remove the location from a photo before sharing it?",
        "Open EXIF remover and drop the photo. It deletes GPS, camera and date data without re-compressing the picture, so the quality stays the same.",
      ],
    ],
    guides: ["how-to-reduce-image-file-size", "how-to-convert-jpg-to-pdf"],
  },
  {
    id: "ai-pdf-tools",
    path: "/ai-pdf-tools",
    name: "AI PDF Tools",
    anchor: "Explore the AI PDF tools",
    title: "AI PDF Tools – Summarize, Translate, Compare & Chat with PDFs",
    description:
      "Summarize long PDFs, translate whole documents, ask questions with page references, compare two versions and listen to any PDF read aloud. Free AI PDF tools, no sign-up.",
    h1: "AI tools for reading and understanding PDFs",
    intro: [
      "Get through long documents faster. Summarize a report, translate a contract into your language, or ask a question and get an answer that points to the page it came from.",
      "The text is read from the PDF on your device. For the AI tools only that text is sent to our AI provider to produce the answer, and nothing is stored. Compare PDF and PDF to Audio don't use AI and work entirely in your browser.",
    ],
    sections: [
      {
        category: "intelligence",
        heading: "Understand, compare and listen",
        blurb: "Tools that read the document for you, check what changed between versions, or read it aloud.",
      },
    ],
    faq: [
      [
        "Can the AI answer questions about a scanned PDF?",
        "Only if the PDF has selectable text. Run OCR PDF on a scan first so there is text to read.",
      ],
      [
        "Is my document used to train AI?",
        "No. Fusion Office sends the text only to generate your answer, summary or translation, and does not store it.",
      ],
    ],
    guides: ["how-to-make-a-scanned-pdf-searchable"],
  },
  {
    id: "developer-tools",
    path: "/developer-tools",
    name: "Developer Tools",
    anchor: "Browse all developer tools",
    title: "Free Developer Tools Online – JSON, CSV, JWT, Regex, cURL & More",
    description:
      "Developer tools that run in your browser: format JSON and SQL, clean CSV, decode JWTs, test regex, convert cURL, calculate subnets and make UUIDs. Nothing is uploaded.",
    h1: "Free online developer tools",
    intro: [
      "Everyday tools for development work: tidy up a JSON response or SQL query, clean and chart a CSV, decode a JWT, turn a cURL command into code, work out a subnet, test a regular expression and compare two files.",
      "Everything runs in your browser. API responses, tokens and config files you paste stay on your device, which matters when they contain keys or customer data.",
    ],
    sections: [
      {
        category: "developer",
        heading: "Format and validate",
        blurb: "Formatters, minifiers and validators for JSON, SQL, YAML, XML, HTML, CSS, GraphQL and Markdown.",
        slugs: ["json-formatter", "json-validator", "json-minifier", "json-sort-keys", "json-flatten", "json-unflatten", "sql-formatter", "sql-minifier", "yaml-formatter", "xml-formatter", "xml-validator", "html-formatter", "html-minifier", "css-formatter", "css-minifier", "graphql-formatter", "markdown-formatter"],
      },
      {
        category: "developer",
        heading: "Encode and decode",
        blurb: "Base64, URL, HTML entities, JSON strings, hex, binary, Unicode escapes and number bases, both ways.",
        slugs: ["base64", "base64-decode", "url-encoder", "url-decoder", "html-entities", "html-decode", "json-escape", "json-unescape", "hex-encoder", "hex-decoder", "binary-converter", "ascii-converter", "octal-converter", "unicode-converter", "code-point-converter", "base32-encoder", "number-base-converter", "rot13", "morse-code"],
      },
      {
        category: "developer",
        heading: "Regex, compare and inspect",
        blurb: "Test and borrow regular expressions, diff files and JSON, and find the characters you can't see.",
        slugs: ["regex-tester", "regex-library", "regex-match-extractor", "regex-splitter", "regex-escape", "diff-checker", "json-diff", "unicode-inspector", "whitespace-visualizer"],
      },
      {
        category: "developer",
        heading: "Names, Markdown, AI and references",
        blurb: "Naming-style converters, Markdown conversion, an AI token counter and quick references.",
        slugs: ["camel-case", "pascal-case", "snake-case", "kebab-case", "constant-case", "dot-case", "path-case", "slug-generator", "markdown-to-html", "html-to-markdown", "markdown-toc", "ai-token-counter", "http-status"],
      },
      {
        category: "developer",
        heading: "Timestamps, cron and IDs",
        blurb: "Convert Unix time, read and build cron schedules, and generate UUIDs, Nano IDs, random strings and secret keys.",
        slugs: ["timestamp-converter", "unix-timestamp", "cron-helper", "cron-builder", "uuid-generator", "nanoid-generator", "random-string", "secret-generator"],
      },
      {
        category: "developer",
        heading: "Tokens, hashes and keys",
        blurb: "Decode, check and sign JWTs, hash text, make 2FA codes, and generate SSH, RSA and Ed25519 keys.",
        slugs: ["jwt-decoder", "jwt-inspect", "jwt-generator", "hash-generator", "totp-generator", "key-pair-generator", "ssh-key-generator", "rsa-key-generator"],
      },
      {
        category: "developer",
        heading: "URLs, HTTP and networks",
        blurb: "Send requests to APIs and read the responses, parse and clean URLs, build UTM links, convert cURL to code, read HAR files and work out subnets.",
        slugs: ["http-client", "url-parser", "url-cleaner", "utm-cleaner", "query-string-parser", "query-string-builder", "utm-builder", "github-url-parser", "curl-converter", "curl-generator", "fetch-generator", "axios-generator", "httpie-generator", "har-analyzer", "subnet-calculator", "cidr-splitter", "ip-range-to-cidr", "ipv6-calculator", "ip-converter"],
      },
      {
        category: "developer",
        heading: "Git, config and SEO files",
        blurb: "Write .gitignore, robots.txt and JSON-LD, commit messages and branch names, and check versions, permissions and .env files.",
        slugs: ["gitignore-generator", "conventional-commit", "git-branch-name", "semver-calculator", "semver-parser", "chmod-calculator", "env-validator", "robots-txt-generator", "schema-jsonld-generator", "meta-tag-previewer", "svg-to-jsx"],
      },
      {
        category: "developer",
        heading: "Playgrounds, browser and references",
        blurb: "Run HTML and JavaScript safely, inspect your browser and keyboard, and look up MIME types, headers, git commands and ASCII.",
        slugs: ["html-playground", "javascript-playground", "user-agent", "browser-info", "keyboard-tester", "mime-lookup", "http-headers-reference", "git-commands", "ascii-table"],
      },
      {
        category: "data",
        heading: "CSV studio",
        blurb: "Open a CSV to profile, clean, dedupe, split, merge, sort, filter, validate and chart it, then export it again.",
        slugs: ["csv-studio", "csv-analyzer", "csv-cleaner", "csv-duplicates", "csv-missing", "csv-split-column", "csv-merge-columns", "csv-sort-filter", "csv-validator", "csv-chart", "csv-delimiter-converter", "tsv-to-csv", "csv-to-tsv", "csv-formatter"],
      },
      {
        category: "data",
        heading: "Convert data and generate test data",
        blurb: "CSV, JSON, YAML, TOML and SQL both ways, JSON Schema and TypeScript types, JSONPath, Markdown tables and mock data.",
        slugs: ["csv-to-json", "json-to-csv", "json-schema", "json-to-typescript", "json-path", "yaml-json", "toml-to-json", "csv-to-sql", "json-to-sql", "sql-insert-generator", "sql-in-clause", "markdown-table-generator", "mock-data-generator", "mock-csv", "mock-json"],
      },
    ],
    faq: [
      [
        "Is it safe to paste API responses or tokens here?",
        "Yes. These tools process what you paste inside your browser and never send it to a server. Close the tab and it's gone.",
      ],
      [
        "Do the developer tools work offline?",
        "Once a tool page has loaded it keeps working without a connection, because nothing has to be sent anywhere.",
      ],
    ],
    guides: [],
  },
  {
    id: "calculators",
    path: "/calculators",
    name: "Calculators",
    anchor: "See all calculators",
    title: "Free Online Calculators – Loan, Tax, GST, SIP, Maths & More",
    description:
      "Free online calculators: EMI, SIP, FD and PPF, income tax and GST for India, business margins and ads, percentages, statistics and maths, BMI and calories.",
    h1: "Free online calculators",
    intro: [
      "Work out the numbers before you decide: what a loan really costs, which tax regime saves more, what a SIP grows to, the margin on a product, or just 18% of 2,400.",
      "Every calculator shows its formula and the working, not just one number, and you can share a result as a link. Indian rules and rates are kept up to date for 2026-27, and nothing you enter is sent to a server.",
    ],
    sections: [
      {
        category: "calculator",
        heading: "Loans and investing",
        blurb: "EMI, loans and mortgages, compound interest, SIP, CAGR, ROI, inflation and savings goals.",
        slugs: ["emi-calculator", "loan-calculator", "mortgage-calculator", "compound-interest", "simple-interest", "sip-calculator", "cagr-calculator", "roi-calculator", "inflation-calculator", "savings-goal", "rule-of-72", "lakh-crore-converter"],
      },
      {
        category: "calculator",
        heading: "India tax, salary and savings",
        blurb: "Income tax under both regimes, GST, HRA, TDS and gratuity, with PPF, FD and RD returns and salary conversions.",
        slugs: ["income-tax-calculator", "gst-calculator", "hra-calculator", "tds-calculator", "gratuity-calculator", "ppf-calculator", "fd-calculator", "rd-calculator", "salary-calculator", "freelance-rate-calculator", "vat-calculator"],
      },
      {
        category: "calculator",
        heading: "Business, marketing and shopping",
        blurb: "Margins, markup and break-even, ad metrics like ROAS, CPC and CTR, and discounts, tips and unit prices.",
        slugs: ["profit-margin", "markup-calculator", "break-even-calculator", "revenue-calculator", "commission-calculator", "roas-calculator", "conversion-rate", "ctr-calculator", "cpm-calculator", "cpc-calculator", "discount-calculator", "tip-calculator", "split-bill", "unit-price"],
      },
      {
        category: "calculator",
        heading: "Maths and statistics",
        blurb: "Percentages, ratios, fractions, a scientific calculator, statistics, primes, logs and numbers in words.",
        slugs: ["percentage-calculator", "percentage-change", "ratio-calculator", "proportion-calculator", "scientific-calculator", "fraction-calculator", "average-calculator", "weighted-average", "statistics-calculator", "standard-deviation", "percentile-calculator", "prime-checker", "gcd-lcm", "factorial-calculator", "exponent-calculator", "logarithm-calculator", "modulo-calculator", "quadratic-solver", "roman-numerals", "number-to-words", "amount-in-words"],
      },
      {
        category: "calculator",
        heading: "Health and everyday",
        blurb: "BMI and daily calories, exact age, running pace, and what a trip or an appliance costs to run.",
        slugs: ["bmi-calculator", "calorie-calculator", "age-calculator", "pace-calculator", "fuel-cost-calculator", "electricity-cost-calculator"],
      },
    ],
    faq: [
      [
        "Are these calculators accurate?",
        "They use the standard formulas banks, tax rules and textbooks use, and show the working so you can check it. A lender's or employer's figure can differ slightly because of fees, rounding or dates.",
      ],
      [
        "Are the Indian tax rates current?",
        "Yes. Income tax uses the 2026-27 slabs for both regimes, and GST the slabs in force since 22 September 2025. Each page notes the rules it follows.",
      ],
      [
        "Can I share a calculation?",
        "Yes. The numbers you enter are saved in the page address, so copying the link shares the same calculation. They are never sent to our server.",
      ],
    ],
    guides: [],
  },
  {
    id: "utilities",
    path: "/utilities",
    name: "Utilities",
    anchor: "See all everyday utilities",
    title: "Free Online Utilities – Dates, Timers, Converters & Generators",
    description:
      "Everyday tools in your browser: days between dates, time zones, timers, unit converters, random numbers and passwords, barcodes and a QR scanner. No install, free.",
    h1: "Everyday online utilities",
    intro: [
      "Quick tools for small jobs: count working days to a deadline, find a meeting time across time zones, run a Pomodoro, convert square feet to gaj, pick a giveaway winner or print a barcode.",
      "They run on your device. Random values come from your browser's secure generator, and images you scan for QR codes never leave your phone or computer.",
    ],
    sections: [
      {
        category: "utility",
        heading: "Dates and time zones",
        blurb: "Days and working days between dates, adding days, week numbers, time arithmetic, time zones and a world clock.",
        slugs: ["date-difference", "working-days", "add-days", "week-number", "time-calculator", "duration-calculator", "relative-time", "iso-8601-formatter", "timezone-converter", "world-clock"],
      },
      {
        category: "utility",
        heading: "Timers",
        blurb: "A countdown timer with an alarm, a Pomodoro focus timer, a stopwatch with laps and a countdown to any date.",
        slugs: ["timer", "pomodoro-timer", "stopwatch", "countdown-timer"],
      },
      {
        category: "utility",
        heading: "Unit converters",
        blurb: "Length, weight, temperature, speed, area, volume and data sizes, with Indian units like tola, gaj and guntha.",
        slugs: ["unit-converter", "length-converter", "weight-converter", "temperature-converter", "speed-converter", "area-converter", "volume-converter", "bytes-converter"],
      },
      {
        category: "utility",
        heading: "Random and secure generators",
        blurb: "Passwords, passphrases and PINs, random numbers, names and colours, fair pickers and dice.",
        slugs: ["password-generator", "passphrase-generator", "pin-generator", "random-number", "random-picker", "dice-roller", "random-name", "random-color", "random-hex", "random-base64"],
      },
      {
        category: "utility",
        heading: "Barcodes and QR codes",
        blurb: "Make Code 128, EAN-13 and UPC barcodes, and scan QR codes from images or your camera.",
        slugs: ["barcode-generator", "ean-barcode", "upc-barcode", "qr-scanner"],
      },
      {
        category: "utility",
        heading: "Files and folders",
        blurb: "See any file as hex, find its real type, zip files and folders, find duplicates, compare two files and see what takes up space.",
        slugs: ["hex-viewer", "file-inspector", "file-type-detector", "file-compare", "zip-create", "duplicate-files", "folder-inspector", "file-size-analyzer"],
      },
      {
        category: "utility",
        heading: "Encrypt and decrypt",
        blurb: "Lock text or any file with a password using AES-256, and unlock it again. Encryption happens on your device.",
        slugs: ["encrypt-text", "decrypt-text", "encrypt-file", "decrypt-file"],
      },
    ],
    faq: [
      [
        "Are generated passwords and numbers stored anywhere?",
        "No. They are created in your browser with its cryptographic random generator and only exist on this page until you copy them or close the tab.",
      ],
      [
        "Do the timers work when the tab is in the background?",
        "Yes. Timers count to a fixed end time rather than counting ticks, so they stay accurate if the tab sleeps, and the alarm plays when time is up.",
      ],
      [
        "Is the QR scanner private?",
        "Yes. Images and camera frames are read on your device and never uploaded.",
      ],
    ],
    guides: [],
  },
  {
    id: "design-tools",
    path: "/design-tools",
    name: "Design Tools",
    anchor: "Browse all design tools",
    title: "Free Design Tools Online – CSS, Colour, Social Images & Fonts",
    description:
      "Free design tools: CSS shadows, glass and grid generators, colour pickers and contrast checks, social media images, fluid type, SVG and fonts.",
    h1: "Free design tools",
    intro: [
      "Visual tools that write the code for you. Adjust a design with sliders and colour pickers, see it change as you go, and copy CSS that works in every modern browser, with Tailwind classes where they help.",
      "Make images sized for Instagram, X, LinkedIn and YouTube with their safe areas marked, check colours for accessibility, and inspect or optimise SVG and font files. Everything runs in your browser.",
    ],
    sections: [
      {
        category: "design",
        heading: "CSS effects",
        blurb: "Shadows, gradients, glass, soft UI, neo-brutalism, buttons, blobs and grain, designed visually and copied as code.",
        slugs: ["gradient-generator", "css-shadow", "text-shadow-generator", "border-radius", "glassmorphism-generator", "neumorphism-generator", "neo-brutalism-generator", "css-button-generator", "css-blob-generator", "css-noise-generator"],
      },
      {
        category: "design",
        heading: "Colour and contrast",
        blurb: "Convert colour codes, build palettes and Tailwind scales, and check WCAG contrast.",
        slugs: ["color-tools", "palette-generator", "tailwind-color-shades", "contrast-checker", "wcag-contrast-matrix"],
      },
      {
        category: "design",
        heading: "Layout, type and spacing",
        blurb: "CSS grid layouts, fluid sizes with clamp(), type scales, px to rem and spacing systems.",
        slugs: ["css-grid-builder", "clamp-generator", "responsive-font-calculator", "type-scale", "px-to-rem", "spacing-calculator", "grid-calculator", "golden-ratio", "viewport-calculator"],
      },
      {
        category: "design",
        heading: "Social media images",
        blurb: "Posts, stories, headers, banners, thumbnails and profile pictures at each platform's size, with safe areas shown.",
        slugs: ["social-image-maker", "social-image-resizer", "instagram-post-image", "instagram-story-image", "x-post-image", "x-header-image", "linkedin-post-image", "linkedin-banner-image", "youtube-thumbnail-image", "youtube-banner-image", "profile-picture-maker", "og-image-maker"],
      },
      {
        category: "design",
        heading: "SVG and fonts",
        blurb: "View, inspect and optimise SVG files; preview font files and try font pairings.",
        slugs: ["svg-tools", "svg-inspector", "svg-optimizer", "font-inspector", "font-pairing"],
      },
      {
        category: "design",
        heading: "Screens, images and print",
        blurb: "Aspect ratios, screen resolution and pixel density, and print sizes at any DPI.",
        slugs: ["aspect-ratio", "resolution-calculator", "dpi-calculator"],
      },
      {
        category: "design",
        heading: "Code images and playgrounds",
        blurb: "Code screenshots for slides and posts, and a live CSS playground.",
        slugs: ["code-to-image", "css-playground"],
      },
    ],
    faq: [
      [
        "Does the CSS work in every browser?",
        "Yes. The generators output standard CSS supported by current versions of Chrome, Edge, Safari and Firefox, with the -webkit- prefix added only where Safari still needs it.",
      ],
      [
        "Are the social media sizes up to date?",
        "They follow each platform's published sizes as of late 2026. Safe areas for profile photos and app buttons are close approximations, because apps move them between versions.",
      ],
      [
        "Are my photos and font files uploaded?",
        "No. Images are drawn and saved in your browser, and font files are read there too. Nothing is sent to a server.",
      ],
    ],
    guides: [],
  },
  {
    id: "audio-video-tools",
    path: "/audio-video-tools",
    name: "Audio & Video Tools",
    anchor: "Browse all audio and video tools",
    title: "Free Audio & Video Tools Online – Edit, Convert and Record",
    description:
      "Free audio and video tools that run in your browser: trim, compress and convert video, cut MP3s, change speed or pitch, record your screen and more.",
    h1: "Free audio and video tools",
    intro: [
      "Trim, crop, compress and convert videos, cut and join audio, change speed, tempo or pitch, and pull frames, GIFs or the soundtrack out of a video. Files are decoded, edited and saved by your browser, so nothing is uploaded and there's no queue.",
      "Record your screen, webcam or voice, generate test tones, noise and a metronome, and check a file's codec, loudness or frame rate. Video tools use your browser's built-in hardware encoders, so they're fast even on long clips.",
    ],
    sections: [
      {
        category: "media",
        heading: "Edit audio",
        blurb: "Cut, fade, level, speed up or slow down, shift pitch, remove pauses and join files, then save as MP3 or WAV.",
        slugs: ["audio-trimmer", "audio-volume", "audio-fade", "normalize-audio", "remove-silence", "audio-speed", "audio-tempo", "audio-pitch", "reverse-audio", "stereo-to-mono", "audio-joiner"],
      },
      {
        category: "media",
        heading: "Convert and analyse audio",
        blurb: "Convert to WAV or MP3, read a file's format, loudness and tags, and see its waveform and frequencies.",
        slugs: ["audio-converter", "audio-inspector", "audio-waveform", "audio-spectrogram"],
      },
      {
        category: "media",
        heading: "Edit video",
        blurb: "Trim, crop, resize, rotate, speed up or compress videos, convert them between ten formats, or take the sound out.",
        slugs: ["video-trim", "video-crop", "video-resize", "video-compress", "video-rotate", "video-speed", "mute-video", "video-converter"],
      },
      {
        category: "media",
        heading: "Frames, GIFs and sound from video",
        blurb: "Save frames as images, make a contact sheet or a GIF, extract the soundtrack, and inspect a video's details.",
        slugs: ["video-frames", "video-thumbnails", "video-to-gif", "extract-audio", "video-inspector"],
      },
      {
        category: "media",
        heading: "Convert video formats",
        blurb: "One-click pages for the conversions people need most: MKV, MOV, AVI, WMV, WebM and more to MP4, and MP4 to the formats older devices want.",
        slugs: ["mkv-to-mp4", "mov-to-mp4", "webm-to-mp4", "avi-to-mp4", "wmv-to-mp4", "flv-to-mp4", "3gp-to-mp4", "mpeg-to-mp4", "ts-to-mp4", "m4v-to-mp4", "mp4-to-webm", "mp4-to-mov", "mp4-to-mkv", "mp4-to-avi", "mp4-to-wmv", "mkv-to-avi", "mov-to-avi"],
      },
      {
        category: "media",
        heading: "Convert audio formats",
        blurb: "One-click pages for common audio conversions: WAV, M4A, FLAC, OGG, AAC and Opus to MP3, audio to WAV for editing, and the sound of any video saved as MP3.",
        slugs: ["wav-to-mp3", "m4a-to-mp3", "flac-to-mp3", "ogg-to-mp3", "aac-to-mp3", "opus-to-mp3", "mp3-to-wav", "m4a-to-wav", "flac-to-wav", "ogg-to-wav", "mp4-to-mp3", "mov-to-mp3", "webm-to-mp3", "video-to-mp3"],
      },
      {
        category: "media",
        heading: "Watch",
        blurb: "Play videos from your device or a link, with a playlist, subtitles, speed and A–B repeat, or an HLS stream from its .m3u8 address.",
        slugs: ["video-player", "mp4-player", "mkv-player", "m3u8-player"],
      },
      {
        category: "media",
        heading: "Record",
        blurb: "Record your screen, camera or microphone straight to a file on this device.",
        slugs: ["screen-recorder", "webcam-recorder", "voice-recorder"],
      },
      {
        category: "media",
        heading: "Tones, noise and metronome",
        blurb: "Test tones, sweeps and DTMF, white, pink and brown noise, binaural beats and an accurate metronome.",
        slugs: ["tone-generator", "frequency-sweep", "noise-generator", "binaural-beats", "metronome", "dtmf-generator"],
      },
    ],
    faq: [
      [
        "Are my audio and video files uploaded?",
        "No. Files are read, edited and saved by your browser on this device. Recordings stay on the page until you download them.",
      ],
      [
        "Which browsers work?",
        "Audio tools, tones and recorders work in all current browsers. Video editing uses WebCodecs, available in current Chrome, Edge and Safari and in Firefox 130 or later. Which codecs you can save, such as HEVC or AV1, depends on your browser and device.",
      ],
      [
        "Is there a file size limit?",
        "There's no fixed limit. Videos are read from disk as they're processed, but the result is held in memory until you download it, so very long 4K videos can need several gigabytes of free memory.",
      ],
      [
        "Why is the trimmed video a little longer than I chose?",
        "Fast trimming copies the video without re-encoding, so it has to start at the keyframe just before your start point. Choose Exact to cut on the frame, which re-encodes the clip.",
      ],
    ],
    guides: [],
  },  {
    id: "text-tools",
    path: "/text-tools",
    name: "Text Tools",
    anchor: "Browse all text tools",
    title: "Free Online Text Tools – Word Counter, Case Converter and More",
    description:
      "Text tools that work as you type: count words, change case, clean up and sort lines, compare two texts, pull out emails and links, and style text.",
    h1: "Free online text tools",
    intro: [
      "Everyday tools for writing and editing: count words and reading time, fix capitalisation, tidy up pasted text, compare two drafts, and find every email, link or number in a page of text.",
      "Everything runs in your browser as you type. Your text is never uploaded, so drafts, emails and notes stay on your device.",
    ],
    sections: [
      {
        category: "text",
        heading: "Count words and characters",
        blurb: "Word, character, sentence, paragraph and line counts, reading time and readability.",
        slugs: ["word-counter", "character-counter", "reading-time", "text-analyzer", "sentence-counter", "paragraph-counter", "line-counter", "duplicate-word-finder", "repeated-phrase-finder"],
      },
      {
        category: "text",
        heading: "Change case and style",
        blurb: "Upper, lower, title and sentence case, and Unicode styles like bold, italic and cursive that paste anywhere.",
        slugs: ["case-converter", "uppercase", "lowercase", "title-case", "sentence-case", "fancy-text-generator", "bold-text-generator", "italic-text-generator", "cursive-text-generator", "strikethrough-text", "upside-down-text", "small-caps-text", "bubble-text", "fancy-to-plain-text"],
      },
      {
        category: "text",
        heading: "Clean up and edit lines",
        blurb: "Fix pasted text, remove duplicates and blank lines, sort, number, find and replace.",
        slugs: ["text-cleaner", "prompt-cleaner", "remove-duplicate-lines", "sort-lines", "reverse-lines", "shuffle-lines", "remove-empty-lines", "trim-whitespace", "remove-extra-spaces", "find-replace", "line-numbers", "strip-html-tags", "smart-quotes"],
      },
      {
        category: "text",
        heading: "Extract and redact",
        blurb: "Pull emails, links, phone numbers and more out of text, or hide personal data before sharing.",
        slugs: ["extract-emails", "extract-urls", "extract-phone-numbers", "extract-numbers", "extract-hashtags", "extract-mentions", "markdown-link-extractor", "text-redactor"],
      },
      {
        category: "text",
        heading: "Compare and generate",
        blurb: "Compare two texts or Markdown files, and make placeholder text.",
        slugs: ["text-diff", "markdown-diff", "lorem-ipsum"],
      },
      {
        category: "text",
        heading: "Social media posts",
        blurb: "Character limits for every platform, captions that keep their spacing, hashtags and threads.",
        slugs: ["social-character-counter", "caption-formatter", "line-break-formatter", "hashtag-formatter", "thread-splitter"],
      },
      {
        category: "text",
        heading: "Résumés and cover letters",
        blurb: "Score résumé bullets for action verbs and results, and check a cover letter for clichés, tone and length.",
        slugs: ["resume-bullet-scorer", "cover-letter-word-audit"],
      },
    ],
    faq: [
      [
        "Is my text sent to a server?",
        "No. Every text tool works inside your browser. Nothing you paste or type is uploaded or stored.",
      ],
      [
        "Is there a limit on how much text I can paste?",
        "There's no fixed limit. Very long documents (several megabytes) can make typing slower on phones, so open them as a file instead.",
      ],
    ],
    guides: [],
  },
];

/** Hubs with fewer ready tools than this stay out of search results and the sitemap until they grow. */
export const MIN_INDEXABLE_TOOLS = 3;

export const clusterById = (id: ClusterId) => CLUSTERS.find((c) => c.id === id)!;
export const clusterOf = (category: Category) => clusterById(CATEGORY_CLUSTER[category]);
