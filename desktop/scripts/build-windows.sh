#!/bin/bash
# Builds the Windows app on macOS or Linux: build/win/FusionOffice.exe with its
# site folder, and the installer dist/Fusion-Office-Setup-<version>.exe.
#
#   scripts/build-windows.sh        64-bit Intel/AMD build (runs on Arm PCs too, emulated)
#   SKIP_SITE=1 ...                 reuse build/site instead of repacking the website
#
# Needs the website built first (npm run build -w client), Go 1.22+ and NSIS
# (brew install go makensis). Unsigned: see README for code signing.
set -euo pipefail
cd "$(dirname "$0")/.."

VERSION=$(node -p 'require("./package.json").version')
OUT="build/win"

[[ "${SKIP_SITE:-0}" == "1" && -d build/site ]] || node scripts/build-site.mjs

rm -rf "$OUT"
mkdir -p "$OUT" dist

(
  cd windows
  go test ./...
  # Icon, manifest (per-monitor DPI, Windows 10+) and version info, linked into the .exe.
  go run github.com/tc-hib/go-winres@v0.3.3 make --in winres/winres.json --out rsrc \
    --arch amd64 --product-version "$VERSION.0" --file-version "$VERSION.0"
  GOOS=windows GOARCH=amd64 CGO_ENABLED=0 go build -trimpath \
    -ldflags "-H windowsgui -s -w -X main.version=$VERSION" -o "../$OUT/FusionOffice.exe" .
  rm -f rsrc_windows_*.syso
)

cp -R build/site "$OUT/site"

makensis -V2 -DVERSION="$VERSION" -DAPPDIR="../$OUT" -DOUTFILE="../dist/Fusion-Office-Setup-$VERSION.exe" windows/installer.nsi

echo "Built $OUT/FusionOffice.exe ($(du -sh "$OUT/FusionOffice.exe" | cut -f1)), app folder $(du -sh "$OUT" | cut -f1)"
echo "Built dist/Fusion-Office-Setup-$VERSION.exe ($(du -sh "dist/Fusion-Office-Setup-$VERSION.exe" | cut -f1))"
