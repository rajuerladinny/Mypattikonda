//! Site search that runs in the visitor's browser (WebAssembly).
//!
//! The page hands over the town's index once (shops, places, bus routes, the site's own pages) and every
//! key press is answered on the phone: no request per letter, so suggestions are instant and still work with
//! no signal. Spelling mistakes are forgiven, and Telugu, Kannada and English letters meet: "tamata",
//! "tomato" and "టమాటా" find each other, as do "pattikonda" and "పత్తికొండ".
//!
//! Index format (plain text, so no JSON parser is needed here): records separated by U+001E, fields by
//! U+001F. The first field is the record's id (returned as is); each other field starts with `T` (a name:
//! counts fully) or `K` (a keyword such as the category or locality: counts a little less).

use fuzzy::{key, normalise, score};
use std::cell::RefCell;

const KEYWORD_PENALTY: u32 = 15;
const INSIDE: u32 = 70; // fuzzy::score for "found inside a word"
const EACH_WORD_PENALTY: u32 = 10;

/// A sound-alike key that kept too little of what was typed ("qqqq" → "k") would match everything.
fn usable(k: &str) -> bool {
    k.chars().filter(|c| *c != ' ').count() >= 3
}

struct Text {
    title: bool,
    norm: String,
    key: String,
}

struct Record {
    id: String,
    texts: Vec<Text>,
}

pub struct Index {
    records: Vec<Record>,
}

impl Index {
    pub fn parse(raw: &str) -> Index {
        let records = raw
            .split('\u{1e}')
            .filter_map(|rec| {
                let mut fields = rec.split('\u{1f}');
                let id = fields.next()?.trim();
                if id.is_empty() {
                    return None;
                }
                let texts: Vec<Text> = fields
                    .filter_map(|f| {
                        let mut cs = f.chars();
                        let title = match cs.next()? {
                            'T' => true,
                            'K' => false,
                            _ => return None,
                        };
                        let body = cs.as_str();
                        let norm = normalise(body);
                        (!norm.is_empty()).then(|| Text {
                            title,
                            key: key(body),
                            norm,
                        })
                    })
                    .collect();
                (!texts.is_empty()).then(|| Record {
                    id: id.to_string(),
                    texts,
                })
            })
            .collect();
        Index { records }
    }

    pub fn len(&self) -> usize {
        self.records.len()
    }

    pub fn is_empty(&self) -> bool {
        self.records.is_empty()
    }

    fn best(r: &Record, qnorm: &str, qkey: &str) -> u32 {
        r.texts
            .iter()
            .map(|t| {
                // by sound: whole words and near-typos only; "rah" (rahu) inside "navabrahma" is not a match
                let by_sound = match score(qkey, &t.key) {
                    s if usable(qkey) && s != INSIDE => s,
                    _ => 0,
                };
                let s = score(qnorm, &t.norm).max(by_sound);
                if t.title {
                    s
                } else {
                    s.saturating_sub(KEYWORD_PENALTY)
                }
            })
            .max()
            .unwrap_or(0)
    }

    /// Ids of the best matches, best first, with their scores.
    pub fn search(&self, query: &str, limit: usize) -> Vec<(&str, u32)> {
        let qnorm = normalise(query);
        if qnorm.is_empty() {
            return Vec::new();
        }
        let qkey = key(query);
        let words: Vec<(String, String)> =
            qnorm.split(' ').map(|w| (w.to_string(), key(w))).collect();
        let mut found: Vec<(usize, u32)> = Vec::new();
        for (i, r) in self.records.iter().enumerate() {
            let mut s = Self::best(r, &qnorm, &qkey);
            if s == 0 && words.len() > 1 {
                // "doctor pattikonda", "bus kurnool": every word found somewhere in the record
                let each: Vec<u32> = words.iter().map(|(n, k)| Self::best(r, n, k)).collect();
                if each.iter().all(|&x| x > 0) {
                    s = each
                        .iter()
                        .min()
                        .unwrap()
                        .saturating_sub(EACH_WORD_PENALTY)
                        .max(1);
                }
            }
            if s > 0 {
                found.push((i, s));
            }
        }
        found.sort_by(|a, b| b.1.cmp(&a.1).then(a.0.cmp(&b.0)));
        found
            .into_iter()
            .take(limit)
            .map(|(i, s)| (self.records[i].id.as_str(), s))
            .collect()
    }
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

pub fn search_json(index: &Index, query: &str, limit: usize) -> String {
    let items: Vec<String> = index
        .search(query, limit)
        .into_iter()
        .map(|(id, s)| format!("{{\"id\":{},\"score\":{}}}", esc(id), s))
        .collect();
    format!("[{}]", items.join(","))
}

// ---------- WebAssembly interface ----------
// Strings go in as (pointer, length) of UTF-8 written into memory from `alloc`; results come back as one
// number, pointer << 32 | length, which the page reads and then frees with `dealloc`.

thread_local! {
    static INDEX: RefCell<Index> = const { RefCell::new(Index { records: Vec::new() }) };
}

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

unsafe fn read(ptr: *const u8, len: usize) -> String {
    String::from_utf8_lossy(std::slice::from_raw_parts(ptr, len)).into_owned()
}

fn give(s: String) -> u64 {
    let bytes = s.into_bytes().into_boxed_slice();
    let len = bytes.len();
    let ptr = Box::into_raw(bytes) as *mut u8 as usize;
    ((ptr as u64) << 32) | len as u64
}

/// Replace the index. Returns how many records it holds.
///
/// # Safety
/// The index must be `len` bytes of memory from `alloc`.
#[no_mangle]
pub unsafe extern "C" fn search_load(ptr: *const u8, len: usize) -> usize {
    let index = Index::parse(&read(ptr, len));
    let n = index.len();
    INDEX.with(|i| *i.borrow_mut() = index);
    n
}

/// # Safety
/// The query must be `len` bytes of memory from `alloc`.
#[no_mangle]
pub unsafe extern "C" fn search_query(ptr: *const u8, len: usize, limit: usize) -> u64 {
    let q = read(ptr, len);
    give(INDEX.with(|i| search_json(&i.borrow(), &q, limit)))
}

#[cfg(test)]
mod tests;
