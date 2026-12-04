//! Padham, the daily word game, in the visitor's browser (WebAssembly).
//!
//! A Telugu or Kannada word is cut into its letters as people read them (aksharas: క్యా, రె, ట్ for
//! "క్యారెట్", not the code points underneath), shuffled the same way for everyone in the town that day,
//! with a few decoy letters from other words mixed in. Each tile also carries the letter in English letters
//! ("kyaa"), for players who read Telugu better spoken than written. A typed answer is accepted in either
//! script and with a small slip ("tamata", "tomato" spelt as it sounds), using the site's shared matching.

use fuzzy::{key, normalise, to_latin};

const FIELD: char = '\u{1f}';

fn indic(c: char) -> Option<u32> {
    let u = c as u32;
    match u {
        0x0C00..=0x0C7F => Some(u - 0x0C00),
        0x0C80..=0x0CFF => Some(u - 0x0C80),
        _ => None,
    }
}

fn is_consonant(c: char) -> bool {
    indic(c).is_some_and(|o| (0x15..=0x39).contains(&o) || o == 0x58 || o == 0x59 || o == 0x5A)
}

/// Signs that belong to the letter before them: vowel signs, virama, anusvara, visarga, nukta, joiners.
fn is_mark(c: char) -> bool {
    if c == '\u{200C}' || c == '\u{200D}' {
        return true;
    }
    indic(c)
        .is_some_and(|o| matches!(o, 0x00..=0x03 | 0x3C | 0x3E..=0x4D | 0x55 | 0x56 | 0x62 | 0x63))
}

const VIRAMA: u32 = 0x4D;

/// The letters of a word as people read them: "క్యారెట్" → ["క్యా", "రె", "ట్"]. English words are cut
/// into single letters; spaces are dropped.
pub fn aksharas(word: &str) -> Vec<String> {
    let mut out: Vec<String> = Vec::new();
    let mut after_virama = false;
    for c in word.chars() {
        if c.is_whitespace() {
            after_virama = false;
            continue;
        }
        let joins = match out.last() {
            None => false,
            Some(_) => is_mark(c) || (is_consonant(c) && after_virama),
        };
        if joins {
            out.last_mut().unwrap().push(c);
        } else {
            out.push(c.to_string());
        }
        // a virama followed by a joiner (ZWNJ) ends the letter: ...్‌ + next letter
        after_virama = indic(c) == Some(VIRAMA);
        if c == '\u{200C}' {
            after_virama = false;
        }
    }
    out
}

/// A small, fixed random sequence (xorshift), so every phone shuffles the same way for the same seed.
struct Rng(u64);

impl Rng {
    fn new(seed: &str) -> Rng {
        // FNV-1a of the seed; never zero
        let mut h: u64 = 0xcbf29ce484222325;
        for b in seed.bytes() {
            h ^= b as u64;
            h = h.wrapping_mul(0x100000001b3);
        }
        Rng(h | 1)
    }
    fn next(&mut self) -> u64 {
        let mut x = self.0;
        x ^= x << 13;
        x ^= x >> 7;
        x ^= x << 17;
        self.0 = x;
        x
    }
    fn below(&mut self, n: usize) -> usize {
        (self.next() % n as u64) as usize
    }
    fn shuffle<T>(&mut self, v: &mut [T]) {
        for i in (1..v.len()).rev() {
            let j = self.below(i + 1);
            v.swap(i, j);
        }
    }
}

#[derive(Debug, Clone, PartialEq)]
pub struct Tile {
    pub text: String,
    pub latin: String,
    /// position in the answer, or None for a decoy
    pub at: Option<usize>,
}

/// The puzzle: the word's letters plus `decoys` letters taken from `others`, shuffled by `seed` so the
/// tiles never start in the right order.
pub fn puzzle(word: &str, others: &[&str], decoys: usize, seed: &str) -> Vec<Tile> {
    let letters = aksharas(word);
    let mut rng = Rng::new(seed);
    let mut tiles: Vec<Tile> = letters
        .iter()
        .enumerate()
        .map(|(i, t)| Tile {
            text: t.clone(),
            latin: to_latin(t),
            at: Some(i),
        })
        .collect();
    // decoys: letters of other words that are not in this one
    let mut pool: Vec<String> = others
        .iter()
        .filter(|o| normalise(o) != normalise(word))
        .flat_map(|o| aksharas(o))
        .filter(|a| !letters.contains(a))
        .collect();
    pool.sort();
    pool.dedup();
    rng.shuffle(&mut pool);
    for t in pool.into_iter().take(decoys) {
        tiles.push(Tile {
            latin: to_latin(&t),
            text: t,
            at: None,
        });
    }
    if tiles.len() > 1 {
        for _ in 0..8 {
            rng.shuffle(&mut tiles);
            let solved = tiles
                .iter()
                .take(letters.len())
                .enumerate()
                .all(|(i, t)| t.at == Some(i));
            if !solved {
                break;
            }
        }
    }
    tiles
}

/// Whether a typed answer is the word: the same letters, the word in English letters, or a spelling that
/// sounds the same ("tamata" for టమాటా).
pub fn check(word: &str, typed: &str) -> bool {
    let (w, t) = (normalise(word), normalise(typed));
    if t.is_empty() {
        return false;
    }
    if w.replace(' ', "") == t.replace(' ', "") {
        return true;
    }
    let (kw, kt) = (key(word).replace(' ', ""), key(typed).replace(' ', ""));
    kw.chars().count() >= 2 && kw == kt
}

