/* Photos are made smaller on the phone before they are sent (wasm/photo, a small Rust program): a 5 MB camera
   picture becomes about 300 KB, so it goes up quickly on a slow connection. The browser decodes the picture
   (HEIC, WebP, the camera's rotation); Rust resizes it and writes a fresh JPEG, so nothing else from the file
   travels with it: no camera details, no location. If anything fails, the original file is sent as before
   (the server makes its own sizes anyway). */

import { useRef, useState } from "react";
import wasmUrl from "../wasm/photo.wasm?url";

type Exports = {
  memory: WebAssembly.Memory;
  alloc: (n: number) => number;
  dealloc: (p: number, n: number) => void;
  photo_shrink: (p: number, n: number, w: number, h: number, maxSide: number, target: number) => bigint;
};

export type ShrinkOptions = { maxSide?: number; target?: number };
/** Old photos and contest entries keep more detail. */
export const KEEP_DETAIL: ShrinkOptions = { maxSide: 2800, target: 1_200_000 };

let module: Promise<WebAssembly.Module> | null = null;

const shrinkable = (f: File) => /^image\/(jpeg|png|webp|heic|heif|avif|bmp)$/.test(f.type) || (!f.type && /\.(jpe?g|png|webp|heic|heif)$/i.test(f.name));

export async function shrinkPhoto(file: File, { maxSide = 1600, target = 300_000 }: ShrinkOptions = {}): Promise<File> {
  if (!shrinkable(file) || typeof createImageBitmap !== "function") return file;
  try {
    module ??= fetch(wasmUrl).then((r) => r.arrayBuffer()).then((b) => WebAssembly.compile(b));
    const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
    // The canvas first brings a huge picture down to 1.5× the size wanted (to keep memory low); Rust does the rest.
    const pre = Math.min(1, (maxSide * 1.5) / Math.max(bmp.width, bmp.height));
    const w = Math.max(1, Math.round(bmp.width * pre));
    const h = Math.max(1, Math.round(bmp.height * pre));
    const canvas = typeof OffscreenCanvas !== "undefined" ? new OffscreenCanvas(w, h) : Object.assign(document.createElement("canvas"), { width: w, height: h });
    const ctx = canvas.getContext("2d") as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null;
    if (!ctx) { bmp.close(); return file; }
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(bmp, 0, 0, w, h);
    bmp.close();
    const pixels = ctx.getImageData(0, 0, w, h).data;
    // A fresh instance each time, so its memory is let go once the photo is done.
    const instance = await WebAssembly.instantiate(await module, {});
    const x = instance.exports as unknown as Exports;
    const p = x.alloc(pixels.length);
    new Uint8Array(x.memory.buffer, p, pixels.length).set(pixels);
    const r = x.photo_shrink(p, pixels.length, w, h, maxSide, target);
    if (r === 0n) return file;
    const ptr = Number(r >> 32n);
    const len = Number(r & 0xffffffffn);
    const jpg = new Uint8Array(x.memory.buffer, ptr, len).slice();
    const name = (file.name.replace(/\.[^.]+$/, "") || "photo") + ".jpg";
    return new File([jpg], name, { type: "image/jpeg", lastModified: file.lastModified });
  } catch {
    return file;
  }
}

/** A photo chosen in a form, made smaller in the background. `busy` is true while it is being prepared. */
export function useShrunkPhoto(options?: ShrinkOptions) {
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const turn = useRef(0);
  const choose = (f: File | null) => {
    const mine = ++turn.current;
    setFile(f);
    setBusy(!!f);
    if (!f) return;
    void shrinkPhoto(f, options).then((small) => {
      if (mine !== turn.current) return;
      setFile(small);
      setBusy(false);
    });
  };
  return { file, choose, busy };
}
