# SEO plan: every tool page

Goal: every tool page answers the questions people search for, says honestly
what it can't do, and is found by the words people use. Work is split into
phases by category, highest search value first. One phase per session.

## How it's built

- **Page content** lives in `client/src/lib/seo/content/*.ts` (one `ToolSeo` per tool:
  title, description, search intent, steps, features, uses, limits, FAQ, related tools).
- **Extra FAQs and limits** written after a tool's first pass go in
  `client/src/lib/seo/content/extras/<phase>.ts` and are merged in by `toolContent.ts`.
  Add a new file per phase and spread it into `EXTRAS`.
- **Site search keywords** are in `client/src/lib/tools/keywords.ts`.
- **Format landing pages** (one page per conversion people search for, such as
  "mkv to mp4") are generated from a list, like `client/src/lib/media/videoPairs.ts`.
- Tests (`client/tests/seo.test.mts`) check: content for every tool, unique titles and
  descriptions, sensible lengths, real related tools, hub listings, and no question or
  limit repeated on a page.

### Writing rules

- Each answer is about that tool's own behaviour: what it does, where it runs, its real
  limits. No boilerplate repeated across pages.
- Check facts in the code before stating them (size limits, formats, where it runs).
  Server uploads: up to 200 MB. AI tools: up to 500 pages or 400,000 characters.
- Questions are the ones people actually search ("How do I…", "Why does my…", "Is it…").
- Never claim "not uploaded" for a tool that can send files to the server.

## Status (audit of live tool pages)

| | Before (668 pages) | After phase A | After phase B (673 pages) | After phase C (687 pages) | After phase D | After phase E | After phase F |
|---|---|---|---|---|---|---|---|
| No FAQ | 467 | 347 | 256 | 223 | 97 | 11 | 0 |
| No limits | 417 | 371 | 299 | 278 | 169 | 87 | 0 |
| No search keywords | 155 | 23 | 0 | 0 | 0 | 0 | 0 |

## Phases

### Done
- **Video** (commit 43112a2): 17 conversion pages, MP4/MKV/M3U8 player pages, FAQs on the converter and player.
- **Phase A: PDF, Office, viewers, security, AI (155 tools).** Every tool now has an FAQ,
  limits and keywords (`extras/pdfCore.ts`).
- **Phase B: images (106 tools).** Every image tool now has an FAQ and limits
  (`extras/images.ts`), and keywords for the 23 that had none. Most format pairs already
  existed (jpg-to-webp, avif-to-jpg, svg-to-png, image-to-ico…); added the five missing ones:
  heic-to-png, tiff-to-png, bmp-to-jpg, gif-to-jpg and jfif-to-jpg, all in the image hub.
- **Phase C: audio and video (72 tools).** Every audio and video tool now has an FAQ and
  limits (`extras/media.ts`). 14 audio format pages (`lib/media/audioPairs.ts`,
  `content/audioPages.ts`): WAV, M4A, FLAC, OGG, AAC and Opus to MP3; MP3, M4A, FLAC and OGG
  to WAV (the audio converter, preset); MP4, MOV, WebM and any video to MP3 (Extract audio).
  The converter only writes MP3 and WAV, so there are no "to M4A/OGG/FLAC" pages.
- **Phase D: developer and data tools (142 tools).** Every one now has an FAQ and limits
  (`extras/developer.ts`). Facts checked against the engines: SQL dialects, cURL targets,
  URL decoding of +, JSON-to-CSV arrays, chmod special bits.
- **Phase E: text and design tools (100 tools).** Every one now has an FAQ and limits
  (`extras/textDesign.ts`). Social image sizes and character limits checked against the
  presets in the code; word counting follows Unicode rules (well-known is two words).
- **Phase F: utilities and calculators (112 tools).** FAQs for the 11 file and encryption
  tools that had none, and limits for 92 (`extras/utility.ts`): the assumptions behind each
  calculator (steady rates, bank rounding, flat commission, ISO weeks, standard unit
  definitions). Every live tool page now has an FAQ, limits and keywords.


### Phase G: guides and Search Console
- 596 tools have no guide. Write how-to guides for the 20–30 tools with the most
  impressions in Search Console (not for every tool).
- Submit the sitemap after each phase is deployed; after a month, review queries that
  rank 8–20 and improve those pages' titles, descriptions and FAQs.
