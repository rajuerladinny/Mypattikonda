//! Shrinks a photo on the phone before it is uploaded, so a 5 MB camera picture becomes about 300 KB
//! and goes up quickly on a slow connection.
//!
//! The browser decodes the picture (it knows HEIC, WebP and the camera's rotation) and hands over the
//! pixels; this resizes them with an area average (every source pixel counts, so no shimmer or jagged
//! edges) and writes a plain baseline JPEG. Nothing from the original file is copied over: no camera
//! details and no location. The quality is lowered step by step, then the size, until the photo fits.

use std::f32::consts::PI;

/// Qualities tried, best first.
const QUALITIES: [u8; 6] = [86, 80, 72, 64, 56, 48];
/// Never shrink the long side below this to meet the byte target.
const MIN_SIDE: u32 = 720;

// ---------- resize ----------

/// For each output pixel along one axis, the source pixels it covers and how much of each.
fn spans(src: u32, dst: u32) -> Vec<Vec<(usize, f32)>> {
    let scale = src as f32 / dst as f32;
    (0..dst)
        .map(|i| {
            let (a, b) = (i as f32 * scale, (i + 1) as f32 * scale);
            let mut out = Vec::new();
            let mut x = a.floor() as u32;
            while (x as f32) < b && x < src {
                let w = (b.min(x as f32 + 1.0) - a.max(x as f32)).max(0.0);
                if w > 0.0 {
                    out.push((x as usize, w / scale));
                }
                x += 1;
            }
            out
        })
        .collect()
}

/// RGBA (from the canvas) to RGB at the new size, averaging the area each new pixel covers.
pub fn resize(rgba: &[u8], w: u32, h: u32, nw: u32, nh: u32) -> Vec<u8> {
    let (w, h) = (w as usize, h as usize);
    let xs = spans(w as u32, nw);
    let ys = spans(h as u32, nh);
    // Rows first: h × nw × 3.
    let mut mid = vec![0f32; h * nw as usize * 3];
    for y in 0..h {
        let row = &rgba[y * w * 4..(y + 1) * w * 4];
        for (ox, span) in xs.iter().enumerate() {
            let mut acc = [0f32; 3];
            for &(sx, wt) in span {
                let p = &row[sx * 4..sx * 4 + 4];
                // A see-through pixel (PNG) is shown on white.
                let a = p[3] as f32 / 255.0;
                for c in 0..3 {
                    acc[c] += (p[c] as f32 * a + 255.0 * (1.0 - a)) * wt;
                }
            }
            mid[(y * nw as usize + ox) * 3..][..3].copy_from_slice(&acc);
        }
    }
    let nwu = nw as usize;
    let mut out = vec![0u8; nwu * nh as usize * 3];
    for (oy, span) in ys.iter().enumerate() {
        for x in 0..nwu * 3 {
            let mut acc = 0f32;
            for &(sy, wt) in span {
                acc += mid[sy * nwu * 3 + x] * wt;
            }
            out[oy * nwu * 3 + x] = acc.round().clamp(0.0, 255.0) as u8;
        }
    }
    out
}

/// The size that fits within `max_side` on the long side, never larger than the original.
pub fn fit(w: u32, h: u32, max_side: u32) -> (u32, u32) {
    let long = w.max(h);
    if long <= max_side {
        return (w.max(1), h.max(1));
    }
    let s = max_side as f64 / long as f64;
    (((w as f64 * s).round() as u32).max(1), ((h as f64 * s).round() as u32).max(1))
}

// ---------- JPEG ----------

const LUMA_Q: [u8; 64] = [
    16, 11, 10, 16, 24, 40, 51, 61, 12, 12, 14, 19, 26, 58, 60, 55, 14, 13, 16, 24, 40, 57, 69, 56, 14, 17, 22, 29, 51, 87, 80, 62,
    18, 22, 37, 56, 68, 109, 103, 77, 24, 35, 55, 64, 81, 104, 113, 92, 49, 64, 78, 87, 103, 121, 120, 101, 72, 92, 95, 98, 112, 100,
    103, 99,
];
const CHROMA_Q: [u8; 64] = [
    17, 18, 24, 47, 99, 99, 99, 99, 18, 21, 26, 66, 99, 99, 99, 99, 24, 26, 56, 99, 99, 99, 99, 99, 47, 66, 99, 99, 99, 99, 99, 99,
    99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99,
];

