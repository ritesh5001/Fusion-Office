# Mobile app plan: catching up with the 482-tool website

The Android app (`mobile/`, Expo SDK 57, version 1.0.7) was last changed before the tools expansion. It lists about 74 tools. The website now has 482 tools in 17 categories (it had 10). This plan brings the app up to date.

Status on 2026-12-11: **the app no longer builds cleanly against the current website code.** Nothing has shipped broken yet, because the last app build predates the expansion, but the next build would.

## 1. How the app works today

- The tool list, categories and search are imported from the website at build time (`@shared/registry` and `@shared/search` point to `client/src/lib/tools/`). A new website tool appears in the app at its next build, with no app code needed.
- **15 tools run natively** on the phone (`src/lib/native.ts`):
  - **On the device:** merge, split, rotate, page numbers and watermark PDF; JPG to PDF; scan to PDF; compress, resize, convert and rotate image.
  - **Through the server:** Word, Excel and PowerPoint to PDF, and the CDR converter.
- **Every other tool opens the website's page inside the app** (`WebTool.tsx`, a WebView with the site header hidden). Files the page downloads are caught over the bridge, saved to Recent and offered in the share sheet.
- **Android "Open with" and "Share"** cover PDF, Office, OpenDocument, CSV, text, Markdown, JSON, XML, email, ZIP, EPUB and images (`app.json` intent filters plus `modules/fo-downloads`).

## 2. What's broken or missing

### Breaks the build (must fix before any release)

| Problem | Where | Effect |
| --- | --- | --- |
| 7 new categories (`media`, `developer`, `data`, `calculator`, `utility`, `design`, `text`) have no colour or name | `src/lib/tools.ts` `CATEGORY_SWATCH` and `CATEGORY_META` | Type errors. At runtime the Tools tab reads `CATEGORY_META[c.id].title` and crashes on the first new category. |
| Tool descriptions moved out of the registry | `ToolPreview.tsx` uses `t.description` | Type error; tool previews show no description. |
| 131 of the 254 icon names the website uses aren't in the app's icon map | `ICONS` in `src/lib/tools.ts` | No crash: new tools fall back to a generic file icon. |
| Search keywords are now lazy-loaded on the website | `client/src/lib/tools/search.ts` loads `keywords.ts` with `import()` | Search may miss synonyms until the keywords load. This needs checking in Metro. |

### Website tools that won't work inside the app's WebView

| Tools | Why | Fix |
| --- | --- | --- |
| Webcam recorder, voice recorder, webcam photo, QR scanner from camera | The WebView doesn't grant camera or microphone access to pages, and `RECORD_AUDIO` is blocked in `app.json` | Grant page media access for our own site only, and allow the microphone permission (asked only when used) |
| Screen recorder | Android's WebView doesn't support `getDisplayMedia` | Hide it in the app |
| Folder inspector, duplicate finder and ZIP maker (folder mode), file size analyzer | Android's WebView ignores folder pickers (`webkitdirectory`) | Hide the folder buttons in the app (multi-file still works), and hide folder inspector |
| Video and audio tools with big results | Downloads are passed to the app as one base64 message, which runs out of memory for files over ~50 MB | Send downloads in chunks and write them straight to a file |
| Web tools started from "Share", "Open with" or Recent | Shared and opened files only reach the 15 native tools and the viewer | Pass a picked file into the WebView page so web tools can start with it |

### Smaller gaps

- **Suggestions for shared files:** they only know PDF, image and Office files (`suggest.ts` `FileKind`). Audio, video, text, JSON and CSV files get no useful first suggestions.
- **Missing share types:** no intent filters for `audio/*` and `video/*`, so the 37 audio and video tools can't be reached from "Share".
- **Out of date text:** the README and store listing say 74 tools, and the screenshots show the old tool set.
- **No guard against this happening again:** nothing in the website's checks runs the app's type check, so a website change can break the app silently. That's how this happened.

## 3. Plan

### M0: Fix the build and show all 482 tools (1–2 days, release 1.0.8)

