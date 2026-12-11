# Fusion Office: tools expansion plan (566-tool parity with JellyKit)

Research date: 9 Dec 2026. Source: https://jellykit.net/all-tools/ and its 13 category pages.
Full per-tool data:

- [tools-expansion-coverage.csv](tools-expansion-coverage.csv): all 566 JellyKit tools, each marked `have` / `partial` / `new` with the Fusion equivalent.
- [tools-expansion-map.csv](tools-expansion-map.csv): the 486 tools to build, each with its phase, layout type and engine.

## 1. Summary

| | Count |
| --- | --- |
| JellyKit tools | **566** (100 images, 61 PDF, 41 data, 149 developer, 75 text, 49 design, 3 career, 18 files, 93 utilities, 37 business, 34 social, 38 security, 42 media; many tools sit in two categories) |
| Already in Fusion (same tool) | **80** |
| Partial (Fusion already has the engine; the tool needs its own page or mode) | **59** |
| Net new | **427** |
| **To build** | **486 tool pages** from **66 shared engines** and **8 page layouts** |
| Fusion after the plan | **~640 tools** (155 today + 486), **~650** with the India extras in Phase 2 |

Where the gap is, by JellyKit's primary category:

| Category | Total | Have | Partial | New |
| --- | --- | --- | --- | --- |
| PDF | 58 | 41 | 17 | 0 |
| Images | 100 | 23 | 25 | 52 |
| Developer | 121 | 1 | 1 | 119 |
| Utilities (calculators, converters, timers) | 80 | 3 | 3 | 74 |
| Text | 54 | 4 | 4 | 46 |
| Data | 41 | 1 | 1 | 39 |
| Media (audio, video) | 35 | 0 | 0 | 35 |
| Design | 21 | 0 | 0 | 21 |
| Business | 20 | 4 | 5 | 11 |
| Social | 16 | 0 | 0 | 16 |
| Files | 12 | 3 | 3 | 6 |
| Security | 8 | 0 | 0 | 8 |

**Takeaway:** Fusion's PDF and Office tools already match or beat JellyKit's. The work is a new "everyday utilities" layer: developer, text, data, calculators, media, design and social.

## 2. The approach: build engines, publish many tool pages from each

JellyKit's 566 tools aren't 566 separate programs. For example, `camel-case`, `snake-case`, `kebab-case` and 10 more are one case-conversion function with a preset. Fusion already uses this pattern: 15 viewer pages share one viewer through `?v=<slug>` presets, and quotation, proforma and challan share `GstInvoiceTool kind=…`.

So each phase builds a few **engines** (pure TypeScript logic, unit-tested, no UI) and publishes many **presets** (registry entries, each with its own URL, title, defaults and SEO content).

```
engine (lib/tools/engines/case.ts)          one tested function
  └─ layout (TextShell)                      one shared page component
       └─ presets (registry + content)       13 indexable tool pages
           camel-case, snake-case, kebab-case, title-case, slug-generator…
```

The engines with the most presets: pixel effects (21 tools), encoders (21), math (21), CSS studio (18), format (17), and finance, date, CSV, random and business calculators (14 each).

## 3. Information architecture

### 3.1 Categories (registry `Category`)

Keep Fusion's 10 categories and add 9. These are also the hub pages and sidebar groups.

| New category id | Label | Hub page | Approx. tools |
| --- | --- | --- | --- |
| `developer` | Developer tools | `/developer-tools` | 95 |
| `text` | Text tools | `/text-tools` | 60 |
| `data` | Data & CSV | `/data-tools` | 45 |
| `calculator` | Calculators | `/calculators` | 85 (+ India extras) |
| `utility` | Everyday utilities (timers, random, QR, barcode) | `/utilities` | 25 |
| `design` | Design & CSS | `/design-tools` | 35 |
| `media` | Audio & video | `/audio-video-tools` | 37 |
| `social` | Social media | `/social-media-tools` | 16 |
| `files` | Files & privacy | `/file-tools` | 20 |

Existing `image`, `security`, `office` and the PDF categories absorb the image, security, business-document and PDF-inspector additions.

### 3.2 Navigation (JellyKit is good here; match it with your own design)

- **Left sidebar on `/tools`** with category counts, Recent and Favorites (both in `localStorage`, never sent anywhere).
- **⌘K / Ctrl+K command palette** for search across 640 tools. Extend `lib/tools/search.ts` with keywords and synonyms ("emi" → EMI calculator, "jwt" → token decoder).
- **Breadcrumbs** on every tool page: Fusion › Developer tools › Regex tester.
- **Star / Save** button on each tool (favourites).
- **Mega menu** (`components/landing/ToolsMenu.tsx`): show top tools per new category, not all 640.
- **Pipelines**: JellyKit has 3. Fusion already has Workflows for PDFs; extend them to images and text later (Phase 7).

### 3.3 URLs and slugs

