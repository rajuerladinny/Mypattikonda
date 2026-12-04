//! Namma Metro journey planner for the Mana Ooru site.
//!
//! Runs in the visitor's browser as WebAssembly: station search that forgives typos ("majestc",
//! "silk board", "kr puram") and the quickest route between two stations, with where to change trains.
//! No server round trip, so it is instant and keeps working on a weak signal once the page has loaded.
//!
//! Times are estimates (about 2.2 minutes a station and 5 minutes to change), and the page says so.
//! Fares are not worked out here: the page links to BMRCL's own fare table.

mod data;

use data::{Line, ALIASES, LINES};
use std::cmp::Reverse;
use std::collections::BinaryHeap;

pub const MINUTES_PER_STOP: f64 = 2.2;
pub const MINUTES_TO_CHANGE: f64 = 5.0;

// ---------- the network ----------

/// Every station once, in the order first met, with the lines that stop there.
pub fn stations() -> Vec<(&'static str, Vec<&'static Line>)> {
    let mut out: Vec<(&'static str, Vec<&'static Line>)> = Vec::new();
    for line in LINES {
        for &s in line.stations {
            match out.iter_mut().find(|(n, _)| *n == s) {
                Some((_, lines)) => lines.push(line),
                None => out.push((s, vec![line])),
            }
        }
    }
    out
}

// ---------- search ----------

fn normalise(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    let mut space = true;
    for c in s.chars().flat_map(|c| c.to_lowercase()) {
        if c.is_alphanumeric() {
            out.push(c);
            space = false;
        } else if !space {
            out.push(' ');
            space = true;
        }
    }
    out.trim_end().to_string()
}

/// Edit distance that also counts two swapped letters as one mistake (Damerau–Levenshtein, restricted).
pub fn distance(a: &str, b: &str) -> usize {
    let a: Vec<char> = a.chars().collect();
    let b: Vec<char> = b.chars().collect();
    let (n, m) = (a.len(), b.len());
    let mut d = vec![vec![0usize; m + 1]; n + 1];
    for (i, row) in d.iter_mut().enumerate() {
        row[0] = i;
    }
    for (j, cell) in d[0].iter_mut().enumerate() {
        *cell = j;
    }
    for i in 1..=n {
        for j in 1..=m {
            let cost = usize::from(a[i - 1] != b[j - 1]);
            d[i][j] = (d[i - 1][j] + 1)
                .min(d[i][j - 1] + 1)
                .min(d[i - 1][j - 1] + cost);
            if i > 1 && j > 1 && a[i - 1] == b[j - 2] && a[i - 2] == b[j - 1] {
                d[i][j] = d[i][j].min(d[i - 2][j - 2] + 1);
            }
        }
    }
    d[n][m]
}

fn allowed_mistakes(len: usize) -> usize {
    match len {
        0..=3 => 0,
        4..=5 => 1,
        6..=9 => 2,
        _ => 3,
    }
}

/// How well `query` (normalised) matches `name` (normalised): 0 for no match, higher is better.
fn score(query: &str, name: &str) -> u32 {
    if query.is_empty() {
        return 0;
    }
    let compact_q: String = query.split(' ').collect();
    let compact_n: String = name.split(' ').collect();
    if name == query || compact_n == compact_q {
        return 100;
    }
    if name.starts_with(query) || compact_n.starts_with(&compact_q) {
        return 90;
    }
    let words: Vec<&str> = name.split(' ').collect();
    if words.iter().any(|w| w.starts_with(query)) {
        return 80;
    }
    if name.contains(query) || compact_n.contains(&compact_q) {
        return 70;
    }
    // typos: against each run of words with about as many letters as the query, and against its start
    let qlen = compact_q.chars().count();
    let max = allowed_mistakes(qlen);
    if max == 0 {
        return 0;
    }
    let mut best = usize::MAX;
    for i in 0..words.len() {
        let mut run = String::new();
        for w in &words[i..] {
            run.push_str(w);
            best = best.min(distance(&compact_q, &run));
            let prefix: String = run.chars().take(qlen).collect();
            if prefix.chars().count() == qlen {
                best = best.min(distance(&compact_q, &prefix) + 1);
            }
            if run.chars().count() > qlen + max {
                break;
            }
        }
    }
    if best <= max {
        60 - 10 * best as u32
    } else {
        0
    }
}