1. **Category colours and names** for the 7 new categories in `CATEGORY_SWATCH` and `CATEGORY_META`, matching the website's `CATEGORY_TINT` and nav labels ("Audio/video", "Developer", "Data", "Calculators", "Utilities", "Design", "Text").
2. **Descriptions:** import `toolDescription` from `client/src/lib/tools/descriptions.ts` and use it in `ToolPreview`. The app has no page-size budget, so a static import is fine.
3. **Icons:** build `ICONS` from the same list of names as the website's `icons.tsx` (one shared list both import), so new icons can't go missing again.
4. **Search:** import keywords at startup in the app, or add a sync `primeSearch(keywords)` to `search.ts`, and check synonyms work.
5. **Tools tab with 482 tools:** check scrolling stays smooth on a low-end phone. The list is already virtualised; the category chips go from 10 to 17, so make sure the row scrolls sideways.
6. **Guard:** add `npm --prefix mobile run typecheck` to the website's check script (or CI), so a registry change that breaks the app fails at once.
7. **Release:** type check, lint, smoke test on a real Android phone (open 10 tools across the new categories), then `npm run build:aab` and upload 1.0.8.

**M0 status (2026-12-11): code done, release pending.**

- Done: 7 new categories with names and colours; preview descriptions via `toolDescription`; `ICONS` now looks up every registry icon by name in `lucide-react-native` (all 254 names resolve, none fall back); search primed at startup with keywords and descriptions through a new `primeSearch()` in `client/src/lib/tools/search.ts` (Metro can't fetch the website's lazily loaded chunk); root `npm run typecheck` now type-checks the app too (`typecheck:mobile`, skipped with a note if `mobile/node_modules` is missing); version 1.0.8; subtitle and README count updated.
- The registry has **647** tools in total (482 was only the expansion's count), so the app now lists 647.
- Checked in the web build of the app (`expo start --web`): all 17 chips show and scroll, Audio/video tiles render with icons, search finds tools by keyword ("mp4", "decrypt", "remove exif").
- Not done here: long-press preview on a real phone (the headless browser can't long-press), the smoke test on an Android phone, and `npm run build:aab` plus the Play upload (need the signing keys and Android SDK).

### M1: Make the new web tools work in the app (3–4 days, release 1.1.0)

1. **Camera and microphone in the WebView:**
   - Set `mediaCapturePermissionGrantType="grantIfSameHostElsePrompt"` on the WebView, and only for our own site's address.
   - Remove `RECORD_AUDIO` from `blockedPermissions` and turn on the microphone permission in the image picker plugin config, with a plain-language reason.
   - Test the webcam recorder, voice recorder, webcam photo and QR scanner.
2. **An "in the app" flag for the website:** the app adds `?app=1` (or a user-agent suffix) and the website reads it to:
   - hide the screen recorder and folder buttons;
   - hide tools that make no sense on a phone (screen recorder, keyboard tester, folder inspector);
   - hide them in the app's list too, with a `hideInApp` list kept next to the registry.
3. **Big downloads:** the bridge sends a blob in 2 MB base64 chunks and the app appends them to a cache file with `expo-file-system`, then saves and shares it. Test with a 200 MB video from Compress video.
4. **Open a file straight into a web tool:**
   - When a shared or picked file goes to a WebView tool, inject it into the page's drop area.
   - The website gets a small `window.__foOpenFiles(files)` hook that the shared Dropzone and MediaDrop listen to.
   - This makes every web tool work from "Share" and from Recent, not just the 15 native ones.
5. **More file types:**
   - Add `audio/*` and `video/*` intent filters.
   - Extend `FileKind` with `audio`, `video`, `text` and `data`.
   - Add `PREFERRED` lists for them, e.g. video → compress video, trim video, extract audio; audio → audio trimmer, audio converter, normalize audio.
6. **Check browser features in Android's WebView** on Android 10, 12 and 14:
   - the video encoder that the video tools use (WebCodecs);
   - the web worker that makes MP3 files;
   - the HTTP client's helper frame;
   - copying to the clipboard.
   Record which Android versions each one works on.

**M1 status (2026-12-11): code done, phone testing pending. Version 1.1.0.**

- **Camera and microphone:** `RECORD_AUDIO` is no longer blocked and is declared with a plain reason (Android and iOS). Android's web view asks for the phone permission when a page wants it; iOS uses `mediaCapturePermissionGrantType="grantIfSameHostElsePrompt"`. Note: Android's web view would grant any page shown in the tool screen, not just ours, but the phone still asks the person first.
- **Hidden in the app:** `client/src/lib/tools/appHidden.ts` lists `screen-recorder` and `folder-inspector`; the app filters them out (645 tools listed). Folder buttons on the website carry `app-hide`, hidden only in app mode.
- **Big downloads:** the bridge sends 2 MB pieces and waits for the app to write each one (`dl-start`, `dl-chunk`, `__foAck`, `dl-end`); the app appends to a cache file and moves it into the outputs folder. A status pill shows progress.
- **Files into web tools:** a shared or picked file opened in a web tool is sent in 1.5 MB pieces (`__foIn`), rebuilt as a `File` and put on `window.__foFiles`; the website's `useHandedFiles` hook (Dropzone, MediaDrop, file tools, Office and PDF editors) takes it. If no drop area takes it within 8 s, the app says to choose it in the tool. Limit 300 MB.
- **More file types:** `audio/*` and `video/*` for Open with, Share and multi-share; `FileKind` now has `audio`, `video` and `data`, with suggestions and file icons. Opened files are copied into Recent without reading them into memory.
- **Checked:** with the app's bridge injected into the local website in a headless browser: two PDFs into Merge PDF, a WAV into Audio Trimmer, two files into Duplicate files (folder button hidden), "unclaimed" reported on Word counter; a 5 MB download came back byte for byte in 3 pieces, and Merge PDF's real download arrived as a valid PDF.
- **Still to do on phones (step 6):** check on Android 10, 12 and 14: the webcam and voice recorders, QR scanner, video tools (WebCodecs), MP3 export worker, HTTP client frame, clipboard, a 200 MB Compress video download, and Share from WhatsApp/Files into a web tool. Then `npm run build:aab` and upload 1.1.0.

### M2: Native where it clearly beats the web page (1–2 weeks, release 1.2.0)

The web tools work, but a few common phone jobs are better done natively:

| Tool | Why native | How |
| --- | --- | --- |
| Compress video, trim video | Phone videos are large; the web page holds the whole file in memory | Android's built-in video encoder through a small native module, or `react-native-compressor` |
| Voice recorder | Background recording and the lock screen | `expo-audio` recording |
| Scan to PDF with edge detection | Already native; add page auto-crop and the enhance-scan filters | `expo-image-manipulator` and the shared image code |
| Encrypt and decrypt files | Large files; save straight to Downloads | The same `vault.ts` format through `expo-crypto`, so `.fov` files open in both the app and the website |
| PDF page counter, page sizes and fonts (from "Open with") | Instant on a shared PDF | Run the shared `pdfInspect.ts` (pure pdf-lib) in the app |

Each native tool keeps the website's file formats and options, so results match.

**M2 status (2026-12-11): 3 of 5 done, version 1.2.0. Phone testing pending.**

- **Encrypt and decrypt files (done):** native `encrypt-file` and `decrypt-file`, same `.fov` format as the website. `vault.ts` now takes a crypto backend (`setVaultCrypto`); the app's (`mobile/src/lib/vault.ts`) uses `@noble/hashes` PBKDF2 (600,000 rounds, as on the website) and native AES-256-GCM from `expo-crypto`. Checked in Node: a website-encrypted file opens with the app's key derivation and back, and a wrong password is refused. On a phone the key takes a few seconds (273 ms in Node; Hermes is slower). Password typed twice; up to 300 MB.
- **PDF reports (done):** native `pdf-page-counter`, `pdf-page-dimensions`, `pdf-version` and `pdf-fonts` show a report card in the app. The reports moved to `client/src/lib/tools/processors/pdfReports.ts` (plain data, tested), used by the website and the app. `latin()` in `pdfInspect.ts` no longer needs a latin1 `TextDecoder`. Metro now watches `client/src/lib/pdf` and resolves packages used by shared website code from the app's `node_modules`.
- **Voice recorder (done):** native screen with `expo-audio`: record, pause, resume, stop; level meter; keeps recording with the screen off (background recording, a microphone foreground service on Android); AAC `.m4a` saved to Recent with Open, Share and Download.
- **Not done: native video compress and trim.** Needs a native video module (`react-native-compressor` or a custom Media3 Transformer module), which can only be built and checked on a phone. The web versions work in the app since M1 (big downloads stream to a file).
- **Not done: scan auto-crop and enhance.** Needs edge detection (a native document scanner module, e.g. ML Kit's document scanner on Android). Plan it with the video work.
- **Dependency note:** `expo-audio` pulled `expo-asset` 58 to the top level and broke the bundle; `expo-asset` ~57.0.22 is now a direct dependency.
- **To check on a phone:** encrypt a file in the app and open it on the website (and back), time the key step, record 10 minutes with the screen off, and open each PDF report from "Open with".

### M3: Store, iOS and updates (3–5 days)

1. **Updates without a store release:**
   - Set up EAS Update so registry, search and text changes reach phones within minutes.
   - Website tool changes already reach the app with no update, because the WebView loads the live site.
2. **Store listing:** new screenshots, covering the new categories, the audio and video tools, and the business documents. Update the description from 74 tools to 480+, plus the feature graphic.
3. **iOS:** `app.json` already has an iOS bundle ID and permission texts, but nothing has been built for iOS. Things to settle before building:
   - the iOS share extension (it needs a config plugin);
   - WKWebView download handling, which differs from Android;
   - WebCodecs support on iOS 16.4+;
   - an Apple developer account.
   Treat iOS as its own project after 1.2.0.
4. **Crash reporting:** the app has a crash screen but no reporting. Add Sentry or EAS Insights so problems like the category crash show up after release.

**M3 status (2026-12-11): code done, version 1.3.0. Needs a new native build, then EAS login.**

- **Over-the-air updates (`expo-updates`):**
  - `runtimeVersion` uses the `fingerprint` policy, so an update only reaches builds with the same native code. Adding a native package changes the fingerprint and needs a store build.
  - Builds ask the `production` channel (set by a request header in `app.json`, because builds are made locally with Gradle, not EAS Build). `eas.json` also sets `preview` and `production` channels for EAS builds.
  - Updates are checked on launch and applied on the next launch; the app never waits for the network.
  - To publish JS and text changes: `cd mobile && npx eas-cli@latest login`, then `npm run update -- "what changed"` (or `npm run update:preview -- "…"`).
  - The first update can only reach phones running 1.3.0 or later, since older builds don't include `expo-updates`.
  - **Before an EAS build, make sure no local Gradle build has touched `node_modules`.** React Native's Gradle plugin rewrites some libraries' `AndroidManifest.xml` in place (it strips `package=`), and the build leaves `android/build` folders inside packages. The local fingerprint then differs from the one EAS computes on a fresh install, and EAS stops at "Configure expo-updates" with "Runtime version mismatch". Fix: `rm -rf node_modules && npm ci` in `mobile/`, then check `npx expo-updates runtimeversion:resolve --platform android` gives the same `runtimeVersion` as the EAS log. (1.4.0's first build failed on this.)
- **Crash reporting, on our own server, no third party:**
  - The app sends crashes to `POST /api/crash` (`server/src/routes/crash.ts`): render crashes from the crash screen, plus uncaught errors through the global error handler. Each distinct error is sent once, at most 20 per launch, never in development.
  - A report holds the error message and stack, the screen, app version, update ID, Android version and phone model. No file names or contents.
  - The server keeps only those fields, trims them, rate-limits to 30 per hour per IP (`CRASH_RATE_LIMIT`), and logs one line: search Render logs for `[app-crash]`.
  - Settings → Privacy → **Send crash reports** turns it off. It's on by default.
- **Store listing:** `mobile/store/LISTING.md` has the name, short and full description, "What's new", and the new Data safety answers (crash logs and diagnostics). Screenshots (1080 × 1920) are in `mobile/store/screenshots/`, the feature graphic (1024 × 500) in `mobile/store/feature-graphic.png`.
- **iOS:** deferred, as planned. Nothing changed.
- **To do on your side:**
  - Build 1.3.0 (`npm run build:aab`). Local Gradle builds take `versionCode` from the generated project, and `app.json` doesn't set one: check it's higher than the last upload, or Play will refuse the bundle. Setting `android.versionCode` in `app.json` fixes this for good.
  - Update the Play listing and the Data safety form from `LISTING.md`, and add a crash-report line to the privacy policy.
  - After release, trigger a test crash on a phone and check it appears in Render logs.

### M4: Native video and document scanning (Android), release 1.4.0

The two items M2 left out, as a local native module, `mobile/modules/fo-media`.

**M4 status (2026-12-12): code done, version 1.4.0. Not yet run on a phone or emulator.**

- **Video (Media3 Transformer 1.11.1):**
  - `video-compress` (480p, 720p or 1080p, sound kept or removed), `video-trim` (start and end as `1:05`), `video-resize` (360p to 1080p) and `mute-video` now run natively.
  - Uses the phone's hardware H.264 encoder and writes straight to disk, so the size limit is free space, not memory. Shows real progress.
  - Never scales up, and never asks for a higher bitrate than the source.
  - Results are moved into the outputs folder; a tool can now return a file path instead of bytes (`Output.uri`).
  - Builds without the module (1.3.0 and older) keep the web versions.
- **Scanning (ML Kit document scanner 16.0.0, run by Google Play services):**
  - Finds the page edges, crops, straightens and cleans up each page; many pages in one go, gallery import allowed.
  - Used by Add a file → Scan and by Scan to PDF's Scan button. Phones without Play services fall back to the camera photo.
- **Video pickers:** the video tools open the gallery first, with From Files as the second choice.
- **Build fixes found on the way:**
  - `plugins/with-shared-ndk.js`: every Android library now uses the project's NDK (27.1). `expo-updates` (added in M3) otherwise asks for NDK 27.0, a second ~1 GB download.
  - `@cantoo/pdf-lib` added to the app. `client/src/lib/pdf/decrypt.ts` (used by the M2 PDF reports) imports the website's PDF password code, and release bundles resolve that import up front. Without the package, release builds of 1.2.0 and 1.3.0 failed to bundle.
- **Checked:** the Kotlin module compiles (`:fo-media:compileDebugKotlin`), the Android JS bundle builds (`expo export --platform android`), and the app type-checks and lints.
- **Not checked:** a full app build, and running any of it. The release build was stopped partway.

### M5: iOS, release later

**M5 status (2026-12-12): first code only. Nothing built: this Mac has no Xcode.**

- **Done:** the iOS side of `fo-media` (`modules/fo-media/ios/FoMediaModule.swift`), with the same JS API as Android:
  - video trim, resize, compress and mute with AVFoundation (`AVAssetExportSession`). iOS presets choose the bitrate, so the compress sizes map to 480p, 720p and 1080p presets;
  - scanning with VisionKit's document camera (`VNDocumentCameraViewController`).
  - The Swift parses; it hasn't been compiled against the iOS SDK.
- **Still to do for iOS:**
  - Install Xcode, then `npx expo run:ios` and fix whatever the first build finds.
  - Downloads: `fo-downloads` is Android-only. iOS has no public Downloads folder, so results go through the share sheet ("Save to Files"); check that every Download button falls back to it.
  - "Open with" and Share into the app: needs a share extension (a config plugin) and document types in `app.json`. Android's `fo-downloads` intent handling has no iOS version.
  - PDF page rendering in the viewer: Android uses `PdfRenderer` in `fo-downloads`; iOS needs PDFKit or the web viewer.
  - WebView tools: check WKWebView downloads (the `dl-*` bridge), camera and microphone prompts, and WebCodecs (iOS 16.4+) for the web video tools.
  - Apple developer account, signing, App Store listing and privacy labels (crash reports, as in `mobile/store/LISTING.md`).

## 4. Order and effort

| Step | Effort | Ships as | Blocks |
| --- | --- | --- | --- |
| M0 fix build, all tools listed | 1–2 days | 1.0.8 | Any new release |
| M1 camera and mic, app flag, big downloads, files into web tools, new file types | 3–4 days | 1.1.0 | – |
| M2 native video, voice, vault, PDF inspectors | 1–2 weeks | 1.2.0 | M1 bridge work |
| M3 EAS Update, store listing, crash reporting | 2–3 days | 1.3.0 | New native build |
| M4 native video and scanning (Android) | 3–4 days | 1.4.0 | Phone test |
| M5 iOS | 2–3 weeks | later | Xcode, Apple account |

Start with M0: it's small, and until it's done no app update can ship.

## 5. Decisions needed

- **Publishing state on Google Play:** the EAS submit profile targets the internal track as a draft. Is 1.0.7 public, or still internal testing? This decides how careful 1.0.8 has to be.
- **Tools hidden in the app:** hide phone-useless tools (screen recorder, keyboard tester, folder inspector) or keep them listed with a note?
- **iOS:** in scope this quarter or not?