// The example Huffman tables from the JPEG standard (Annex K.3). The file carries them, so any decoder reads them.
const DC_LUMA_BITS: [u8; 16] = [0, 1, 5, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0];
const DC_CHROMA_BITS: [u8; 16] = [0, 3, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0];
const DC_VALS: [u8; 12] = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
const AC_LUMA_BITS: [u8; 16] = [0, 2, 1, 3, 3, 2, 4, 3, 5, 5, 4, 4, 0, 0, 1, 0x7d];
const AC_LUMA_VALS: [u8; 162] = [
    0x01, 0x02, 0x03, 0x00, 0x04, 0x11, 0x05, 0x12, 0x21, 0x31, 0x41, 0x06, 0x13, 0x51, 0x61, 0x07, 0x22, 0x71, 0x14, 0x32, 0x81, 0x91,
    0xa1, 0x08, 0x23, 0x42, 0xb1, 0xc1, 0x15, 0x52, 0xd1, 0xf0, 0x24, 0x33, 0x62, 0x72, 0x82, 0x09, 0x0a, 0x16, 0x17, 0x18, 0x19, 0x1a,
    0x25, 0x26, 0x27, 0x28, 0x29, 0x2a, 0x34, 0x35, 0x36, 0x37, 0x38, 0x39, 0x3a, 0x43, 0x44, 0x45, 0x46, 0x47, 0x48, 0x49, 0x4a, 0x53,
    0x54, 0x55, 0x56, 0x57, 0x58, 0x59, 0x5a, 0x63, 0x64, 0x65, 0x66, 0x67, 0x68, 0x69, 0x6a, 0x73, 0x74, 0x75, 0x76, 0x77, 0x78, 0x79,
    0x7a, 0x83, 0x84, 0x85, 0x86, 0x87, 0x88, 0x89, 0x8a, 0x92, 0x93, 0x94, 0x95, 0x96, 0x97, 0x98, 0x99, 0x9a, 0xa2, 0xa3, 0xa4, 0xa5,
    0xa6, 0xa7, 0xa8, 0xa9, 0xaa, 0xb2, 0xb3, 0xb4, 0xb5, 0xb6, 0xb7, 0xb8, 0xb9, 0xba, 0xc2, 0xc3, 0xc4, 0xc5, 0xc6, 0xc7, 0xc8, 0xc9,
    0xca, 0xd2, 0xd3, 0xd4, 0xd5, 0xd6, 0xd7, 0xd8, 0xd9, 0xda, 0xe1, 0xe2, 0xe3, 0xe4, 0xe5, 0xe6, 0xe7, 0xe8, 0xe9, 0xea, 0xf1, 0xf2,
    0xf3, 0xf4, 0xf5, 0xf6, 0xf7, 0xf8, 0xf9, 0xfa,
];
const AC_CHROMA_BITS: [u8; 16] = [0, 2, 1, 2, 4, 4, 3, 4, 7, 5, 4, 4, 0, 1, 2, 0x77];
const AC_CHROMA_VALS: [u8; 162] = [
    0x00, 0x01, 0x02, 0x03, 0x11, 0x04, 0x05, 0x21, 0x31, 0x06, 0x12, 0x41, 0x51, 0x07, 0x61, 0x71, 0x13, 0x22, 0x32, 0x81, 0x08, 0x14,
    0x42, 0x91, 0xa1, 0xb1, 0xc1, 0x09, 0x23, 0x33, 0x52, 0xf0, 0x15, 0x62, 0x72, 0xd1, 0x0a, 0x16, 0x24, 0x34, 0xe1, 0x25, 0xf1, 0x17,
    0x18, 0x19, 0x1a, 0x26, 0x27, 0x28, 0x29, 0x2a, 0x35, 0x36, 0x37, 0x38, 0x39, 0x3a, 0x43, 0x44, 0x45, 0x46, 0x47, 0x48, 0x49, 0x4a,
    0x53, 0x54, 0x55, 0x56, 0x57, 0x58, 0x59, 0x5a, 0x63, 0x64, 0x65, 0x66, 0x67, 0x68, 0x69, 0x6a, 0x73, 0x74, 0x75, 0x76, 0x77, 0x78,
    0x79, 0x7a, 0x82, 0x83, 0x84, 0x85, 0x86, 0x87, 0x88, 0x89, 0x8a, 0x92, 0x93, 0x94, 0x95, 0x96, 0x97, 0x98, 0x99, 0x9a, 0xa2, 0xa3,
    0xa4, 0xa5, 0xa6, 0xa7, 0xa8, 0xa9, 0xaa, 0xb2, 0xb3, 0xb4, 0xb5, 0xb6, 0xb7, 0xb8, 0xb9, 0xba, 0xc2, 0xc3, 0xc4, 0xc5, 0xc6, 0xc7,
    0xc8, 0xc9, 0xca, 0xd2, 0xd3, 0xd4, 0xd5, 0xd6, 0xd7, 0xd8, 0xd9, 0xda, 0xe2, 0xe3, 0xe4, 0xe5, 0xe6, 0xe7, 0xe8, 0xe9, 0xea, 0xf2,
    0xf3, 0xf4, 0xf5, 0xf6, 0xf7, 0xf8, 0xf9, 0xfa,
];

