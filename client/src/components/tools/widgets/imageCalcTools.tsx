"use client";

/** What switching images to WebP or AVIF saves: CDN bandwidth, money and loading time. */
import { money } from "@/lib/tools/engines/finance";
import { fmt } from "@/lib/tools/engines/math";
import { calc, calcWidget, curPrefix, type Computed } from "./calcKit";

/**
 * Typical size reductions, from Google's WebP studies and published AVIF
 * comparisons: lossy WebP is 25–34% smaller than JPEG, lossless WebP 26%
 * smaller than PNG; AVIF is around 50% smaller than JPEG. PNG photos
 * re-encoded as lossy WebP/AVIF save far more, so "PNG (photos)" is listed apart.
 */
export const SAVINGS = {
  jpeg: { label: "JPG", webp: 0.3, avif: 0.5 },
  png: { label: "PNG (graphics, screenshots)", webp: 0.26, avif: 0.35 },
  pngPhoto: { label: "PNG (photos)", webp: 0.7, avif: 0.8 },
} as const;

const gb = (bytes: number) => bytes / 1e9;
const size = (bytes: number) => (bytes >= 1e12 ? `${fmt(bytes / 1e12, 2)} TB` : bytes >= 1e9 ? `${fmt(bytes / 1e9, 1)} GB` : `${fmt(bytes / 1e6, 0)} MB`);

const savings = calc({
  defaults: { cur: "USD", views: 500_000, images: 12, kb: 180, from: "jpeg", price: 0.08, hero: 350, mbps: 10 },
  fields: [
    { type: "currency", k: "cur" },
    { k: "views", label: "Page views a month", min: 0, decimals: 0, slider: false },
    { type: "row", fields: [{ k: "images", label: "Images per page", min: 0, decimals: 0, slider: { min: 1, max: 60 } }, { k: "kb", label: "Average image size", suffix: "KB", min: 1, decimals: 0, slider: { min: 10, max: 1000, step: 10 } }] },
    { type: "choice", k: "from", label: "Images are now", options: Object.entries(SAVINGS).map(([value, v]) => ({ value, label: v.label })) },
    { k: "price", label: "CDN price per GB", prefix: curPrefix, min: 0, decimals: 3, slider: false, hint: () => "Cloud CDNs charge about $0.02 to $0.12 per GB" },
    { type: "row", fields: [{ k: "hero", label: "Largest image (LCP)", suffix: "KB", min: 1, decimals: 0, slider: false }, { k: "mbps", label: "Visitor connection", suffix: "Mbps", min: 0.1, decimals: 1, slider: false }] },
  ],
  presets: [
    { label: "Blog", value: { views: 100_000, images: 6, kb: 150, from: "jpeg", hero: 250 } },
    { label: "Online shop", value: { views: 1_000_000, images: 30, kb: 120, from: "jpeg", hero: 300 } },
    { label: "Screenshots site", value: { views: 300_000, images: 10, kb: 400, from: "png", hero: 600 } },
  ],
  compute: (s): Computed => {
    const r = SAVINGS[s.from as keyof typeof SAVINGS] ?? SAVINGS.jpeg;
    const monthly = s.views * s.images * s.kb * 1000;
    const $ = (n: number) => money(n, String(s.cur), 2);
    const saved = (k: number) => monthly * k;
    const secs = (kb: number) => (kb * 8) / 1000 / Math.max(0.1, s.mbps);
    const heroSaved = (k: number) => secs(s.hero) - secs(s.hero * (1 - k));
    return {
      main: { label: "Saved with WebP, per year", value: $(gb(saved(r.webp)) * s.price * 12), hint: `${size(saved(r.webp))} less a month (${Math.round(r.webp * 100)}% smaller)` },
      cards: [
        { label: "Saved with AVIF, per year", value: $(gb(saved(r.avif)) * s.price * 12), hint: `${size(saved(r.avif))} less a month (${Math.round(r.avif * 100)}% smaller)` },
        { label: "Image traffic now", value: `${size(monthly)} a month`, hint: `${$(gb(monthly) * s.price)} a month` },
        { label: "LCP image loads faster by", value: `${fmt(heroSaved(r.webp), 2)} s (WebP)`, hint: `${fmt(heroSaved(r.avif), 2)} s with AVIF, on ${fmt(s.mbps, 1)} Mbps` },
      ],
      rows: [
        ["Current", `${size(monthly)} · ${$(gb(monthly) * s.price)} a month`],
        ["WebP", `${size(monthly - saved(r.webp))} · ${$(gb(monthly - saved(r.webp)) * s.price)} a month`],
        ["AVIF", `${size(monthly - saved(r.avif))} · ${$(gb(monthly - saved(r.avif)) * s.price)} a month`],
      ],
      formula: (
        <>
          <p>monthly image traffic = views × images per page × average size = {fmt(s.views, 0)} × {fmt(s.images, 0)} × {fmt(s.kb, 0)} KB = {size(monthly)}</p>
          <p className="mt-1">LCP download time = size × 8 ÷ speed = {fmt(s.hero, 0)} KB × 8 ÷ {fmt(s.mbps, 1)} Mbps = {fmt(secs(s.hero), 2)} s</p>
        </>
      ),
      note: (
        <p>
          Savings are typical figures (lossy WebP is about 25 to 34% smaller than JPG, AVIF about 50%); your images may do better or worse. Cached repeat visits cost nothing, so real CDN bills are often lower. Faster LCP (Largest Contentful Paint) helps Core Web Vitals, which Google uses in ranking.
        </p>
      ),
    };
  },
});

export default calcWidget({ "image-savings-calculator": savings });
