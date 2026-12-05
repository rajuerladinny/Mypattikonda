use super::*;
use std::collections::HashSet;

fn decode(jpg: &[u8]) -> (Vec<u8>, u16, u16) {
    let mut d = jpeg_decoder::Decoder::new(jpg);
    let px = d.decode().expect("a valid JPEG");
    let info = d.info().unwrap();
    (px, info.width, info.height)
}

/// A test picture: smooth colour gradients with some sharp detail.
fn picture(w: u32, h: u32) -> Vec<u8> {
    let mut v = Vec::with_capacity((w * h * 4) as usize);
    for y in 0..h {
        for x in 0..w {
            let edge = if (x / 37 + y / 23) % 2 == 0 { 40 } else { 0 };
            v.extend_from_slice(&[(x * 200 / w) as u8 + edge, (y * 200 / h) as u8, ((x + y) * 120 / (w + h)) as u8 + edge, 255]);
        }
    }
    v
}

#[test]
fn huffman_tables_cover_every_symbol() {
    for (bits, vals) in [(&AC_LUMA_BITS, &AC_LUMA_VALS), (&AC_CHROMA_BITS, &AC_CHROMA_VALS)] {
        assert_eq!(bits.iter().map(|&b| b as usize).sum::<usize>(), 162);
        let mut want: HashSet<u8> = (0..16u8).flat_map(|r| (1..=10u8).map(move |s| r << 4 | s)).collect();
        want.extend([0x00, 0xf0]);
        assert_eq!(vals.iter().copied().collect::<HashSet<_>>(), want);
    }
}

#[test]
fn zigzag_order() {
    let z = zigzag();
    assert_eq!(&z[..10], &[0, 1, 8, 16, 9, 2, 3, 10, 17, 24]);
    assert_eq!(z[63], 63);
    assert_eq!(z.iter().copied().collect::<HashSet<_>>().len(), 64);
}

#[test]
fn quality_tables() {
    assert_eq!(scaled(&LUMA_Q, 50), LUMA_Q.map(|v| v as u16));
    assert!(scaled(&LUMA_Q, 100).iter().all(|&v| v == 1));
    assert!(scaled(&LUMA_Q, 10).iter().all(|&v| v <= 255));
}

#[test]
fn fit_keeps_shape_and_never_enlarges() {
    assert_eq!(fit(4000, 3000, 1600), (1600, 1200));
    assert_eq!(fit(3000, 4000, 1600), (1200, 1600));
    assert_eq!(fit(800, 600, 1600), (800, 600));
    assert_eq!(fit(10000, 3, 1600), (1600, 1));
}

#[test]
fn area_average_resize() {
    // A 4×2 picture of black and white columns halves to even grey.
    let mut px = Vec::new();
    for _ in 0..2 {
        for x in 0..4 {
            let v = if x % 2 == 0 { 0 } else { 255 };
            px.extend_from_slice(&[v, v, v, 255]);
        }
    }
    let out = resize(&px, 4, 2, 2, 1);
    assert!(out.iter().all(|&v| (127..=128).contains(&v)), "{out:?}");
    // Transparent pixels are shown on white.
    assert_eq!(resize(&[0, 0, 0, 0], 1, 1, 1, 1), vec![255, 255, 255]);
    // Uneven scale: every output pixel is an average of what it covers, so a flat colour stays flat.
    let flat: Vec<u8> = std::iter::repeat_n([90, 140, 30, 255], 7 * 5).flatten().collect();
    assert!(resize(&flat, 7, 5, 3, 2).chunks(3).all(|p| p == [90, 140, 30]));
}

#[test]
fn encoded_photo_decodes_close_to_the_original() {
    for (w, h) in [(64, 48), (101, 77), (1, 1), (17, 9)] {
        let px = picture(w, h);
        let rgb: Vec<u8> = px.chunks(4).flat_map(|p| [p[0], p[1], p[2]]).collect();
        let jpg = encode(&prepare(&rgb, w, h), 90);
        assert_eq!(&jpg[..2], &[0xff, 0xd8]);
        assert_eq!(&jpg[jpg.len() - 2..], &[0xff, 0xd9]);
        let (back, bw, bh) = decode(&jpg);
        assert_eq!((bw as u32, bh as u32), (w, h));
        let err: f64 = back.iter().zip(&rgb).map(|(&a, &b)| (a as f64 - b as f64).abs()).sum::<f64>() / rgb.len() as f64;
        assert!(err < 6.0, "{w}x{h}: mean error {err}");
    }
}

#[test]
fn lower_quality_is_smaller() {
    let px = picture(320, 240);
    let rgb: Vec<u8> = px.chunks(4).flat_map(|p| [p[0], p[1], p[2]]).collect();
    let prep = prepare(&rgb, 320, 240);
    let sizes: Vec<usize> = QUALITIES.iter().map(|&q| encode(&prep, q).len()).collect();
    assert!(sizes.windows(2).all(|w| w[0] > w[1]), "{sizes:?}");
}

#[test]
fn shrink_fits_the_target_and_carries_nothing_else() {
    // A noisy 2400×1800 picture (hard to compress) still ends up under 300 KB.
    let (w, h) = (2400u32, 1800u32);
    let mut px = picture(w, h);
    let mut seed = 12345u32;
    for (i, v) in px.iter_mut().enumerate() {
        if i % 4 != 3 {
            seed = seed.wrapping_mul(1_103_515_245).wrapping_add(12345);
            *v = v.wrapping_add((seed >> 27) as u8);
        }
    }
    let jpg = shrink(&px, w, h, 1600, 300_000);
    assert!(jpg.len() <= 300_000, "{}", jpg.len());
    let (_, bw, bh) = decode(&jpg);
    assert!(bw.max(bh) <= 1600 && bw.max(bh) >= MIN_SIDE as u16);
    assert!((bw as f64 / bh as f64 - 4.0 / 3.0).abs() < 0.01);
    // Only the JFIF header: no Exif (camera, location) segment.
    assert!(!jpg.windows(4).any(|s| s == b"Exif"));
    // A small, plain picture keeps its size and a high quality.
    let small = shrink(&picture(800, 600), 800, 600, 1600, 300_000);
    assert_eq!(decode(&small).1, 800);
}

#[test]
fn wasm_entry_point_checks_the_size() {
    // Packing a pointer in 32 bits only works in WebAssembly, so natively only the refusals are checked.
    let px = picture(16, 16);
    unsafe {
        assert_eq!(photo_shrink(px.as_ptr(), px.len(), 15, 16, 1600, 300_000), 0);
        assert_eq!(photo_shrink(px.as_ptr(), px.len(), 0, 16, 1600, 300_000), 0);
    }
}