/// Natural (row-major) index of each coefficient in zig-zag order.
fn zigzag() -> [usize; 64] {
    let mut z = [0usize; 64];
    let mut i = 0;
    for s in 0..15usize {
        let cells: Vec<(usize, usize)> = (0..=s).filter(|&r| r < 8 && s - r < 8).map(|r| (r, s - r)).collect();
        // Even diagonals run up and to the right (row falling), odd ones down and to the left.
        let ordered: Vec<_> = if s % 2 == 0 { cells.into_iter().rev().collect() } else { cells };
        for (r, c) in ordered {
            z[i] = r * 8 + c;
            i += 1;
        }
    }
    z
}

/// The standard table scaled for a quality from 1 (smallest) to 100 (best), as libjpeg does.
pub fn scaled(base: &[u8; 64], quality: u8) -> [u16; 64] {
    let q = quality.clamp(1, 100) as u32;
    let s = if q < 50 { 5000 / q } else { 200 - 2 * q };
    let mut t = [0u16; 64];
    for (o, &b) in t.iter_mut().zip(base) {
        *o = ((b as u32 * s + 50) / 100).clamp(1, 255) as u16;
    }
    t
}

struct Huff {
    code: [u16; 256],
    len: [u8; 256],
}

fn huff(bits: &[u8; 16], vals: &[u8]) -> Huff {
    let mut h = Huff { code: [0; 256], len: [0; 256] };
    let (mut code, mut k) = (0u16, 0usize);
    for (l, &n) in bits.iter().enumerate() {
        for _ in 0..n {
            h.code[vals[k] as usize] = code;
            h.len[vals[k] as usize] = l as u8 + 1;
            code += 1;
            k += 1;
        }
        code <<= 1;
    }
    h
}

struct Bits {
    out: Vec<u8>,
    acc: u32,
    n: u32,
}

impl Bits {
    fn put(&mut self, value: u32, len: u32) {
        if len == 0 {
            return;
        }
        self.acc = (self.acc << len) | (value & ((1 << len) - 1));
        self.n += len;
        while self.n >= 8 {
            let b = (self.acc >> (self.n - 8)) as u8;
            self.out.push(b);
            if b == 0xff {
                self.out.push(0); // a data byte that looks like a marker is followed by zero
            }
            self.n -= 8;
        }
        self.acc &= (1 << self.n) - 1;
    }
    fn finish(mut self) -> Vec<u8> {
        if self.n > 0 {
            let pad = 8 - self.n;
            self.put((1 << pad) - 1, pad);
        }
        self.out
    }
}

/// A picture split into 8×8 blocks of DCT coefficients (Y full size, Cb and Cr at half size), worked out
/// once and then written at as many qualities as needed.
pub struct Prepared {
    width: u32,
    height: u32,
    mcus: (usize, usize),
    planes: [Vec<[f32; 64]>; 3],
    blocks_wide: [usize; 3],
}

fn dct(block: &[f32; 64], cos: &[[f32; 8]; 8]) -> [f32; 64] {
    let mut tmp = [0f32; 64];
    for y in 0..8 {
        for u in 0..8 {
            tmp[y * 8 + u] = (0..8).map(|x| block[y * 8 + x] * cos[u][x]).sum();
        }
    }
    let mut out = [0f32; 64];
    for v in 0..8 {
        for u in 0..8 {
            out[v * 8 + u] = (0..8).map(|y| tmp[y * 8 + u] * cos[v][y]).sum();
        }
    }
    out
}

