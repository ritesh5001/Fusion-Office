#!/bin/bash
# Builds "Fusion Office.app" and a .dmg in desktop/dist.
#
#   scripts/build-app.sh            release build (Apple silicon and Intel)
#   scripts/build-app.sh --debug    development build with test hooks, this Mac's chip only
#   SKIP_SITE=1 ...                 reuse build/site instead of repacking the website
#
# Needs the website built first (npm run build -w client) and the Xcode
# Command Line Tools. Signing: ad-hoc by default; set SIGN_ID to a
# "Developer ID Application: ..." identity to sign for distribution.
set -euo pipefail
cd "$(dirname "$0")/.."

DEBUG=0
[[ "${1:-}" == "--debug" ]] && DEBUG=1

VERSION=$(node -p 'require("./package.json").version')
APP="dist/Fusion Office.app"
OBJ="build/obj"
SDK=$(xcrun --sdk macosx --show-sdk-path)

[[ "${SKIP_SITE:-0}" == "1" && -d build/site ]] || node scripts/build-site.mjs

rm -rf "$APP" "$OBJ"
mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources" "$OBJ"

if [[ $DEBUG == 1 ]]; then
  ARCHS=("$(uname -m)"); FLAGS=(-Onone -g -D DEBUG)
else
  ARCHS=(arm64 x86_64); FLAGS=(-O -whole-module-optimization)
fi

BINS=()
for arch in "${ARCHS[@]}"; do
  swiftc "${FLAGS[@]}" -swift-version 5 -sdk "$SDK" -target "$arch-apple-macos13.0" \
    Sources/*.swift -o "$OBJ/FusionOffice-$arch"
  BINS+=("$OBJ/FusionOffice-$arch")
done
lipo -create "${BINS[@]}" -output "$APP/Contents/MacOS/FusionOffice"
[[ $DEBUG == 1 ]] || strip -x "$APP/Contents/MacOS/FusionOffice"

node scripts/make-plist.cjs > "$APP/Contents/Info.plist"
cp build/icon.icns "$APP/Contents/Resources/icon.icns"
cp -R build/site "$APP/Contents/Resources/site"

codesign --force --options runtime --entitlements build/entitlements.mac.plist \
  --sign "${SIGN_ID:--}" "$APP"
codesign --verify --strict "$APP"

if [[ $DEBUG == 0 ]]; then
  STAGE="$OBJ/dmg"
  rm -rf "$STAGE"; mkdir -p "$STAGE"
  cp -R "$APP" "$STAGE/"
  ln -s /Applications "$STAGE/Applications"
  DMG="dist/Fusion-Office-$VERSION.dmg"
  rm -f "$DMG"
  hdiutil create -volname "Fusion Office" -srcfolder "$STAGE" -fs HFS+ -format ULFO -ov "$DMG" >/dev/null
  echo "Built $DMG ($(du -h "$DMG" | cut -f1))"
fi
echo "Built $APP ($(du -sh "$APP" | cut -f1))"
