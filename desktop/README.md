# Fusion Office for Mac

A native Mac app (Swift, AppKit and the WebKit built into macOS) that carries the
whole Fusion Office website inside it, so every tool that runs on the device
works **offline**. Only server features use the internet: Office conversion,
AI tools and server-side video conversion. Offline, those show
"You're offline. This feature needs the internet".

About 44 MB installed (41 MB disk image), for Apple silicon and Intel, macOS 13 or later.

## How it works

- `scripts/build-site.mjs` packs the website's production build (`client/.next`
  and `client/public`) into `build/site`, gzip-compressed, with the site's
  security headers in `headers.json`.
- The app runs a small web server on `127.0.0.1:47821` (`Sources/LocalServer.swift`)
  that serves those files and forwards `/api/*` to https://www.fusionoffice.online.
  The port is fixed so saved settings and signatures (localStorage) persist.
- `Sources/WebWindow.swift` shows it in a `WKWebView`: file pickers, downloads
  (to ~/Downloads), pop-ups, camera and microphone, and links to other sites
  (opened in the default browser).
- Files opened from Finder ("Open With"), the Dock or File > Open go straight into
  the right screen (`scripts/routes.cjs`): Word, Excel and PowerPoint files into
  their editors, video and audio into the player, everything else into the viewer.
  They reach the page through `window.__foFiles`, as in `client/src/lib/tools/handoff.ts`.
- Cloudflare's human check only runs on the website's own address, so
  `Sources/HumanCheck.swift` runs it in a small sheet as www.fusionoffice.online
  and hands the token back to the page.

## Build

```bash
npm run build -w client          # from the repo root: the website build the app packs
cd desktop
npm run app                      # release: dist/Fusion Office.app and dist/Fusion-Office-<version>.dmg
npm run app:debug                # development build with test hooks (/__fo/debug/*)
npm test                         # file-routing tests
```

Needs the Xcode Command Line Tools (`xcode-select --install`); full Xcode isn't required.
Bump `version` and `build` in `package.json` for each release.

## Signing

Builds are signed ad-hoc, which runs on this Mac but makes Gatekeeper warn on
other Macs (System Settings > Privacy & Security > Open Anyway). To distribute
without the warning, join the Apple Developer Program, then:

```bash
SIGN_ID="Developer ID Application: <name> (<team id>)" npm run app
xcrun notarytool submit dist/Fusion-Office-<version>.dmg --apple-id <id> --team-id <team> --password <app-specific password> --wait
xcrun stapler staple dist/Fusion-Office-<version>.dmg
```