pub fn prepare(rgb: &[u8], w: u32, h: u32) -> Prepared {
    let (wu, hu) = (w as usize, h as usize);
    let (mx, my) = (wu.div_ceil(16), hu.div_ceil(16));
    let (pw, ph) = (mx * 16, my * 16);
    // Full-size planes, padded by repeating the last row and column.
    let mut full = [vec![0f32; pw * ph], vec![0f32; pw * ph], vec![0f32; pw * ph]];
    for y in 0..ph {
        let sy = y.min(hu - 1);
        for x in 0..pw {
            let sx = x.min(wu - 1);
            let p = &rgb[(sy * wu + sx) * 3..][..3];
            let (r, g, b) = (p[0] as f32, p[1] as f32, p[2] as f32);
            let i = y * pw + x;
            full[0][i] = 0.299 * r + 0.587 * g + 0.114 * b - 128.0;
            full[1][i] = -0.168_736 * r - 0.331_264 * g + 0.5 * b;
            full[2][i] = 0.5 * r - 0.418_688 * g - 0.081_312 * b;
        }
    }
    let (cw, ch) = (pw / 2, ph / 2);
    let mut half = [vec![0f32; cw * ch], vec![0f32; cw * ch]];
    for (c, plane) in half.iter_mut().enumerate() {
        let src = &full[c + 1];
        for y in 0..ch {
            for x in 0..cw {
                let i = 2 * y * pw + 2 * x;
                plane[y * cw + x] = (src[i] + src[i + 1] + src[i + pw] + src[i + pw + 1]) / 4.0;
            }
        }
    }
    let mut cos = [[0f32; 8]; 8];
    for (u, row) in cos.iter_mut().enumerate() {
        let cu = if u == 0 { 1.0 / 2f32.sqrt() } else { 1.0 };
        for (x, c) in row.iter_mut().enumerate() {
            *c = 0.5 * cu * (((2 * x + 1) as f32 * u as f32 * PI) / 16.0).cos();
        }
    }
    let blocks = |plane: &[f32], pw: usize, ph: usize| -> Vec<[f32; 64]> {
        let mut out = Vec::with_capacity(pw / 8 * ph / 8);
        for by in 0..ph / 8 {
            for bx in 0..pw / 8 {
                let mut b = [0f32; 64];
                for y in 0..8 {
                    b[y * 8..y * 8 + 8].copy_from_slice(&plane[(by * 8 + y) * pw + bx * 8..][..8]);
                }
                out.push(dct(&b, &cos));
            }
        }
        out
    };
    let [y, _, _] = &full;
    Prepared {
        width: w,
        height: h,
        mcus: (mx, my),
        planes: [blocks(y, pw, ph), blocks(&half[0], cw, ch), blocks(&half[1], cw, ch)],
        blocks_wide: [pw / 8, cw / 8, cw / 8],
    }
}

fn magnitude(v: i32) -> (u32, u32) {
    let size = 32 - v.unsigned_abs().leading_zeros();
    let bits = if v < 0 { (v - 1) as u32 } else { v as u32 };
    (size, bits)
}

fn write_block(bits: &mut Bits, coef: &[f32; 64], q: &[u16; 64], zz: &[usize; 64], prev_dc: &mut i32, dc: &Huff, ac: &Huff) {
    let quant = |k: usize| (coef[zz[k]] / q[zz[k]] as f32).round() as i32;
    let d = quant(0);
    let (size, v) = magnitude(d - *prev_dc);
    *prev_dc = d;
    bits.put(dc.code[size as usize] as u32, dc.len[size as usize] as u32);
    bits.put(v, size);
    let mut run = 0u32;
    for k in 1..64 {
        let a = quant(k);
        if a == 0 {
            run += 1;
            continue;
        }
        while run >= 16 {
            bits.put(ac.code[0xf0] as u32, ac.len[0xf0] as u32);
            run -= 16;
        }
        let (size, v) = magnitude(a);
        let sym = ((run << 4) | size) as usize;
        bits.put(ac.code[sym] as u32, ac.len[sym] as u32);
        bits.put(v, size);
        run = 0;
    }
    if run > 0 {
        bits.put(ac.code[0] as u32, ac.len[0] as u32);
    }
}

fn segment(out: &mut Vec<u8>, marker: u8, body: &[u8]) {
    out.extend_from_slice(&[0xff, marker]);
    out.extend_from_slice(&((body.len() + 2) as u16).to_be_bytes());
    out.extend_from_slice(body);
}

