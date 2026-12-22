/** Writes the app's Info.plist: identity, file types it can open, and privacy strings. */
"use strict";
const { EDITORS, MEDIA, VIEWER } = require("./routes.cjs");
const pkg = require("../package.json");

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const val = (v) =>
  Array.isArray(v) ? `<array>${v.map(val).join("")}</array>`
  : typeof v === "boolean" ? (v ? "<true/>" : "<false/>")
  : typeof v === "object" ? `<dict>${Object.entries(v).map(([k, x]) => `<key>${esc(k)}</key>${val(x)}`).join("")}</dict>`
  : `<string>${esc(v)}</string>`;

// "Alternate": Fusion Office shows up in Open With without taking over any file type.
const docType = (name, exts, role) => ({ CFBundleTypeName: name, CFBundleTypeRole: role, LSHandlerRank: "Alternate", CFBundleTypeExtensions: exts });

const plist = {
  CFBundleDevelopmentRegion: "en",
  CFBundleExecutable: "FusionOffice",
  CFBundleIdentifier: "in.nextgenfusion.fusionoffice.mac",
  CFBundleName: "Fusion Office",
  CFBundleDisplayName: "Fusion Office",
  CFBundleIconFile: "icon",
  CFBundlePackageType: "APPL",
  CFBundleShortVersionString: pkg.version,
  CFBundleVersion: String(pkg.build),
  CFBundleInfoDictionaryVersion: "6.0",
  LSMinimumSystemVersion: "13.0",
  LSApplicationCategoryType: "public.app-category.productivity",
  NSHighResolutionCapable: true,
  NSPrincipalClass: "NSApplication",
  NSHumanReadableCopyright: "© NextGen Fusion Tech",
  NSSupportsAutomaticTermination: false,
  NSCameraUsageDescription: "Fusion Office uses the camera for the webcam recorder, the QR code scanner and the photo tools you open.",
  NSMicrophoneUsageDescription: "Fusion Office uses the microphone for the voice and video recorders you open.",
  // The tools are served from the app's own local server; the video player can also play http links.
  NSAppTransportSecurity: { NSAllowsLocalNetworking: true, NSAllowsArbitraryLoadsInWebContent: true },
  CFBundleDocumentTypes: [
    docType("PDF document", ["pdf"], "Viewer"),
    docType("Office document", Object.values(EDITORS).flat(), "Editor"),
    docType("Video or audio", MEDIA, "Viewer"),
    docType("Document or image", VIEWER.filter((e) => e !== "pdf"), "Viewer"),
  ],
};

process.stdout.write(`<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">${val(plist)}</plist>
`);
