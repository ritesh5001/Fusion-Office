/** Draws an SVG string onto a canvas and returns PNG bytes, for "Download PNG" on charts and previews. */
export function svgToPng(svg: string, scale = 2, smooth = true): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement("canvas");
      c.width = Math.max(1, Math.round(img.width * scale));
      c.height = Math.max(1, Math.round(img.height * scale));
      const ctx = c.getContext("2d");
      if (!ctx) return reject(new Error("This browser can't draw images."));
      ctx.imageSmoothingEnabled = smooth;
      ctx.drawImage(img, 0, 0, c.width, c.height);
      c.toBlob(async (b) => (b ? resolve(new Uint8Array(await b.arrayBuffer())) : reject(new Error("Couldn't make the PNG."))), "image/png");
    };
    img.onerror = () => reject(new Error("Couldn't draw the image."));
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  });
}

/** Canvas → PNG bytes. */
export function canvasToPng(c: HTMLCanvasElement): Promise<Uint8Array> {
  return new Promise((resolve, reject) => c.toBlob(async (b) => (b ? resolve(new Uint8Array(await b.arrayBuffer())) : reject(new Error("Couldn't make the PNG."))), "image/png"));
}

export const escapeXml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