/// The stations that best match what was typed, best first.
pub fn search(query: &str, limit: usize) -> Vec<&'static str> {
    let q = normalise(query);
    let mut found: Vec<(u32, &'static str)> = Vec::new();
    let mut consider = |sc: u32, station: &'static str| {
        if sc == 0 {
            return;
        }
        match found.iter_mut().find(|(_, s)| *s == station) {
            Some(e) => e.0 = e.0.max(sc),
            None => found.push((sc, station)),
        }
    };
    for (name, _) in stations() {
        consider(score(&q, &normalise(name)), name);
    }
    for &(alias, station) in ALIASES {
        consider(score(&q, &normalise(alias)).saturating_sub(1), station);
    }
    found.sort_by(|a, b| b.0.cmp(&a.0).then(a.1.cmp(b.1)));
    found.into_iter().take(limit).map(|(_, s)| s).collect()
}

/// The station with exactly this name (as listed), or the single best match for what was typed.
pub fn find(name: &str) -> Option<&'static str> {
    stations()
        .into_iter()
        .map(|(n, _)| n)
        .find(|n| *n == name)
        .or_else(|| search(name, 1).into_iter().next())
}

// ---------- planning ----------

#[derive(Debug, Clone, PartialEq)]
pub struct Leg {
    pub line: &'static Line,
    pub from: &'static str,
    pub to: &'static str,
    pub towards: &'static str,
    pub stations: Vec<&'static str>, // every station on the leg, from and to included
}

impl Leg {
    pub fn stops(&self) -> usize {
        self.stations.len() - 1
    }
}

#[derive(Debug, Clone, PartialEq)]
pub struct Journey {
    pub legs: Vec<Leg>,
}

impl Journey {
    pub fn stops(&self) -> usize {
        self.legs.iter().map(Leg::stops).sum()
    }
    pub fn changes(&self) -> usize {
        self.legs.len().saturating_sub(1)
    }
    pub fn minutes(&self) -> u32 {
        (self.stops() as f64 * MINUTES_PER_STOP + self.changes() as f64 * MINUTES_TO_CHANGE).round()
            as u32
    }
}

/// The quickest journey from one station to another (Dijkstra over stations on each line, with a time
/// cost for changing lines). None when either station is unknown or they are the same.
pub fn plan(from: &str, to: &str) -> Option<Journey> {
    let (from, to) = (find(from)?, find(to)?);
    if from == to {
        return None;
    }
    // nodes: (line, position); costs in tenths of a minute so they stay whole numbers
    let ride = (MINUTES_PER_STOP * 10.0) as u32;
    let change = (MINUTES_TO_CHANGE * 10.0) as u32;
    let index: Vec<usize> = LINES
        .iter()
        .scan(0, |acc, l| {
            let start = *acc;
            *acc += l.stations.len();
            Some(start)
        })
        .collect();
    let total: usize = LINES.iter().map(|l| l.stations.len()).sum();
    let node = |li: usize, pos: usize| index[li] + pos;
    let at = |n: usize| -> (usize, usize) {
        let li = (0..LINES.len()).rev().find(|&i| index[i] <= n).unwrap();
        (li, n - index[li])
    };
    let mut cost = vec![u32::MAX; total];
    let mut prev = vec![usize::MAX; total];
    let mut heap = BinaryHeap::new();
    for (li, line) in LINES.iter().enumerate() {
        if let Some(pos) = line.stations.iter().position(|s| *s == from) {
            cost[node(li, pos)] = 0;
            heap.push(Reverse((0u32, node(li, pos))));
        }
    }
    let mut goal = None;
    while let Some(Reverse((c, n))) = heap.pop() {
        if c > cost[n] {
            continue;
        }
        let (li, pos) = at(n);
        let name = LINES[li].stations[pos];
        if name == to {
            goal = Some(n);
            break;
        }
        let mut next: Vec<(usize, u32)> = Vec::new();
        if pos > 0 {
            next.push((node(li, pos - 1), ride));
        }
        if pos + 1 < LINES[li].stations.len() {
            next.push((node(li, pos + 1), ride));
        }
        for (lj, other) in LINES.iter().enumerate() {
            if lj != li {
                if let Some(p) = other.stations.iter().position(|s| *s == name) {
                    next.push((node(lj, p), change));
                }
            }
        }
        for (m, w) in next {
            if c + w < cost[m] {
                cost[m] = c + w;
                prev[m] = n;
                heap.push(Reverse((c + w, m)));
            }
        }
    }
    // walk back, then split into one leg per line
    let mut path = vec![goal?];
    while prev[*path.last().unwrap()] != usize::MAX {
        path.push(prev[*path.last().unwrap()]);
    }
    path.reverse();
    let mut legs: Vec<Leg> = Vec::new();
    let mut i = 0;
    while i < path.len() {
        let (li, _) = at(path[i]);
        let mut j = i;
        while j + 1 < path.len() && at(path[j + 1]).0 == li {
            j += 1;
        }
        if j > i {
            let line = LINES[li];
            let names: Vec<&'static str> = path[i..=j]
                .iter()
                .map(|&n| line.stations[at(n).1])
                .collect();
            let forward = at(path[j]).1 > at(path[i]).1;
            let towards = if forward {
                line.stations[line.stations.len() - 1]
            } else {
                line.stations[0]
            };
            legs.push(Leg {
                line,
                from: names[0],
                to: names[names.len() - 1],
                towards,
                stations: names,
            });
        }
        i = j + 1;
    }
    Some(Journey { legs })
}

