# Fusion Office for Mac and Windows

Two desktop apps that carry the whole website inside them, so every tool that runs on the device works offline. Both use the web engine already built into the operating system, so neither ships its own browser.

| | Mac | Windows |
| --- | --- | --- |
| Code | `Sources/` (Swift, AppKit, WebKit) | `windows/` (Go, Microsoft Edge WebView2) |
| Download | `Fusion-Office-macOS.dmg`, about 42 MB | `Fusion-Office-Windows-Setup.exe`, about 36 MB |
| Installed | about 44 MB | about 51 MB |
| Needs | macOS 13 or later, Apple silicon or Intel | Windows 10 or 11, 64-bit (Arm PCs run it emulated) |

Both pack the same site (`scripts/build-site.mjs` into `build/site`) and route opened files the same way (`scripts/routes.cjs`).

## Mac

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

## Windows

`windows/` is a small Go program; it builds on a Mac or Linux machine, no Windows PC needed.

- `windows/server.go` is the built-in web server on `127.0.0.1:47821`, the same job as
  the Mac app's `LocalServer.swift`: the packed site with its security headers, files
  opened in Explorer (with range requests, so long videos seek), and `/api/*` forwarded
  to https://www.fusionoffice.online, or a "You're offline" answer without internet.
  It only answers requests addressed to `127.0.0.1:<port>`.
- `windows/main_windows.go` opens the window with WebView2 (via `github.com/jchv/go-webview2`),
  keeps right-click menus on, and sends links to other websites to the default browser
  (`windows/bridge.js`, injected into every page, which also hands opened files to the page).
- Opening a file while the app is running starts a second copy, which hands the file to the
  first one over `/__fo/open` (guarded by a key in `%LOCALAPPDATA%\Fusion Office\instance.json`)
  and quits.
- Settings, signatures and the WebView2 cache live in `%LOCALAPPDATA%\Fusion Office`.
- `windows/installer.nsi` is the installer: per-user (no administrator prompt) into
  `%LOCALAPPDATA%\Programs\Fusion Office`, Start menu and desktop shortcuts, "Open with"
  for PDF, Office, image, audio and video files, and an uninstaller in Settings > Apps.
  If the WebView2 runtime is missing (rare: it ships with Windows 11 and current Windows 10),
  it offers Microsoft's download page.

```bash
brew install go makensis           # once
npm run build -w client            # from the repo root
cd desktop
npm run app:windows                # build/win/ (the app folder) and dist/Fusion-Office-Setup-<version>.exe
cd windows && go test ./...        # server tests (run on any OS)
go run . path/to/file.pdf          # the server alone, on this machine, for testing in a browser
```

The installer isn't code-signed, so Windows SmartScreen shows "Windows protected your PC"
on first run (More info > Run anyway). Signing needs a code-signing certificate; sign
`build/win/FusionOffice.exe` and the installer with `osslsigncode` or `signtool`.

## Releasing

`https://github.com/ritesh5001/Fusion-Office/releases/latest/download/<file>` always points at the
newest release, and the website's download badges use it. So every release must carry both
`Fusion-Office-macOS.dmg` and `Fusion-Office-Windows-Setup.exe` (copies of the files in `dist/`
under these names), or one of the badges breaks.