fn esc(s: &str) -> String {
    let mut out = String::with_capacity(s.len() + 2);
    out.push('"');
    for c in s.chars() {
        match c {
            '"' => out.push_str("\\\""),
            '\\' => out.push_str("\\\\"),
            c if (c as u32) < 0x20 => out.push_str(&format!("\\u{:04x}", c as u32)),
            c => out.push(c),
        }
    }
    out.push('"');
    out
}

pub fn puzzle_json(word: &str, others: &[&str], decoys: usize, seed: &str) -> String {
    let tiles: Vec<String> = puzzle(word, others, decoys, seed)
        .iter()
        .map(|t| {
            format!(
                "{{\"text\":{},\"latin\":{},\"at\":{}}}",
                esc(&t.text),
                esc(&t.latin),
                t.at.map_or("null".to_string(), |i| i.to_string())
            )
        })
        .collect();
    let latin: Vec<String> = aksharas(word).iter().map(|a| to_latin(a)).collect();
    format!(
        "{{\"length\":{},\"latin\":{},\"tiles\":[{}]}}",
        aksharas(word).len(),
        esc(&latin.join("")),
        tiles.join(",")
    )
}

// ---------- WebAssembly interface ----------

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

fn give(s: String) -> u64 {
    let bytes = s.into_bytes().into_boxed_slice();
    let len = bytes.len();
    let ptr = Box::into_raw(bytes) as *mut u8 as usize;
    ((ptr as u64) << 32) | len as u64
}

unsafe fn text(ptr: *const u8, len: usize) -> String {
    String::from_utf8_lossy(std::slice::from_raw_parts(ptr, len)).into_owned()
}

/// Input: word ␟ seed ␟ other words…  Output: JSON {length, latin, tiles: [{text, latin, at}]}.
///
/// # Safety
/// The input must be `len` bytes of memory from `alloc`.
#[no_mangle]
pub unsafe extern "C" fn game_puzzle(ptr: *const u8, len: usize, decoys: u32) -> u64 {
    let input = text(ptr, len);
    let mut f = input.split(FIELD);
    let word = f.next().unwrap_or("");
    let seed = f.next().unwrap_or("");
    let others: Vec<&str> = f.collect();
    give(puzzle_json(word, &others, decoys as usize, seed))
}

/// Input: word ␟ typed answer. Output: 1 when it is the word.
///
/// # Safety
/// The input must be `len` bytes of memory from `alloc`.
#[no_mangle]
pub unsafe extern "C" fn game_check(ptr: *const u8, len: usize) -> u32 {
    let input = text(ptr, len);
    let (word, typed) = input.split_once(FIELD).unwrap_or((&input, ""));
    u32::from(check(word, typed))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn letters_as_people_read_them() {
        assert_eq!(aksharas("క్యారెట్"), vec!["క్యా", "రె", "ట్"]);
        assert_eq!(aksharas("టమాటా"), vec!["ట", "మా", "టా"]);
        assert_eq!(aksharas("సింహం"), vec!["సిం", "హం"]);
        assert_eq!(aksharas("ఇంద్రధనుస్సు"), vec!["ఇం", "ద్ర", "ధ", "ను", "స్సు"]);
        assert_eq!(aksharas("నక్షత్రం"), vec!["న", "క్ష", "త్రం"]);
        assert_eq!(aksharas("ಬೆಕ್ಕು"), vec!["ಬೆ", "ಕ್ಕು"]);
        assert_eq!(aksharas("ಕಾಮನಬಿಲ್ಲು"), vec!["ಕಾ", "ಮ", "ನ", "ಬಿ", "ಲ್ಲು"]);
        assert_eq!(aksharas("ఆవు"), vec!["ఆ", "వు"]);
        assert_eq!(aksharas("bus"), vec!["b", "u", "s"]);
    }

    #[test]
    fn same_puzzle_for_everyone_never_already_solved() {
        let others = ["మామిడి", "ఏనుగు", "గొడుగు"];
        let a = puzzle("టమాటా", &others, 2, "pattikonda 2026-12-04");
        let b = puzzle("టమాటా", &others, 2, "pattikonda 2026-12-04");
        assert_eq!(a, b);
        assert_eq!(a.len(), 5);
        assert_eq!(a.iter().filter(|t| t.at.is_none()).count(), 2);
        assert!(!(a[0].at == Some(0) && a[1].at == Some(1) && a[2].at == Some(2)));
        // decoys are never letters of the answer
        assert!(a
            .iter()
            .filter(|t| t.at.is_none())
            .all(|t| !["ట", "మా", "టా"].contains(&t.text.as_str())));
        let c = puzzle("టమాటా", &others, 2, "pattikonda 2026-12-05");
        assert_ne!(a, c);
        assert_eq!(a.iter().find(|t| t.at == Some(1)).unwrap().latin, "maa");
    }

    #[test]
    fn typed_answers_in_either_script() {
        assert!(check("టమాటా", "టమాటా"));
        assert!(check("టమాటా", "tamata"));
        assert!(check("టమాటా", "Tamaataa"));
        assert!(check("ఏనుగు", "enugu"));
        assert!(check("ಬೆಕ್ಕು", "bekku"));
        assert!(!check("టమాటా", "మామిడి"));
        assert!(!check("టమాటా", ""));
        assert!(!check("ఆవు", "x"));
    }

    #[test]
    fn json_is_well_formed() {
        let j = puzzle_json("ఆవు", &["పులి"], 1, "s");
        assert!(j.starts_with("{\"length\":2,\"latin\":\"aavu\",\"tiles\":["));
        assert!(j.contains("\"at\":null"));
    }
}
