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

| | Before (668 pages) | After phase A | After phase B (673 pages) |
|---|---|---|---|
| No FAQ | 467 | 347 | 256 |
| No limits | 417 | 371 | 299 |
| No search keywords | 155 | 23 | 0 |
| Under 120 words | 453 | 393 | 355 |

## Phases

### Done
- **Video** (commit 43112a2): 17 conversion pages, MP4/MKV/M3U8 player pages, FAQs on the converter and player.
- **Phase A: PDF, Office, viewers, security, AI (155 tools).** Every tool now has an FAQ,
  limits and keywords (`extras/pdfCore.ts`).
- **Phase B: images (106 tools).** Every image tool now has an FAQ and limits
  (`extras/images.ts`), and keywords for the 23 that had none. Most format pairs already
  existed (jpg-to-webp, avif-to-jpg, svg-to-png, image-to-ico…); added the five missing ones:
  heic-to-png, tiff-to-png, bmp-to-jpg, gif-to-jpg and jfif-to-jpg, all in the image hub.

### Phase C: audio and video (58 tools)
- FAQs for 33 tools, limits for 21.
- Audio format pages like the video ones: mp3-to-wav, wav-to-mp3, m4a-to-mp3, flac-to-mp3,
  ogg-to-mp3, aac-to-mp3, opus-to-mp3, mp4-to-mp3 (check what the audio converter can write first).

### Phase D: developer and data tools (142 tools)
- FAQs for 126 tools, limits for 109. These rank on precise queries ("jwt decoder",
  "json to csv"), so FAQs should answer the format questions people ask.

### Phase E: text and design tools (100 tools)
- FAQs for 86 tools, limits for 82.

### Phase F: utilities and calculators (112 tools)
- FAQs for 11 utilities; limits for 87 (mostly formula assumptions for calculators,
  such as which tax year or rounding they use).

### Phase G: guides and Search Console
- 596 tools have no guide. Write how-to guides for the 20–30 tools with the most
  impressions in Search Console (not for every tool).
- Submit the sitemap after each phase is deployed; after a month, review queries that
  rank 8–20 and improve those pages' titles, descriptions and FAQs.
