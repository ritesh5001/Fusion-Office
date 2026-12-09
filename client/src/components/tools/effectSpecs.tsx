"use client";

/** Whole-image pixel effects (lib/image/effects.ts). Each effect is one preset of the same run loop. */
import { formatFor, outputName, type Format } from "@/lib/image/encode";
import { GRAY_METHODS, type GrayMethod } from "@/lib/image/effects";
import type { ToolSpec } from "./ToolRunner";
import { Segmented, Slider } from "./controls";
import { FORMAT_OPTIONS, eachImage } from "./imageSpecs";

type OutFormat = "keep" | Format;

type GrayOpts = { method: GrayMethod; amount: number; format: OutFormat };

const grayscaleImage: ToolSpec<GrayOpts> = {
  action: "Make black and white",
  defaults: { method: "luma", amount: 100, format: "keep" },
  Options: ({ options: o, set }) => (
    <>
      <Segmented label="Grey tones" value={o.method} onChange={(method) => set({ method })} options={GRAY_METHODS} />
      <Slider label="Strength" value={o.amount} onChange={(amount) => set({ amount })} min={10} max={100} step={5} format={(v) => (v === 100 ? "Full black and white" : `${v}%, keeps some colour`)} />
      <Segmented label="Save as" value={o.format} onChange={(format) => set({ format })} options={FORMAT_OPTIONS()} />
    </>
  ),
  run: async (files, o, progress) => {
    const [{ render, exportCanvas, EMPTY_EDIT }, { grayscale }] = await Promise.all([import("@/lib/image/canvas"), import("@/lib/image/effects")]);
    return eachImage(files, progress, async (img, f) => {
      const canvas = render(img, EMPTY_EDIT);
      const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
      const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
      grayscale(pixels.data, o.method, o.amount / 100);
      ctx.putImageData(pixels, 0, 0);
      const format = o.format === "keep" ? formatFor(f.type) : o.format;
      return exportCanvas(canvas, outputName(f.name, format, "bw"), { format, quality: 0.92 });
    });
  },
};

export const EFFECT_SPECS = {
  "grayscale-image": grayscaleImage,
} as unknown as Record<string, ToolSpec<never>>;
