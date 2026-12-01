/** Small helpers for drawing shareable images (morning card, wish posters) on the phone. Drawing
 *  on the phone means Telugu uses the phone's own fonts and no image server is needed. */

// The site's own bundled fonts: English letters from DM Sans, Telugu letters from Noto Sans Telugu.
export const FONT = (weight: number, px: number) => `${weight} ${px}px "DM Sans Variable", "Noto Sans Telugu Variable", "Noto Sans Telugu", system-ui, sans-serif`;

/** Make sure the web fonts are loaded before drawing (canvas doesn't wait for them by itself). */
export async function ensureFonts(): Promise<void> {
  try {
    await Promise.all([400, 700, 800].flatMap((w) => [
      document.fonts.load(`${w} 40px "Noto Sans Telugu Variable"`, "తెలుగు శుభాకాంక్షలు"),
      document.fonts.load(`${w} 40px "DM Sans Variable"`, "Pattikonda"),
    ]));
    await document.fonts.ready;
  } catch { /* draw with whatever is available */ }
}

/** Draw text wrapped to `maxWidth`. Returns the y below the last line. */
export function wrapText(g: CanvasRenderingContext2D, text: string, x: number, y: number, maxWidth: number, lineHeight: number, maxLines = 6): number {
  const words = text.split(/\s+/).filter(Boolean);
  let line = "";
  let lines = 0;
  for (let i = 0; i < words.length; i++) {
    const test = line ? `${line} ${words[i]}` : words[i];
    if (g.measureText(test).width > maxWidth && line) {
      lines += 1;
      if (lines === maxLines) {
        let cut = line;
        while (cut && g.measureText(cut + "…").width > maxWidth) cut = cut.slice(0, -1);
        g.fillText(cut + "…", x, y);
        return y + lineHeight;
      }
      g.fillText(line, x, y);
      y += lineHeight;
      line = words[i];
    } else {
      line = test;
    }
  }
  if (line) { g.fillText(line, x, y); y += lineHeight; }
  return y;
}

/** Draw a single line, shrinking it with "…" if it is too wide. */
export function fitText(g: CanvasRenderingContext2D, text: string, x: number, y: number, maxWidth: number) {
  let t = text;
  if (g.measureText(t).width > maxWidth) {
    while (t && g.measureText(t + "…").width > maxWidth) t = t.slice(0, -1);
    t += "…";
  }
  g.fillText(t, x, y);
}

export function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous"; // photos on a separate storage address need CORS to be drawn
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

/** Draw an image cropped to fill a circle. */
export function drawCircleImage(g: CanvasRenderingContext2D, img: HTMLImageElement, cx: number, cy: number, r: number) {
  g.save();
  g.beginPath();
  g.arc(cx, cy, r, 0, Math.PI * 2);
  g.clip();
  const s = Math.max((2 * r) / img.width, (2 * r) / img.height);
  const w = img.width * s, h = img.height * s;
  g.drawImage(img, cx - w / 2, cy - h / 2, w, h);
  g.restore();
}

/** Share a canvas as an image file (WhatsApp, Instagram…), or return a download URL where sharing files isn't possible. */
export async function shareCanvas(canvas: HTMLCanvasElement, filename: string, text: string): Promise<string | null> {
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/png"));
  if (!blob) return null;
  const file = new File([blob], filename, { type: "image/png" });
  if (navigator.canShare?.({ files: [file] })) {
    await navigator.share({ files: [file], text }).catch(() => undefined);
    return null;
  }
  return URL.createObjectURL(blob);
}
