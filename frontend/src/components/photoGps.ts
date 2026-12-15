/* Reads the position a phone camera wrote into a JPEG photo (EXIF GPS), on the device. The photo itself is never
   uploaded: only the latitude, longitude and accuracy are sent when an editor saves a place's position from it.
   Returns null when the photo has no GPS (many apps and browsers strip it when sharing; HEIC is not read). */

export type PhotoGps = { lat: number; lon: number; accuracy: number | null; taken: string | null };

export function readPhotoGps(buf: ArrayBuffer): PhotoGps | null {
  const v = new DataView(buf);
  if (v.byteLength < 4 || v.getUint16(0) !== 0xffd8) return null;
  let off = 2;
  while (off + 4 <= v.byteLength) {
    if (v.getUint8(off) !== 0xff) return null;
    const marker = v.getUint8(off + 1);
    const size = v.getUint16(off + 2);
    if (marker === 0xda || marker === 0xd9) return null; // image data starts: no EXIF before it
    if (marker === 0xe1 && off + 10 <= v.byteLength && v.getUint32(off + 4) === 0x45786966 && v.getUint16(off + 8) === 0) {
      return tiff(v, off + 10);
    }
    off += 2 + size;
  }
  return null;
}

function tiff(v: DataView, base: number): PhotoGps | null {
  try {
    const order = v.getUint16(base);
    if (order !== 0x4949 && order !== 0x4d4d) return null;
    const le = order === 0x4949;
    const u16 = (o: number) => v.getUint16(base + o, le);
    const u32 = (o: number) => v.getUint32(base + o, le);
    const entries = (ifd: number) => {
      const out = new Map<number, { type: number; count: number; at: number }>();
      const n = u16(ifd);
      for (let i = 0; i < n; i++) {
        const e = ifd + 2 + i * 12;
        const type = u16(e + 2), count = u32(e + 4);
        const bytes = count * ({ 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 7: 1, 9: 4, 10: 8 }[type] ?? 1);
        out.set(u16(e), { type, count, at: bytes > 4 ? u32(e + 8) : e + 8 });
      }
      return out;
    };
    const ascii = (t?: { count: number; at: number }) =>
      t ? String.fromCharCode(...Array.from({ length: t.count }, (_, i) => v.getUint8(base + t.at + i))).replace(/\0+$/, "") : null;
    const rational = (at: number) => { const d = u32(at + 4); return d ? u32(at) / d : NaN; };
    const ifd0 = entries(u32(4));
    const gpsAt = ifd0.get(0x8825);
    if (!gpsAt) return null;
    const gps = entries(u32(gpsAt.at));
    const dms = (tag: number) => {
      const t = gps.get(tag);
      if (!t || t.type !== 5 || t.count < 3) return NaN;
      return rational(t.at) + rational(t.at + 8) / 60 + rational(t.at + 16) / 3600;
    };
    let lat = dms(2), lon = dms(4);
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || (lat === 0 && lon === 0)) return null;
    if (ascii(gps.get(1)) === "S") lat = -lat;
    if (ascii(gps.get(3)) === "W") lon = -lon;
    const err = gps.get(31);
    const accuracy = err && err.type === 5 ? rational(err.at) : NaN;
    const exifAt = ifd0.get(0x8769);
    const taken = exifAt ? ascii(entries(u32(exifAt.at)).get(0x9003)) : ascii(ifd0.get(0x0132));
    return { lat, lon, accuracy: Number.isFinite(accuracy) ? accuracy : null, taken };
  } catch {
    return null; // a damaged or unusual file
  }
}