/// A baseline JPEG (4:2:0) with only the picture in it.
pub fn encode(p: &Prepared, quality: u8) -> Vec<u8> {
    let zz = zigzag();
    let qt = [scaled(&LUMA_Q, quality), scaled(&CHROMA_Q, quality)];
    let mut out = vec![0xff, 0xd8];
    segment(&mut out, 0xe0, b"JFIF\0\x01\x01\x00\x00\x01\x00\x01\x00\x00");
    let mut dqt = Vec::new();
    for (id, t) in qt.iter().enumerate() {
        dqt.push(id as u8);
        dqt.extend(zz.iter().map(|&n| t[n] as u8));
    }
    segment(&mut out, 0xdb, &dqt);
    let mut sof = vec![8];
    sof.extend_from_slice(&(p.height as u16).to_be_bytes());
    sof.extend_from_slice(&(p.width as u16).to_be_bytes());
    sof.extend_from_slice(&[3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1]);
    segment(&mut out, 0xc0, &sof);
    let mut dht = Vec::new();
    for (class_id, b, v) in [
        (0x00u8, &DC_LUMA_BITS, &DC_VALS[..]),
        (0x10, &AC_LUMA_BITS, &AC_LUMA_VALS[..]),
        (0x01, &DC_CHROMA_BITS, &DC_VALS[..]),
        (0x11, &AC_CHROMA_BITS, &AC_CHROMA_VALS[..]),
    ] {
        dht.push(class_id);
        dht.extend_from_slice(b);
        dht.extend_from_slice(v);
    }
    segment(&mut out, 0xc4, &dht);
    segment(&mut out, 0xda, &[3, 1, 0x00, 2, 0x11, 3, 0x11, 0, 63, 0]);
    let (dcl, acl) = (huff(&DC_LUMA_BITS, &DC_VALS), huff(&AC_LUMA_BITS, &AC_LUMA_VALS));
    let (dcc, acc) = (huff(&DC_CHROMA_BITS, &DC_VALS), huff(&AC_CHROMA_BITS, &AC_CHROMA_VALS));
    let mut bits = Bits { out: Vec::with_capacity(p.planes[0].len() * 16), acc: 0, n: 0 };
    let mut dc = [0i32; 3];
    for my in 0..p.mcus.1 {
        for mx in 0..p.mcus.0 {
            for (dy, dx) in [(0, 0), (0, 1), (1, 0), (1, 1)] {
                let b = &p.planes[0][(my * 2 + dy) * p.blocks_wide[0] + mx * 2 + dx];
                write_block(&mut bits, b, &qt[0], &zz, &mut dc[0], &dcl, &acl);
            }
            for (c, prev) in dc.iter_mut().enumerate().skip(1) {
                let b = &p.planes[c][my * p.blocks_wide[c] + mx];
                write_block(&mut bits, b, &qt[1], &zz, prev, &dcc, &acc);
            }
        }
    }
    out.extend(bits.finish());
    out.extend_from_slice(&[0xff, 0xd9]);
    out
}

/// Resize to fit `max_side`, then find the best quality under `target` bytes; if even the lowest quality
/// is too big, make the photo smaller (down to MIN_SIDE) and try again.
pub fn shrink(rgba: &[u8], w: u32, h: u32, max_side: u32, target: usize) -> Vec<u8> {
    let mut side = max_side.max(1);
    loop {
        let (nw, nh) = fit(w, h, side);
        let prep = prepare(&resize(rgba, w, h, nw, nh), nw, nh);
        let mut last = Vec::new();
        for q in QUALITIES {
            last = encode(&prep, q);
            if last.len() <= target {
                return last;
            }
        }
        if nw.max(nh) <= MIN_SIDE {
            return last;
        }
        side = (nw.max(nh) * 4 / 5).max(MIN_SIDE);
    }
}

// ---------- WebAssembly ----------

#[no_mangle]
pub extern "C" fn alloc(len: usize) -> *mut u8 {
    let mut buf = Vec::<u8>::with_capacity(len.max(1));
    let ptr = buf.as_mut_ptr();
    std::mem::forget(buf);
    ptr
}

/// # Safety
/// `ptr` and `len` must come from `alloc` (or a result of this module) and be freed only once.
#[no_mangle]
pub unsafe extern "C" fn dealloc(ptr: *mut u8, len: usize) {
    drop(Vec::from_raw_parts(ptr, 0, len.max(1)));
}

/// The JPEG for `w`×`h` RGBA pixels, packed as pointer << 32 | length (free it with `dealloc`).
/// Returns 0 when the pixels don't match the size.
///
/// # Safety
/// `ptr` must point to `len` bytes from `alloc`.
#[no_mangle]
pub unsafe extern "C" fn photo_shrink(ptr: *const u8, len: usize, w: u32, h: u32, max_side: u32, target: u32) -> u64 {
    if w == 0 || h == 0 || len != w as usize * h as usize * 4 {
        return 0;
    }
    let rgba = std::slice::from_raw_parts(ptr, len);
    let mut jpg = shrink(rgba, w, h, max_side, target as usize);
    jpg.shrink_to_fit();
    let (p, n) = (jpg.as_mut_ptr() as u64, jpg.len() as u64);
    std::mem::forget(jpg);
    (p << 32) | n
}

#[cfg(test)]
mod tests;
