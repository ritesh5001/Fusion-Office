/**
 * Icon files. A .ico holds several sizes; modern browsers and Windows accept
 * PNG data inside it, so each size is simply an encoded PNG. Pure: tested in Node.
 */

export interface IconImage {
  /** Square size in pixels (1–256). */
  size: number;
  png: Uint8Array;
}

/** Pack PNGs into one .ico file (ICONDIR + ICONDIRENTRY per image + the PNG data). */
export function buildIco(images: IconImage[]): Uint8Array {
  const sorted = [...images].sort((a, b) => a.size - b.size);
  const head = 6 + 16 * sorted.length;
  const total = head + sorted.reduce((n, i) => n + i.png.length, 0);
  const out = new Uint8Array(total);
  const v = new DataView(out.buffer);
  v.setUint16(0, 0, true); // reserved
  v.setUint16(2, 1, true); // type: icon
  v.setUint16(4, sorted.length, true);
  let offset = head;
  sorted.forEach((img, k) => {
    const e = 6 + k * 16;
    out[e] = img.size >= 256 ? 0 : img.size; // 0 means 256
    out[e + 1] = img.size >= 256 ? 0 : img.size;
    out[e + 2] = 0; // no palette
    out[e + 3] = 0;
    v.setUint16(e + 4, 1, true); // colour planes
    v.setUint16(e + 6, 32, true); // bits per pixel
    v.setUint32(e + 8, img.png.length, true);
    v.setUint32(e + 12, offset, true);
    out.set(img.png, offset);
    offset += img.png.length;
  });
  return out;
}

/** Read the sizes listed in a .ico file (for checks). */
export function icoSizes(bytes: Uint8Array): number[] {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (v.getUint16(2, true) !== 1) return [];
  return Array.from({ length: v.getUint16(4, true) }, (_, k) => bytes[6 + k * 16] || 256);
}

export const FAVICON_SIZES = [16, 32, 48] as const;

/** Every launcher icon an iOS or Android app needs, with the file name the platform expects. */
export const APP_ICONS: { platform: "iOS" | "Android" | "Web"; name: string; size: number }[] = [
  { platform: "iOS", name: "ios/AppIcon-1024.png", size: 1024 },
  { platform: "iOS", name: "ios/AppIcon-180.png", size: 180 },
  { platform: "iOS", name: "ios/AppIcon-167.png", size: 167 },
  { platform: "iOS", name: "ios/AppIcon-152.png", size: 152 },
  { platform: "iOS", name: "ios/AppIcon-120.png", size: 120 },
  { platform: "iOS", name: "ios/AppIcon-87.png", size: 87 },
  { platform: "iOS", name: "ios/AppIcon-80.png", size: 80 },
  { platform: "iOS", name: "ios/AppIcon-76.png", size: 76 },
  { platform: "iOS", name: "ios/AppIcon-60.png", size: 60 },
  { platform: "iOS", name: "ios/AppIcon-58.png", size: 58 },
  { platform: "iOS", name: "ios/AppIcon-40.png", size: 40 },
  { platform: "iOS", name: "ios/AppIcon-29.png", size: 29 },
  { platform: "iOS", name: "ios/AppIcon-20.png", size: 20 },
  { platform: "Android", name: "android/mipmap-xxxhdpi/ic_launcher.png", size: 192 },
  { platform: "Android", name: "android/mipmap-xxhdpi/ic_launcher.png", size: 144 },
  { platform: "Android", name: "android/mipmap-xhdpi/ic_launcher.png", size: 96 },
  { platform: "Android", name: "android/mipmap-hdpi/ic_launcher.png", size: 72 },
  { platform: "Android", name: "android/mipmap-mdpi/ic_launcher.png", size: 48 },
  { platform: "Android", name: "android/playstore-icon.png", size: 512 },
  { platform: "Web", name: "web/icon-192.png", size: 192 },
  { platform: "Web", name: "web/icon-512.png", size: 512 },
];

/** The HTML tags and web manifest that go with a favicon set. */
export function faviconHtml(name = "My site", theme = "#ffffff"): { html: string; manifest: string } {
  return {
    html: [
      '<link rel="icon" href="/favicon.ico" sizes="48x48">',
      '<link rel="icon" type="image/png" sizes="32x32" href="/favicon-32x32.png">',
      '<link rel="icon" type="image/png" sizes="16x16" href="/favicon-16x16.png">',
      '<link rel="apple-touch-icon" href="/apple-touch-icon.png">',
      '<link rel="manifest" href="/site.webmanifest">',
      `<meta name="theme-color" content="${theme}">`,
    ].join("\n"),
    manifest: JSON.stringify(
      {
        name,
        short_name: name,
        icons: [
          { src: "/android-chrome-192x192.png", sizes: "192x192", type: "image/png" },
          { src: "/android-chrome-512x512.png", sizes: "512x512", type: "image/png" },
        ],
        theme_color: theme,
        background_color: theme,
        display: "standalone",
      },
      null,
      2,
    ),
  };
}