- Keep `/tools/<slug>`. Use JellyKit's generic slugs where they read naturally (`emi-calculator`, `json-formatter`), but follow Fusion's existing verb-first style for image tools (`compress-image` already exists, so there's no `image-compress`).
- One clash: `blur-image`. Fusion's version blurs selected areas; JellyKit's blurs the whole image. Add "whole image" as a mode of the existing tool, not a new slug.
- Calculators keep their inputs in the URL hash (`#p=500000&r=8.5&n=60`), so a result can be bookmarked or shared and still never reaches the server.

## 4. Page layout

### 4.1 What every tool page has (`ToolLayout`, extended)

```
┌────────────────────────────────────────────────────────────────────┐
│ Breadcrumb: Fusion › Calculators › EMI calculator   ☆ Save  Share  │
│ H1: EMI Calculator: monthly payment and amortisation               │
│ One-line promise                                                   │
│ ┌ Trust strip ───────────────────────────────────────────────────┐ │
│ │ Runs on this device · 0 bytes uploaded · No sign-in · Engine:… │ │
│ └────────────────────────────────────────────────────────────────┘ │
│ ┌ TOOL (one of the 8 layouts below) ─────────────────────────────┐ │
│ │                                                                │ │
│ └────────────────────────────────────────────────────────────────┘ │
│ Quick answer (2 to 3 sentences, written so AI search can quote it) │
│ How to use (steps) · Formula / how it works · Examples             │
│ FAQ (FAQPage schema) · Related tools (6 to 8) · Guides             │
└────────────────────────────────────────────────────────────────────┘
```

JellyKit's "Inspection tag · Verified locally" box is part of its brand. Fusion keeps its own trust strip and wording. Write all descriptions, FAQs and guides fresh; copy the tool list, never their text.

### 4.2 The 8 layout types

| Layout | Tools | Used for | Key elements |
| --- | --- | --- | --- |
| **TextShell** | 145 | Encoders, formatters, case, line tools, extractors, data converters, JWT, URL tools | Input editor (paste / drop file / sample), live output (no Run button for fast transforms), options bar, Copy / Download / Swap (input ⇄ output), error with line and column, character and line counts |
| **FileShell** (existing `ToolRunner`) | 112 | Image effects and conversions, icons, GIF, audio, video, file tools | Dropzone, batch list, options, before/after preview, ZIP download. Add: live preview, "Try sample file" |
| **CalcShell** | 88 | Finance, maths, units, dates, business, network | Labelled number inputs with units (₹, %, years), result cards, formula block, breakdown table (amortisation, schedule), chart, URL-hash sharing, Indian number grouping (lakh / crore) |
| **StudioShell** | 69 | CSS generators, social image maker, mockups, CSV studio, playgrounds, business documents | Split view: controls panel, live canvas or preview, code / export tab (CSS, Tailwind, PNG, PDF) |
| **GeneratorShell** | 35 | Passwords, UUIDs, mock data, lorem, barcodes, textures, gitignore | Options, "Generate" with re-roll, quantity, copy-all, download (TXT / CSV / JSON / PNG), entropy or strength meter where it applies |
| **LiveShell** | 16 | Timers, stopwatch, metronome, tone generators, recorders, webcam, QR scanner, keyboard tester | Big display, start / pause / reset, permission prompt explainer, full-screen mode, keyboard shortcuts |
| **InspectorShell** | 14 | EXIF, PDF structure / fonts / version, HAR analyzer, file inspector | Dropzone, then a report of key-value cards, tables and warnings, plus "fix it" links (EXIF viewer → EXIF remover) |
| **ReferenceShell** | 7 | HTTP status, MIME types, headers, git commands, ASCII table, user agent | Searchable, filterable table, with copy on each row |

Wireframes:

```
TextShell                                   CalcShell
┌ options: [mode ▾] [indent 2 ▾] [x] sort ┐  ┌ inputs ───────────┐┌ results ───────────┐
├ input ──────────────┬ output ───────────┤  │ Loan amount ₹     ││ EMI  ₹10,624 / mo   │
│ {"a":1,"b":[1,2]}   │ {                 │  │ Rate % p.a.       ││ Interest ₹1,37,440  │
│                     │   "a": 1,         │  │ Tenure  [yrs|mo]  ││ Total    ₹6,37,440  │
│ Paste · Drop · Try  │   …               │  │ [Reset] [Share]   │├ chart (pie / bars) ─┤
│ sample              │ Copy  Download  ⇄ │  └───────────────────┘├ amortisation table ─┤
└ Ln 1, Col 12 · 18 chars ────────────────┘                        └ formula ───────────┘

StudioShell                                 FileShell (existing, extended)
┌ controls ─────┬ live preview ──────────┐  ┌ drop files ─────────────────────────┐
│ angle  [===]  │                        │  │ options       │ before │ after     │
│ stops  + ─    │    (gradient / card /  │  │ [effect ▾]    │        │           │
│ type  linear▾ │     social canvas)     │  │ strength [==] │        │           │
├───────────────┴────────────────────────┤  ├ files: a.jpg ✓ b.jpg ✓  [ZIP ↓]     │
│ CSS | Tailwind | PNG   [Copy]          │  └─────────────────────────────────────┘
```

## 5. Technical foundation (Phase 0, required before adding tools)

These are problems in today's code that 486 more tools would make serious.

1. **Load each tool's code only on its own page.** `components/tools/specs.tsx` imports every `*Specs.tsx` file into one `SPECS` map, so every tool page ships every tool's options code. Replace it with a loader per slug:
   ```ts
   // lib/tools/loaders.ts
   export const LOADERS: Record<string, () => Promise<ToolSpec<never>>> = {
     "json-formatter": () => import("@/components/tools/text/format").then(m => m.preset("json-formatter")),
     …
   };
   ```
   `ToolClient` awaits the loader with `next/dynamic` / `React.lazy`. Engines stay in `lib/tools/engines/*` and are imported only by their own shell.
2. **Registry metadata.** Add `layout: "text" | "file" | "calc" | "studio" | "generator" | "live" | "inspector" | "reference"`, `engine`, `preset` (the defaults to pass), `keywords[]`, and `tags` ("india", "popular"). Split the registry per category (`lib/tools/registry/*.ts`), with a slim client index (slug, name, category, icon, keywords) for search and the hub. The full descriptions stay on the server.
3. **Shells:** build the 8 layouts in `components/tools/shells/` on top of the existing `controls.tsx` (`Segmented`, `Slider`, `NumberField`…). Add shared parts: `CodeEditor` (a lightweight textarea with line numbers; CodeMirror 6 only for the playgrounds), `CopyButton`, `OutputPane`, `ResultCard`, `BreakdownTable`, `MiniChart` (plain SVG; no chart library for simple pie / bar / line), `SampleButton`, `HashState` (URL-hash sync).
4. **SEO at scale.** `lib/seo/content/*` today holds hand-written `ToolSeo` per tool. Add a `formula`, `examples` and `faq` field. Keep `isIndexable()` false until a tool has real content, so no thin pages are indexed. Generate `opengraph-image` per category template. Add `SoftwareApplication` + `FAQPage` JSON-LD. 640 URLs still fit in one sitemap (limit 50,000).
5. **Tests.** Every engine gets golden-value tests in `client/tests/engines/*.test.mts`: EMI against a bank's published table, SHA-256 / Base32 / TOTP against RFC vectors, case conversion edge cases, CSV quoting, timezone DST transitions.
6. **Performance budget.** A text or calculator tool page should load under 80 KB of JavaScript (gzip). Heavy libraries (Prettier, Faker, SVGO, video and audio engines) load only after the user acts.
7. **Hub pages** for the 9 new categories, the same pattern as `app/image-tools/page.tsx`.

Effort: **1.5 to 2 weeks.** Done when one tool of each layout type is live, the bundle-size check passes, and `/tools` has the sidebar and ⌘K search.

### Phase 0 status (built on `feat/tools-phase-0`)

| Item | What was built |
| --- | --- |
| Per-tool loading | `ToolClient` picks one of: custom tool, widget module (`components/tools/widgets/*`), or spec module, each a separate `next/dynamic` chunk. `specModules.ts` says which module serves each slug; `loadSpec.ts` loads it for the homepage drop flow; `allSpecs.ts` (every spec) is only for Workflows. |
| Registry | `layout` and `keywords` on `ToolDef`; categories `developer`, `calculator`, `utility`, `design`. Search matches keywords. The registry is not split yet (it is already in the shared bundle through ⌘K); do that when it grows. |
| Shells | `shells/`: `TextShell`, `CalcShell`, `GeneratorShell`, `LiveShell`, `InspectorShell`, `ReferenceShell`, `StudioShell` (`FileShell` is the existing `ToolRunner`), with shared parts in `parts.tsx` (copy, download, result cards, table with CSV, donut, stacked bars) and `hashState.ts` (URL-hash state). |
| Engines | `lib/tools/engines/`: `json`, `finance`, `random`, `gradient`; `lib/image/effects.ts`; data in `lib/tools/data/httpStatus.ts`. |
| Pilots (one per layout) | file: Black and white image · text: JSON formatter · calc: EMI calculator · generator: Password generator · live: Stopwatch · inspector: EXIF viewer · reference: HTTP status codes · studio: CSS gradient generator. |
| Navigation | Star button on every tool page; ⌘K shows Starred, Recent, then Suggested; `/tools` shows "Starred and recent". Stored in this browser only (`lib/tools/prefs.ts`). |
| Hubs and SEO | `/developer-tools`, `/calculators`, `/utilities`, `/design-tools`. A hub is `noindex` and left out of the sitemap until it has `MIN_INDEXABLE_TOOLS` (3) ready tools (`lib/seo/clusterTools.ts`). |
| Tests | `tests/engines.test.mts` (engine golden values) and `tests/specs.test.mts` (every ready tool has exactly one thing to run; indexes match the modules). |
| Budget | `npm run check:bundle` after `next build`. `/tools/[slug]` first load went from **450 kB to 171 kB** gzip. A new-layout tool adds 13 to 16 kB on its own page. About 105 kB of every page is the Next/React base, so the "80 KB per tool page" target above is met only if read as JS beyond that base. |

Still open: `textSpecs`, `docSpecs` and `photoSpecs` are about 200 kB each and load whole for any of their tools. Split them per tool, or move their heavy libraries behind a run-time `import()`, before Phase 4.

### Phase 1 status (done, 2026-12-09)

All 104 Phase 1 tools are live: 103 new pages plus five new presets on the existing JSON formatter module. The site now has 267 ready tools.

| Part | Where |
| --- | --- |
| Engines (pure, tested) | `lib/tools/engines/`: case, count, encode, extract, lines, unicodeStyle, diff, markdown, format, regex, textMisc |
| Widget modules (one chunk each) | `components/tools/widgets/`: case, count, encode, extract, lines, style, diff, format, markdown, regex, plus json and random extended |
| Shell additions | TextShell: async transforms, `view`, `report`, `loading`, `runEmpty`, `initial` (from the URL hash). GeneratorShell: `prose`, `separator`. A two-input DiffShell lives in `diffTools.tsx` |
| Registry and SEO | New `text` category and `/text-tools` hub. Content in `lib/seo/content/textTools.ts` and `devTools.ts`. Both hubs are split into sections (a section can now be `category` + `slugs`) |
| Tests | `tests/textEngines.test.mts`. `seo.test.mts` now also checks that a category split into sections still lists every one of its tools |

Decisions:

- Heavy libraries load on first use only: Prettier and its plugins, sql-formatter, yaml, fast-xml-parser and turndown. gpt-tokenizer (1.1 MB) loads only when "Exact GPT count" is turned on.
- Regex patterns run in a Web Worker with a one-second limit. A new run stops the one before it, so a runaway pattern can't freeze the page or delay the next pattern.
- The token counter takes prices from the user, never hardcoded ones.
- The diff view falls back to inline below 640 px.

Measured: tool page first load 182.9 kB gzipped (171 before Phase 1, budget 200). QA in a real browser covered: word counter, the regex tester (matches, groups, the runaway `(a+)+$` stopped after one second, library "Test it" deep link), 10 formatters and converters with their examples, all four diff tools, the Markdown preview sandbox (raw `<script>` escaped), the Base64 PNG round trip with preview, lorem ipsum, fancy text, both hubs, and no horizontal overflow at 390 px.

Still open (do before Phase 2 adds about 90 more tools):

- **The registry is in every page's client bundle.** Phase 1's 103 entries added about 8 kB gzipped to every page, and the 41 new icons about 3 kB. At this rate the remaining phases would add about 35 kB everywhere. Split the registry into a small client index (slug, name, category, icon and search words) and keep the descriptions and layout data server-side.

### Phase 2 status (shipped in fe4cfb2, 2026-12-09)

All 104 Phase 2 tools plus 9 India extras are built. `emi-calculator`, `password-generator` and `stopwatch` already existed, so 110 pages are new.

| Part | Where |
| --- | --- |
| Engines (pure, tested) | `lib/tools/engines/`: expr (safe expression parser), math, tax, date, cron, units, barcode, words; finance and random extended |
| Widget modules | `components/tools/widgets/`: math, tax, business, life, date, unit, barcode, qrScan, plus finance, random and timer extended; shared helpers in `calcKit.tsx` |
| Registry split | Categories moved to `lib/tools/categories.ts`, and the command palette loads on first open (`PaletteHost.tsx`), so the full registry is no longer in every page's bundle |
| SEO | `lib/seo/content/calculators.ts` and `everyday.ts`. The calculators and utilities hubs have 5 sections each; developer and design hubs gained sections |
| Tests | `tests/calcEngines.test.mts` |

India figures used (checked against official sources): new regime slabs 0/4/8/12/16/20/24 lakh, rebate up to ₹12 lakh with marginal relief, standard deduction ₹75,000; old regime 5/20/30% with age-based exemptions; surcharge 10/15/25/37% and 4% cess; GST rates 0/0.25/3/5/18/40 from 22 Sep 2025; HRA 50% in 8 cities from 2026-27; PPF 7.1%; gratuity 15/26 with ₹20 lakh tax-free; TDS under the new section 393 with old section numbers kept as labels. These need a review every Budget.

Measured: tool page first load 163.6 kB (182.9 after Phase 1, budget 200). 260 tests pass, and all 377 tool pages and the 4 hubs return 200 on a production build.

Bugs found in QA and fixed: `√16` was read as the name `sqrt16`; the unit converter made plurals like "square yard (gaj)s"; several worked examples in the copy were wrong (RD maturity, working days per year).

### Phase 3 status (shipped, 2026-12-09)

78 new tool pages: the data and developer workbench. Skipped `http-status` (exists) and `json-studio` (`json-formatter` covers it). `http-client` was deferred here and built on 2026-12-11 (see below).

- New category `data` ("Data & CSV"), listed on the developer-tools hub (CSV studio + conversions sections). Developer hub gained four sections; design hub gained "Share images and playgrounds".
- Engines (tested in `tests/devEngines.test.mts`): `csv`, `dataConvert`, `crypto`, `web`, `network`, `devgen`, `http`, `mock`, `userAgent`, `har`, `highlight`; data files for MIME types, HTTP headers, git commands.
- Widget modules: `csvTools`, `dataTools`, `devgenTools`, `cryptoTools`, `webTools`, `networkTools`, `httpTools`, `mockTools`, `deviceTools`, `harTools`, `playgroundTools`, `seoPreviewTools`, and four new references in `referenceTools`. New shell: `BuilderShell` (form → generated file).
- Decisions: CSV runs on the main thread (25 MB cap), not a worker; playgrounds use plain textareas (no CodeMirror) in a sandboxed `srcdoc` iframe (`allow-scripts allow-modals`, no `allow-same-origin`) with its own CSP, so fetch, eval and the parent page are blocked; mock data uses its own seeded generator, not faker.
- Bundle: new tools reuse already-imported lucide icons, and keywords were trimmed, to keep `/tools` (198.5 kB of 200) and `/` (217.8 kB of 220) under budget. Little headroom is left: the next phase needs the registry's search fields moved out of the client bundle or a budget decision.

### Phase 4 status (shipped, 2026-12-09)

76 new image tool pages. Skipped `exif-viewer`, `grayscale-image` and `blur-image` (they already exist). All are in the `image` category; the image-tools hub is now eight sections covering all 101 image tools.

- Engines (tested in `tests/imageTools.test.mts`): `lib/image/effects.ts` gained the pure pixel filters (sepia, duotone, posterize, threshold, emboss, edges, sketch, pixelate, vignette, grain, gamma, hue shift, colour-vision simulation, k-means palette, ASCII); new `metadata.ts` (lossless JPEG/PNG/WebP metadata stripping, keeps ICC and orientation), `ico.ts` (ICO writer, favicon and app-icon sizes) and `keying.ts` (green screen, signature lifting).
- Spec modules: `effectSpecs` (21 new), new `transformSpecs` (converters, optimise, geometry, borders, metadata, keying) and `composeSpecs` (palettes, split/stitch, sprite sheets, GIF make/extract with `gifenc` / `gifuct-js`, favicons, compare, ASCII).
- Widget modules: `imageStudioTools` (screenshot studio, mockups, window frames, meme, caption, text), `textureTools` (placeholder, background, mesh gradient, pattern, noise, text favicon), `webcamTools`, `imageCalcTools`; `exifTools` gained `image-dimensions` and `image-metadata`.
- Bundle: search keywords moved into a lazily loaded `lib/tools/keywords.ts` (`loadKeywords()`), freeing about 5.7 kB. After Phase 4: `/tools` 196.6 kB of 200, `/` 215.9 kB of 220.

### Phase 5 status (shipped, 2026-12-10)

42 new design and social tool pages. Skipped `css-pattern-generator` (the existing `pattern-generator` covers it); `gradient-generator` already existed. The design-tools hub is now seven sections covering all 46 design tools; the text hub gained a "Social media posts" section for the five social text tools.

- Bundle first: tool descriptions left `ToolDef` and the registry and now live in `lib/tools/descriptions.ts` (`toolDescription(slug)`), loaded lazily with the keywords. `/tools` went from 196.6 to 182.4 kB before Phase 5 was added.
- Engines (tested in `tests/designTools.test.mts`): `color.ts` (parsing of every CSS colour syntax, OKLCH, WCAG contrast and nearest passing colour, Tailwind-style shade scales, harmonies), `cssgen.ts` (shadows, radius, glass, soft UI, neo-brutalism, buttons, blobs, grain, CSS grid), `fluid.ts` (clamp(), viewport units, type scales, golden ratio), `social.ts` (per-platform character counting incl. X weighting, thread splitting, line breaks, captions, hashtags), `svg.ts` (inspector) and `fontInfo.ts` (sfnt/TTC/WOFF table reader; WOFF2 detected but not parsed).
- Widget modules: `color`, `cssstudio`, `designcalc`, `social` (canvas editor with platform presets and safe-area guides), `socialtext`, `svg`, `font`.
- SVGO 4 (`svgo/browser`, ~805 kB) loads only when the optimizer runs. User fonts load with `new FontFace(name, ArrayBuffer)`, which works under the `font-src 'self' data:` CSP; no Google Fonts.
- After Phase 5: `/tools/[slug]` 166.1 kB, `/tools` 183.4 kB of 200, `/` 202.7 kB of 220.

### Phase 6 status (built, 2026-12-10)

37 new audio and video tool pages in a new `media` category ("Audio & video", short label "Audio/video" so it fits the nav rail) with its own hub at `/audio-video-tools` (six sections, four FAQs).

- No ffmpeg.wasm. Video runs on WebCodecs through `mediabunny` (demux, decode, encode and mux for MP4, MOV, WebM and MKV, loaded only on the video pages); MP3 export uses `@mediabunny/mp3-encoder` (LAME in a `blob:` worker). Without WebCodecs the video tools show a "needs a newer browser" note.
- Engines (tested in `tests/mediaTools.test.mts`): `engines/audio.ts` (PCM in Float32Array: WAV read and write, BS.1770 loudness, peak, RMS, fades, gain, normalize, silence detection and removal, channel operations, resampling, WSOLA tempo, pitch shift, FFT, spectrogram, YIN pitch and note names) and `engines/tone.ts` (waveforms, white, pink and brown noise, sweeps, binaural beats, DTMF, metronome clicks).
- `lib/media/`: `audioIo.ts` (decode any audio, encode WAV or MP3, Web Audio player, file probe) and `video.ts` (probe, conversion with trim, crop, resize, rotate and bitrate, time-stretched speed changes, frames at timestamps).
- Widget modules: `audio` (eleven edit tools on one studio, plus inspector, waveform image, spectrogram, joiner), `video` (eight convert tools on one studio, plus inspector, frames, contact sheet, GIF, extract audio), `tone` and `recorder` (screen, webcam and voice through MediaRecorder, MP4 preferred).
- Security headers: CSP gains `media-src 'self' blob: data:` so the players can play local files, and Permissions-Policy now allows `camera`, `microphone` and `display-capture` for the site itself (`microphone=()` used to block it).
- Checked in headless Chromium: trim to MP3, tempo, speed, pitch, silence removal, normalize, joiner, inspectors (readings match ffmpeg), spectrogram, waveform, tone MP3, metronome, video trim, compress, speed (2× on a 4 s clip gives 2.04 s), mute, convert, crop (9:16 gives 202 × 360), GIF, frames, contact sheet and extract audio. Recorders were only loaded, not run: headless has no camera or screen.
- After Phase 6: `/tools/[slug]` 168.7 kB, `/tools` 186.3 kB of 200, `/` 205.6 kB of 220.

### Phase 7 status (built, 2026-12-11)

All 37 Phase 7 pages are built. No new category: they fill existing ones and hub sections.

- Business documents (category `edit`, PDF hub): `bill-generator`, `purchase-order` and `credit-note` are new kinds of the GST invoice tool (`gst.ts` `DOC_KINDS`: their own numbering, party label and extra fields such as payment terms, ship-to, against-invoice and reason). `packing-slip`, `expense-report` and `invoice-hours` are a new `bizdocs` widget module drawing A4 PDFs with `lib/tools/bizPdf.ts` (table header repeated on each page, page numbers); sums live in `engines/bizdoc.ts` (expense totals with advance and company-paid items, timesheet hours with overnight shifts, breaks and rounding, packing back-orders and weight). The sender's details are remembered in `localStorage`.
- Career (category `text`, new text-hub section): `resume-bullet-scorer` and `cover-letter-word-audit`, TextShell presets on `engines/career.ts` (weighted checks, Flesch reading ease, clichés and hedges).
- Files (category `utility`, new utilities section "Files and folders"): hex viewer, file inspector, ZIP maker (fflate, already-compressed formats stored), type detector, size analyzer, duplicate finder (same-size files hashed with SHA-256, 64 KB first), file compare and folder inspector. Folders come from a folder picker or from drag and drop (`webkitGetAsEntry`, walked recursively). Engine: `engines/files.ts` (80+ signatures, ZIP flavours, text sniffing, entropy, byte search, compare, summaries).
- Encryption (category `utility`, new section "Encrypt and decrypt"): `encrypt-text`, `decrypt-text`, `encrypt-file`, `decrypt-file` on `engines/vault.ts`. AES-256-GCM, PBKDF2-SHA-256 with 600,000 rounds (2 million for "Stronger"), the 37-byte header as additional data, the file name sealed inside. Containers are `.fov` files and `fov1:` text.
- PDF inspectors (category `optimize`, new `pdfinspect` widget module on `InspectorShell`): size breakdown, structure, page counter (many files), page sizes, version (PDF/A, PDF/X, encryption, linearized), fonts, colour spaces and word count. Engine: `processors/pdfInspect.ts`.
- PDF extras (spec module `pdf7`): odd/even pages, duplicate pages, change password, add date, margins (with a binding gutter), text to PDF, PDF to WebP and page screenshot; `pdf-presentation` is a custom full-screen presenter on pdf.js.
- Deferred: extending Workflows to image and text steps. It needs a step model for non-PDF files and is a project of its own.
- Checked in headless Chromium: every inspector on a 3-page test PDF (page sizes, RGB plus CMYK, fonts, 33 words), hex view and search, type mismatch, file compare (first difference at byte 19), duplicates, ZIP, folder report, text and file encryption round trips (wrong password refused, decrypted file byte-identical), odd/even, duplicate, margins, date, WebP, screenshot, text to PDF (warns about characters the fonts can't draw), change password (old password refused, new one opens), timesheet invoice, expense report, packing slip and purchase order PDFs (totals read back from the PDF text), both career checkers and the presenter.
- After Phase 7: `/tools/[slug]` 170.4 kB, `/tools` 189.5 kB of 200, `/` 208.7 kB of 220.

### HTTP client (built, 2026-12-11)

`/tools/http-client` sends requests to any API and shows the status, time, size, headers and body (pretty JSON, image preview, save body), with query, header, body (JSON, text, form, multipart, file) and auth (bearer, basic, API key) editors, paste-a-cURL, code for 10 languages and a history on the device.

- No server proxy: requests go from the visitor's browser, so the site can't be used to attack other servers.
- Only `public/http-frame.html` may reach other sites. It has its own CSP (`connect-src http: https:`, `script-src 'self'`, `sandbox allow-scripts`, `frame-ancestors 'self'`); every other page keeps `connect-src 'self'`, and the site-wide headers skip the frame so the two policies don't stack. The frame is an opaque origin (no access to the site's cookies or storage), sends with `credentials: "omit"`, and only answers its parent on this site.
- Limits explained in the tool: APIs must allow CORS, browsers hide unexposed response headers and block localhost and plain `http://` from https pages; "Copy as cURL" is offered for those.
- Tokens, passwords, API keys and secret-looking headers and query values are removed before a request is saved to history.
- Engine `engines/httpClient.ts`, tests in `tests/httpClient.test.mts`. Checked in headless Chromium: GET JSON (200), POST JSON (201), image preview, a site without CORS (explained), the main page still can't reach other sites, and a bearer token isn't stored.

## 6. Phases

Effort assumes one developer working with Claude Code, with tool pages built per engine. Each phase ships to production as it finishes: tools go live as soon as they're built, and become indexable once their content is written.

### Phase 1: Text & developer basics (104 tools, 12 engines, 2 weeks)

Cheapest per tool and high search volume. All TextShell.

| Engine | Tools | Notes / libraries |
| --- | --- | --- |
| encode | 21 | Base64, URL, HTML entities, hex, binary, ASCII, octal, Unicode, code points, Base32, ROT13, Morse, number bases, JSON escape. No libraries needed |
| format | 17 | JSON, XML, YAML, SQL, HTML, CSS, GraphQL, Markdown: format, validate, minify. `sql-formatter`, `js-yaml`, `fast-xml-parser`; Prettier standalone loaded only for HTML / CSS / GraphQL / Markdown |
| line | 14 | Sort, dedupe, reverse, shuffle, trim, find & replace (with regex), strip HTML, smart quotes, prompt cleaner |
| case | 13 | camel, Pascal, snake, kebab, CONSTANT, dot, path, lower, UPPER, Title, Sentence, slug |
| count | 10 | Word, character, sentence, paragraph, line, reading time, duplicate words, repeated phrases, AI token counter (`gpt-tokenizer`, labelled as an estimate) |
| unicode-style | 9 | Fancy, bold, italic, cursive, strikethrough, upside-down, small caps, bubble text, back to plain |
| extract | 8 | URLs, emails, phone numbers (India +91 aware), numbers, hashtags, mentions, Markdown links, regex matches |
| diff | 4 | Text, Markdown, JSON (key-order aware) diff. `diff` (jsdiff) |
| markdown | 3 | Markdown ⇄ HTML (`marked` already installed, `turndown`), Markdown TOC |
| regex | 3 | Regex tester with groups and replace, pattern library, regex splitter |
| lorem, text-redactor | 2 | Text redactor reuses `lib/tools/pii.ts` |

### Phase 2: Calculators & everyday utilities (104 tools, 10 engines, 2 weeks)

Calculators bring a lot of Indian search traffic. Ship **India extras** in this phase too (not on JellyKit): GST calculator, income tax (old vs new regime), HRA, PPF, FD, RD, gratuity, TDS, lakh / crore converter. That's about 10 more tools on the finance engine.

| Engine | Tools | Notes |
| --- | --- | --- |
| math | 21 | Percentage, ratio, average, weighted average, prime, GCD/LCM, quadratic, fractions, scientific calculator, Roman numerals, number to words (Indian and international), statistics, standard deviation, percentiles |
| finance | 14 | EMI, loan, mortgage, SIP, compound / simple interest, CAGR, inflation, ROI, salary, freelance rate, VAT, savings goal, rule of 72. Amortisation table and chart |
| business-calc | 14 | Margin, markup, break-even, revenue, commission, ROAS, CTR, CPM, CPC, conversion rate, discount, tip, split bill, unit price |
| date | 14 | Date difference, add days, working days (with an Indian holiday list), timezone, world clock, week number, ISO 8601, Unix timestamp, cron builder (`cronstrue`) |
| random | 14 | Passwords, passphrases, PINs, UUIDs, nanoid, random strings / hex / Base64 / secrets (`crypto.getRandomValues`), random number, colour, name, picker, dice |
| unit | 10 | One unit table: length, weight, temperature, speed, area, volume, bytes, px ⇄ rem |
| life-calc | 9 | BMI, calories, age, pace, fuel cost, electricity bill, screen resolution, aspect ratio, DPI |
| timer | 4 | Stopwatch, timer, countdown, Pomodoro (LiveShell, Wake Lock API, notification sound) |
| barcode | 3 | Code 128, EAN, UPC (`jsbarcode`, SVG and PNG export) |
| qr-scan | 1 | Camera QR scanner (`jsQR` is already installed) |

### Phase 3: Data & developer workbench (81 tools, 13 engines, 2.5 to 3 weeks)

| Engine | Tools | Notes |
| --- | --- | --- |
| csv | 14 | One CSV Studio (StudioShell): profile, clean, dedupe, missing values, split / merge columns, sort / filter, validate, chart, delimiter converter, TSV ⇄ CSV. `papaparse`, run in a Web Worker for big files. The 14 presets open the studio on a different tab |
| data-convert | 14 | CSV ⇄ JSON, YAML ⇄ JSON, TOML ⇄ JSON (`smol-toml`), JSON → TypeScript, JSON Schema, JSONPath (`jsonpath-plus`), CSV / JSON → SQL INSERT, SQL IN clause, Markdown tables, SVG → JSX |
| devgen | 9 | .gitignore, conventional commits, branch names, semver calculator / parser, robots.txt, JSON-LD schema, .env validator, chmod |
| crypto | 8 | Hashes (WebCrypto + MD5), JWT decode / inspect / sign, TOTP (`otpauth`), key pair / SSH / RSA keys (WebCrypto + `node-forge`, already installed) |
| web | 7 | URL parser, URL / UTM cleaner, UTM builder, query string builder / parser, GitHub URL parser |
| reference | 7 | HTTP status codes, MIME types, headers, git commands, ASCII table, user agent, browser info |
| http | 6 | cURL ⇄ fetch / axios / HTTPie converters, HTTP client (see risks: CORS) |
| network | 5 | Subnet / CIDR / IP range / IPv6 / IP converter (`ipaddr.js`) |
| playground | 3 | HTML / CSS / JS playground (CodeMirror 6, sandboxed iframe; see risks) |
| seo-preview | 3 | Meta tag / OG previewer, OG image maker, code to image |
| mock | 3 | Mock data / CSV / JSON (`@faker-js/faker` loaded on demand; Indian names and locales) |
| har, keyboard | 2 | HAR analyzer (Worker), keyboard tester |

### Phase 4: Image expansion (79 tools, 15 engines, 2.5 to 3 weeks)

Builds on `lib/image/*` (pixels, canvas, encode, matte), which already exists.

| Engine | Tools | Notes |
| --- | --- | --- |
| pixel-effects | 21 | Effects pipeline added to `lib/image/pixels.ts`: filters, duotone, posterize, threshold, emboss, edges, sketch, halftone, pixel art, colourise, vignette, grain, sharpen, gamma, hue, solarize, sepia, grayscale, invert, whole-image blur (as a mode of `blur-image`). Live preview, batch, ZIP |
| transform / convert presets | 18 | Batch rotate / crop / flip, circle crop, rounded corners, borders, WebP / AVIF / BMP / GIF / SVG conversion pages, image → Base64, one-click optimizer |
| frames | 6 | Screenshot studio, browser / macOS / Windows / phone / laptop mockups (StudioShell; draw your own frame artwork, don't copy JellyKit's) |
| exif | 5 | EXIF viewer (map preview off by default), metadata remover that strips JPEG APP1 / PNG chunks **without re-encoding** (`exifr` for reading) |
| texture | 5 | Placeholder images, backgrounds, mesh gradients, patterns, noise |
| compose, icon, colour, gif | 15 | Split / stitch / sprite sheet; favicon / ICO / app icon sets; colour extractor / palette / colour-blindness preview; GIF maker and frame extractor (`gifenc`, `gifuct-js`) |
| text-on-image, matte, misc | 8 | Meme, caption, text on image; green screen; signature extractor (reuses `matte.ts`); image compare slider; ASCII art; webcam photo; WebP / AVIF bandwidth calculator |

### Phase 5: Design & social (44 tools, 6 engines, 1.5 to 2 weeks)

| Engine | Tools | Notes |
| --- | --- | --- |
| css-studio | 18 | Gradient, box / text shadow, border radius, glassmorphism, neumorphism, neo-brutalism, buttons, blobs, noise, CSS patterns, grid builder, clamp(), type scale, fluid font, viewport, golden ratio. Every one outputs CSS + Tailwind |
| social-canvas | 11 | One canvas editor with platform presets: Instagram post / story, X post / header, LinkedIn post / banner, YouTube thumbnail / banner, profile picture, resize for any platform. Safe-zone overlays |
| colour-tools | 5 | Palette generator, colour converter / picker, contrast checker, WCAG matrix, Tailwind shades |
| social-text | 5 | Character counter per platform, caption / line-break formatter, hashtag formatter, thread splitter |
| svg, font | 5 | SVG viewer / inspector / optimizer (`svgo` browser build, loaded on demand); font preview and font pairing (`opentype.js`) |

### Phase 6: Audio & video (37 tools, 4 engines, 3 weeks)

The hardest phase. Do it after the cheap tools have built up traffic.

| Engine | Tools | Notes |
| --- | --- | --- |
| audio | 15 | Web Audio API + `OfflineAudioContext`: trim, volume, fade, speed, tempo and pitch (`soundtouchjs`), reverse, normalise, remove silence, stereo ⇄ mono, join, convert to WAV, waveform, spectrogram, inspector. MP3 output via `@breezystack/lamejs` |
| video | 13 | **WebCodecs + `mediabunny`** first (fast, small): trim, crop, resize, rotate, speed, mute, extract audio, convert WebM ⇄ MP4, frames, thumbnails, metadata, video → GIF. `@ffmpeg/ffmpeg` (single-thread core, about 30 MB, downloaded only when needed) as a fallback for browsers or codecs WebCodecs can't handle |
| tone | 6 | Tone, noise (white / pink / brown), frequency sweep, binaural beats, DTMF, metronome |
| recorder | 3 | Screen, webcam and voice recorders (`MediaRecorder`; nothing uploaded) |

### Phase 7: Files, privacy, business documents, PDF extras (37 tools, 6 engines, 1.5 to 2 weeks)

| Engine | Tools | Notes |
| --- | --- | --- |
| pdf-presets | 9 | PDF → WebP, odd / even pages, duplicate pages, change password, add date, add margins, text → PDF, presentation mode, PDF screenshot. All use existing processors |
| pdf-inspect | 8 | Size analyzer, structure, page counter, page sizes, version, fonts, colour spaces, word counter. Extends `processors/inspect.ts` |
| file | 8 | File inspector / type detector / hex viewer, duplicate file finder and folder overview (folder drop, SHA-256 in a Worker), file compare, file size analyzer, ZIP creator (`fflate`, already installed) |
| biz-doc | 6 | Bill, purchase order, credit note, packing slip, expense report, timesheet → invoice. New `kind`s on `GstInvoiceTool` |
| vault | 4 | Encrypt / decrypt files and text: AES-256-GCM + PBKDF2 (WebCrypto), with a documented file format |
| career | 2 | Resume bullet scorer, cover letter audit (rule-based; optional AI rewrite through the existing Groq route) |

This phase also extends **Workflows** to image and text steps (JellyKit's "Pipelines").

## 7. Timeline

| Phase | Scope | Tools | Weeks | Cumulative tools in Fusion |
| --- | --- | --- | --- | --- |
| 0 | Foundation: lazy loading, registry, 8 layouts, navigation, ⌘K search, hubs | 8 pilots | 1.5–2 | 163 |
| 1 | Text & developer basics | 104 | 2 | ~260 |
| 2 | Calculators & utilities (+ ~10 India extras) | 104 (+10) | 2 | ~375 |
| 3 | Data & developer workbench | 81 | 2.5–3 | ~455 |
| 4 | Image expansion | 79 | 2.5–3 | ~535 |
| 5 | Design & social | 44 | 1.5–2 | ~580 |
| 6 | Audio & video | 37 | 3 | ~615 |
| 7 | Files, privacy, business documents, PDF extras | 37 | 1.5–2 | **~650** |
| | **Total** | **486 (+10)** | **16.5–19 weeks (about 4 to 4.5 months)** | |

**SEO content is the bottleneck, not the code.** About 500 pages each need a quick answer, steps, FAQ and related tools. Plan to write it alongside each phase (Claude drafts, a person reviews), and keep a page `noindex` until its content is checked.

Order rationale: Phases 1 and 2 give the most tools and search traffic for the least risk. Phase 3 serves your developer audience. Phase 4 deepens a category you already rank in. Media comes late because it costs the most and has the most browser differences.

## 8. Definition of done (every tool)

- Engine has unit tests; the tool works offline after the first load.
- Works at 360 px wide, by keyboard, with visible focus and labelled inputs.
- Sample input or sample file, a clear empty state, and error messages that say how to fix the problem.
- Trust strip states where it runs. Nothing leaves the device unless the page says so before the action.
- Copy / download names follow Fusion's existing pattern (`derived()` / `stem()` in `lib/tools/files.ts`).
- SEO content written, `related` links set, hub page and sitemap updated, OG image renders.
- JS budget met (text / calculator pages under 80 KB gzip before user action).

## 9. Risks and decisions

| Risk | Plan |
| --- | --- |
| **Bundle size** grows with every tool | Phase 0 loaders per slug; CI check on route chunk sizes |
| **Thin or duplicate content** across 13 case-converter pages | Each page gets distinct examples and use cases; weak presets become `noindex` modes on one page |
| **JS playground** runs user code | Sandboxed iframe (`sandbox="allow-scripts"`, no `allow-same-origin`). The site CSP has no `unsafe-eval` in production and a `srcdoc` iframe inherits it, so either serve the playground from a separate sandbox origin or give that route its own CSP |
| **HTTP client** hits CORS for most APIs | Ship browser-only with a clear CORS explanation. A server proxy would need the `netGuard.ts` SSRF guard, rate limits and a privacy notice, so leave it out of v1 |
| **Video in Safari** (WebCodecs gaps, memory) | Feature-detect, fall back to ffmpeg.wasm, set file-size limits per device, and say so on the page |
| **Low-value tools** (dice, binaural beats, DTMF, upside-down text) | Building them is cheap on shared engines; put them at the end of each phase and drop any that don't fit the Fusion Office brand |
| **Copying** | Copy the tool list, never JellyKit's text, frame artwork, "inspection tag" design or branding |
| **Mobile app** (`mobile/`) | Expose new categories in the app's tool list once Phase 0 is done; text and calculator tools work in the WebView as they are |

## 10. Later ideas (not in scope)

- Hindi UI (JellyKit offers Hindi, Arabic and Traditional Chinese).
- An MCP endpoint and `llms.txt` listing Fusion tools, so AI agents can call them (JellyKit has `/api/mcp`).
- Tool request form feeding a public "coming soon" list (`app/coming-soon` already exists).
