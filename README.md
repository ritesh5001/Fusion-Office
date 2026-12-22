<div align="center">

<img src="client/public/logo.png" alt="Fusion Office logo" width="88" height="88" />

# Fusion Office

**687 free tools for PDFs, Office documents, images, audio, video and everyday work, and most of them run entirely on your device.**

No sign-up, no watermarks, no ads. Files you open in the browser tools are never uploaded.

[![Website](https://img.shields.io/badge/website-fusionoffice.online-cdf564?style=for-the-badge&labelColor=0a0c11)](https://www.fusionoffice.online)
[![Get it on Google Play](https://img.shields.io/badge/Google_Play-Android_app-8b7cf6?style=for-the-badge&logo=googleplay&logoColor=white&labelColor=0a0c11)](https://play.google.com/store/apps/details?id=in.nextgenfusion.fusionoffice)
[![Download for macOS](https://img.shields.io/badge/Download-macOS_app-ffffff?style=for-the-badge&logo=apple&logoColor=white&labelColor=0a0c11)](https://github.com/ritesh5001/Fusion-Office/releases/latest/download/Fusion-Office-macOS.dmg)
[![Download for Windows](https://img.shields.io/badge/Download-Windows_app-0078d4?style=for-the-badge&logo=windows&logoColor=white&labelColor=0a0c11)](https://github.com/ritesh5001/Fusion-Office/releases/latest/download/Fusion-Office-Windows-Setup.exe)

[Website](https://www.fusionoffice.online) · [All tools](https://www.fusionoffice.online/tools) · [Mac app](#mac-app) · [Windows app](#windows-app) · [Android app](#android-app) · [Run it locally](#getting-started) · [Architecture](docs/ARCHITECTURE.md)

<img src="docs/images/home.png" alt="The Fusion Office home page: a drop area for files, quick actions and the tool categories" width="900" />

</div>

---

## Contents

- [Why Fusion Office](#why-fusion-office)
- [What's inside](#whats-inside)
- [Apps](#apps)
- [How privacy works](#how-privacy-works)
- [Tech stack](#tech-stack)
- [Repository layout](#repository-layout)
- [Getting started](#getting-started)
- [Configuration](#configuration)
- [Testing and quality checks](#testing-and-quality-checks)
- [Deployment](#deployment)
- [Security](#security)
- [Documentation](#documentation)
- [Contributing](#contributing)
- [License](#license)

## Why Fusion Office

Most online file tools upload your documents to someone else's server. Fusion Office does the work in your browser instead: PDFs are merged, split, compressed, signed and redacted on your own computer or phone, and the files never leave it.

- **Private by default.** 657 of the 687 tools run on the device. The few that need a server (Office conversion, AI) say so on the page and delete files as soon as the result is sent back.
- **Free, with no catches.** No account, no watermark, no daily limit, no ads.
- **Real editors, not just converters.** Full-screen editors for PDF, Word, Excel and PowerPoint open real files and save them back.
- **Everywhere you work.** The website, an Android app, and Mac and Windows apps that work offline.
- **Built for India too.** GST invoices, exam photo and signature resizers (SSC, UPSC, IBPS, NEET and more), Hindi OCR, Kruti Dev ↔ Unicode, lakh and crore converters.

## What's inside

| Category | Tools | Examples |
| --- | ---: | --- |
| PDF: organize, optimize, convert, edit, secure | 121 | Merge, split, compress to a target size, edit text, sign, redact for real, OCR, protect and unlock, PDF ↔ Word, Excel, PowerPoint, JPG |
| Viewers | 16 | PDF, Word, Excel, PowerPoint, email (.eml, .msg), EPUB, ZIP, HEIC, TIFF, JSON |
| Word, Excel and PowerPoint | 8 | Full editors at `/write`, `/sheets` and `/slides`, plus format conversion |
| Images | 106 | Compress to KB, resize, crop, remove background, passport photos, HEIC to JPG, filters, memes, favicons |
| Audio and video | 72 | Trim, compress, convert (MP4, MKV, MOV, AVI and more), extract MP3, GIF maker, video player, recorders |
| Developer | 113 | JSON, YAML and XML tools, regex tester, JWT decoder, HTTP client, cURL converter, hashes, encoders |
| Data and CSV | 29 | CSV cleaner, CSV ↔ JSON, Excel, SQL, pivot, deduplicate |
| Text | 54 | Word counter, case converter, sort lines, diff, find and replace |
| Design | 46 | CSS generators, colour palettes, contrast checker, social media image sizes |
| Calculators | 64 | Loans, SIP, GST, interest, age, dates, units |
| Utilities | 48 | File encryption, hash checker, file type detector, business documents |
| AI | 10 | Summarize, translate, chat with a PDF, quizzes, invoice and table extraction |

Every tool has its own page with a how-to, FAQ and limits, for example [Merge PDF](https://www.fusionoffice.online/tools/merge-pdf) or [Compress image](https://www.fusionoffice.online/tools/compress-image).

<table>
  <tr>
    <td width="50%"><img src="docs/images/word-editor.png" alt="The Word editor with a document open" /></td>
    <td width="50%"><img src="docs/images/pdf-viewer.png" alt="The PDF viewer with suggested tools for the open file" /></td>
  </tr>
  <tr>
    <td align="center"><sub>Word editor: open a .docx, edit it, save it back</sub></td>
    <td align="center"><sub>Viewer: open any file and jump to the right tool</sub></td>
  </tr>
</table>

## Apps

### Web

[www.fusionoffice.online](https://www.fusionoffice.online) works in any current Chrome, Edge, Safari or Firefox, on desktop and mobile. It can also be installed as an app from the browser.

### Android app

[Get it on Google Play.](https://play.google.com/store/apps/details?id=in.nextgenfusion.fusionoffice) Built with Expo and React Native. Common jobs run natively on the phone: scanning documents, compressing and trimming video, recording voice, encrypting files and quick PDF checks. Every other tool is available too. Source: [`mobile/`](mobile/).

### Mac app

[**Download for macOS**](https://github.com/ritesh5001/Fusion-Office/releases/latest/download/Fusion-Office-macOS.dmg) (about 41 MB, Apple silicon and Intel, macOS 13 or later).

- **Works offline.** The whole tool library is packed inside the app. Only server features (Office conversion, AI) need the internet.
- **Small.** About 44 MB installed. It uses the WebKit engine built into macOS rather than shipping its own browser.
- **Feels like a Mac app.** Open files from Finder with "Open With" or by dragging them onto the Dock icon, and they open straight in the right editor or tool. Results save to Downloads.

**First launch:** the app isn't notarized by Apple yet, so macOS asks before opening it. Open it once, then go to **System Settings → Privacy & Security** and click **Open Anyway**.

Source: [`desktop/`](desktop/).

### Windows app

[**Download for Windows**](https://github.com/ritesh5001/Fusion-Office/releases/latest/download/Fusion-Office-Windows-Setup.exe) (about 36 MB installer, Windows 10 and 11, 64-bit).

- **Works offline**, exactly like the Mac app: the whole tool library is installed with it, and only Office conversion and AI need the internet.
- **Small.** About 51 MB installed. It uses Microsoft Edge WebView2, which is already part of Windows 11 and current Windows 10, instead of shipping its own browser.
- **Opens your files.** Right-click a PDF, Word, Excel, PowerPoint, image, audio or video file and choose **Open with → Fusion Office**. Installs for your account only, so no administrator password is needed, and it uninstalls from Settings → Apps.

**First launch:** the installer isn't code-signed yet, so Windows SmartScreen may say "Windows protected your PC". Click **More info**, then **Run anyway**.

Source: [`desktop/windows/`](desktop/windows/).

All versions are on the [Releases page](https://github.com/ritesh5001/Fusion-Office/releases).

## How privacy works

| Where it runs | Tools | What happens to your file |
| --- | ---: | --- |
| On your device | 657 | Read and processed in the browser (or the app). Nothing is uploaded; you can confirm it in the browser's network panel. |
| On our server | 22 | Office ↔ PDF conversion (LibreOffice), HTML to PDF, PDF/A and a few others. The file goes to a private temporary folder, is converted, sent back and deleted in the same request. |
| With AI | 8 | The document's text is sent to the AI provider (Groq) to produce the answer, and isn't stored by Fusion Office. |

Each tool page shows a badge saying which of these it is before you pick a file.

## Tech stack

| Part | Built with |
| --- | --- |
| Website | Next.js 15 (App Router, static pages), React 19, TypeScript, Tailwind CSS |
| PDF engine | PDF.js (rendering, text), pdf-lib (writing), Fabric.js (editor canvas), Tesseract.js (OCR, self-hosted) |
| Office | Own OOXML readers and writers for .docx, .xlsx and .pptx; TipTap (Word), formulajs (Excel) |
| Media | WebCodecs through mediabunny for video; Web Audio for audio; ffmpeg on the server for older formats |
| Server | Node.js 22, Express 5, TypeScript, Prisma with PostgreSQL, Auth.js; LibreOffice, headless Chromium, Ghostscript, qpdf and Poppler in Docker |
| AI | Groq (`openai/gpt-oss-120b` by default) |
| Android | Expo SDK 57, React Native 0.86, EAS Build and Update |
| Mac | Swift, AppKit and WKWebView, with a small built-in web server for offline use |
| Windows | Go and Microsoft Edge WebView2, with the same kind of built-in server; NSIS installer |

## Repository layout

```
.
├── client/     Website: Next.js app, every tool, the editors and the SEO pages
├── server/     API: Express, conversions, AI, accounts, file storage (Docker)
├── mobile/     Android app (Expo / React Native)
├── desktop/    Mac app (Swift + WebKit) and Windows app (Go + WebView2), both offline
└── docs/       Architecture, plans and SEO notes
```

`client` and `server` are npm workspaces. In development the website proxies `/api/*` to the server, so the browser only ever talks to one origin.

## Getting started

**You need:** Node.js 20 or later and npm. Optional: PostgreSQL for accounts and cloud save; LibreOffice, Ghostscript, qpdf and Poppler for the server-side tools.

```bash
git clone https://github.com/ritesh5001/Fusion-Office.git
cd Fusion-Office
npm install       # installs the website and server, copies the PDF.js worker, generates the Prisma client
npm run dev       # server on http://localhost:4000 and website on http://localhost:3000
```

No `.env` file is needed to start: every on-device tool works straight away. Without the server the website still runs, and server features are simply hidden or say they're unavailable.

To run the server tools locally on macOS:

```bash
brew install --cask libreoffice
brew install ghostscript qpdf poppler ffmpeg
```

| Command (from the root) | What it does |
| --- | --- |
| `npm run dev` | Website and server in watch mode (`dev:client` or `dev:server` for one) |
| `npm run build` | Production build of both |
| `npm start` | Run the production build |
| `npm test` | Server and website tests |
| `npm run typecheck` | Type-check the server, website and Android app |
| `npm run db:push` | Create the database tables for accounts and cloud save |

Building the apps:

```bash
# Android (in mobile/)
npm install
npx expo start                                   # development
npx eas-cli@latest build -p android --profile production

# Mac and Windows (in desktop/, after `npm run build -w client`)
npm run app                                      # Mac: dist/Fusion Office.app and a .dmg
npm run app:windows                              # Windows: dist/Fusion-Office-Setup-<version>.exe (needs Go and NSIS)
```

See [`desktop/README.md`](desktop/README.md) for how both desktop apps work, and for code signing.

## Configuration

Copy `server/.env.example` to `server/.env`. Everything is optional; features switch on when their settings are present.

| Setting | Turns on |
| --- | --- |
| `GROQ_API_KEY` | AI tools (`AI_MODEL` picks another model) |
| `DATABASE_URL`, `AUTH_SECRET`, `AUTH_URL`, `AUTH_GITHUB_*` or `AUTH_GOOGLE_*` | Sign-in and cloud save |
| `STORAGE_DIR`, `MAX_UPLOAD_MB`, `STORAGE_SIGNING_SECRET` | Where cloud files are kept, and the upload limit |
| `SOFFICE_PATH`, `CHROME_PATH` | Custom paths to LibreOffice and Chrome (found automatically otherwise) |
| `CONVERT_RATE_LIMIT`, `AI_RATE_LIMIT` | Requests per visitor for conversions and AI |
| `ADMIN_PASSWORD` | The admin panel (feedback inbox) |
| `RESEND_API_KEY` | Thank-you emails for the contact form |
| `CLIENT_ORIGIN` | Extra website addresses allowed to call the API |

On the website (`client/.env`): `SERVER_URL` points the `/api` proxy at the server (default `http://localhost:4000`).

## Testing and quality checks

```bash
npm test                          # server API tests and website unit tests
npm run typecheck                 # all TypeScript, including the Android app
npm run check:bundle -w client    # fails if a page's JavaScript grows past its budget
cd desktop && npm test            # desktop app tests: file routing and the Windows app's server
```

The website tests cover PDF geometry, text layout, the tool registry, every tool page's SEO content (no duplicate questions, every FAQ belongs to a real tool) and the image, audio and video processing code.

## Deployment

The production site runs on a VPS behind Cloudflare: the website (Next.js) and the API server (Docker image from `server/Dockerfile`, which includes LibreOffice, Chromium, ffmpeg and fonts for Indian and East Asian scripts). After pulling `master`, rebuild and restart both.

`render.yaml` is also included: a Render Blueprint that creates the website, the API server with a persistent disk, and a PostgreSQL database in one step. Details are in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md#deploying-on-render).

## Security

- **Strict Content Security Policy** on every page: scripts only from the site itself, no framing by other sites, and pages may only connect to their own server. The video player and HTTP client pages get narrowly widened rules.
- **Server tools** accept requests only from the site and are rate limited per visitor. Office uploads are checked by their real file signature, and HTML to PDF can't reach private or internal addresses.
- **Files on the server** move through signed links that expire after 15 minutes and are deleted after conversion.
- **Redaction is real:** redacted pages are rebuilt as images, so the hidden text is gone from the file.

Found a security issue? Please don't open a public issue. Email the team through the [contact page](https://www.fusionoffice.online/contact) instead.

## Documentation

| Document | What's in it |
| --- | --- |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | How the PDF editor, viewers, Office editors and server fit together; API reference; known limitations |
| [docs/TOOLS_PLAN.md](docs/TOOLS_PLAN.md) and [docs/TOOLS_EXPANSION_PLAN.md](docs/TOOLS_EXPANSION_PLAN.md) | How the tool library was planned and built, phase by phase |
| [docs/MOBILE_APP_PLAN.md](docs/MOBILE_APP_PLAN.md) | The Android app's milestones and release checklist |
| [docs/SEO.md](docs/SEO.md) and [docs/SEO_PLAN.md](docs/SEO_PLAN.md) | Search optimisation: tool pages, FAQs, format pages |
| [desktop/README.md](desktop/README.md) | How the offline Mac and Windows apps work, and how to build and sign them |

## Contributing

Bug reports and ideas are welcome: [open an issue](https://github.com/ritesh5001/Fusion-Office/issues) or use the [feedback form](https://www.fusionoffice.online/contact).

For code changes:

1. Fork the repo and create a branch from `master`.
2. Run `npm run typecheck`, `npm test` and `npm run check:bundle -w client` before opening a pull request.
3. Keep tools on the device wherever the browser can do the work, and say clearly on the page when a tool needs the server.

## License

No open-source license has been chosen yet, so the code is © NextGen Fusion Tech, all rights reserved. You're welcome to read it and learn from it; please ask before reusing it.

---

<div align="center">
<sub>Made by NextGen Fusion Tech · <a href="https://www.fusionoffice.online">fusionoffice.online</a></sub>
</div>