// ---------- JSON for the page ----------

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

pub fn stations_json() -> String {
    let lines: Vec<String> = LINES
        .iter()
        .map(|l| {
            let st: Vec<String> = l.stations.iter().map(|s| esc(s)).collect();
            format!(
                "{{\"id\":{},\"name\":{},\"colour\":{},\"stations\":[{}]}}",
                esc(l.id),
                esc(l.name),
                esc(l.colour),
                st.join(",")
            )
        })
        .collect();
    format!(
        "{{\"lines\":[{}],\"minutes_per_stop\":{},\"minutes_to_change\":{}}}",
        lines.join(","),
        MINUTES_PER_STOP,
        MINUTES_TO_CHANGE
    )
}

pub fn search_json(query: &str, limit: usize) -> String {
    let all = stations();
    let items: Vec<String> = search(query, limit)
        .into_iter()
        .map(|s| {
            let lines: Vec<String> = all
                .iter()
                .find(|(n, _)| *n == s)
                .map(|(_, ls)| ls.iter().map(|l| esc(l.id)).collect())
                .unwrap_or_default();
            format!("{{\"name\":{},\"lines\":[{}]}}", esc(s), lines.join(","))
        })
        .collect();
    format!("[{}]", items.join(","))
}

pub fn plan_json(from: &str, to: &str) -> String {
    match plan(from, to) {
        None => "{\"found\":false}".to_string(),
        Some(j) => {
            let legs: Vec<String> = j.legs.iter().map(|l| {
                let st: Vec<String> = l.stations.iter().map(|s| esc(s)).collect();
                format!("{{\"line\":{},\"line_name\":{},\"colour\":{},\"from\":{},\"to\":{},\"towards\":{},\"stops\":{},\"stations\":[{}]}}",
                        esc(l.line.id), esc(l.line.name), esc(l.line.colour), esc(l.from), esc(l.to), esc(l.towards), l.stops(), st.join(","))
            }).collect();
            format!("{{\"found\":true,\"from\":{},\"to\":{},\"stops\":{},\"changes\":{},\"minutes\":{},\"legs\":[{}]}}",
                    esc(j.legs[0].from), esc(j.legs[j.legs.len() - 1].to), j.stops(), j.changes(), j.minutes(), legs.join(","))
        }
    }
}

// ---------- WebAssembly interface ----------
// Strings go in as (pointer, length) of UTF-8 the page wrote into memory from `alloc`; results come back
// as one number, pointer << 32 | length, which the page reads and then frees with `dealloc`.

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

#[no_mangle]
pub extern "C" fn metro_stations() -> u64 {
    give(stations_json())
}

/// # Safety
/// The query must be `len` bytes of memory from `alloc`.
#[no_mangle]
pub unsafe extern "C" fn metro_search(ptr: *const u8, len: usize, limit: usize) -> u64 {
    give(search_json(&read(ptr, len), limit))
}

/// # Safety
/// Both names must be memory from `alloc` of the given lengths.
#[no_mangle]
pub unsafe extern "C" fn metro_plan(
    from: *const u8,
    from_len: usize,
    to: *const u8,
    to_len: usize,
) -> u64 {
    give(plan_json(&read(from, from_len), &read(to, to_len)))
}

#[cfg(test)]
mod tests;
