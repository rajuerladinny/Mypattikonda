//! Namma Metro journey planner for the Mana Ooru site.
//!
//! Runs in the visitor's browser as WebAssembly: station search that forgives typos ("majestc",
//! "silk board", "kr puram") and the quickest route between two stations, with where to change trains.
//! No server round trip, so it is instant and keeps working on a weak signal once the page has loaded.
//!
//! Times are estimates (about 2.2 minutes a station and 5 minutes to change), and the page says so.
//! Fares are not worked out here: the page links to BMRCL's own fare table.

mod data;

use data::{Line, ALIASES, LINES, POSITIONS, VERSION};
use std::cmp::Reverse;

pub use fuzzy::distance;
use fuzzy::{normalise, score};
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

// ---------- where the stations are ----------

/// Distance in km between two points (haversine; the earth as a ball, close enough in a city).
pub fn km(lat1: f64, lon1: f64, lat2: f64, lon2: f64) -> f64 {
    let r = 6371.0_f64;
    let (p1, p2) = (lat1.to_radians(), lat2.to_radians());
    let dp = (lat2 - lat1).to_radians();
    let dl = (lon2 - lon1).to_radians();
    let a = (dp / 2.0).sin().powi(2) + p1.cos() * p2.cos() * (dl / 2.0).sin().powi(2);
    2.0 * r * a.sqrt().asin()
}

pub fn position(station: &str) -> Option<(f64, f64)> {
    POSITIONS
        .iter()
        .find(|(n, _, _)| *n == station)
        .map(|&(_, la, lo)| (la, lo))
}

/// The stations nearest a point, nearest first, with the distance in km (as the crow flies). Stations
/// whose position looks wrong (see `position_warnings`) are not offered until it is fixed.
pub fn nearest(lat: f64, lon: f64, n: usize) -> Vec<(&'static str, f64)> {
    let doubtful: Vec<&str> = position_warnings()
        .into_iter()
        .flat_map(|w| match w {
            Warning::Spacing { a, b, .. } => vec![a, b],
            Warning::NoPosition(_) => vec![],
        })
        .collect();
    let mut all: Vec<(&'static str, f64)> = POSITIONS
        .iter()
        .filter(|(s, _, _)| !doubtful.contains(s))
        .map(|&(s, la, lo)| (s, km(lat, lon, la, lo)))
        .collect();
    all.sort_by(|a, b| a.1.total_cmp(&b.1));
    all.truncate(n);
    all
}

/// Next stations on a line are normally 0.6 to 3 km apart. Outside 0.3 to 4.5 km, a position is probably
/// wrong (or a station is missing): the editor tab lists these for an admin to check.
pub const TOO_CLOSE_KM: f64 = 0.3;
pub const TOO_FAR_KM: f64 = 4.5;

#[derive(Debug, PartialEq)]
pub enum Warning {
    NoPosition(&'static str),
    Spacing {
        line: &'static str,
        a: &'static str,
        b: &'static str,
        km: f64,
    },
}

pub fn position_warnings() -> Vec<Warning> {
    let mut out: Vec<Warning> = stations()
        .into_iter()
        .filter(|(s, _)| position(s).is_none())
        .map(|(s, _)| Warning::NoPosition(s))
        .collect();
    for line in LINES {
        for pair in line.stations.windows(2) {
            if let (Some(a), Some(b)) = (position(pair[0]), position(pair[1])) {
                let d = km(a.0, a.1, b.0, b.1);
                if !(TOO_CLOSE_KM..=TOO_FAR_KM).contains(&d) {
                    out.push(Warning::Spacing {
                        line: line.id,
                        a: pair[0],
                        b: pair[1],
                        km: (d * 100.0).round() / 100.0,
                    });
                }
            }
        }
    }
    out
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
        "{{\"version\":{},\"lines\":[{}],\"minutes_per_stop\":{},\"minutes_to_change\":{}}}",
        esc(VERSION),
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

pub fn nearest_json(lat: f64, lon: f64, n: usize) -> String {
    let all = stations();
    let items: Vec<String> = nearest(lat, lon, n)
        .into_iter()
        .map(|(s, d)| {
            let lines: Vec<String> = all
                .iter()
                .find(|(x, _)| *x == s)
                .map(|(_, ls)| ls.iter().map(|l| esc(l.id)).collect())
                .unwrap_or_default();
            format!(
                "{{\"name\":{},\"km\":{},\"lines\":[{}]}}",
                esc(s),
                (d * 100.0).round() / 100.0,
                lines.join(",")
            )
        })
        .collect();
    format!("[{}]", items.join(","))
}

pub fn warnings_json() -> String {
    let items: Vec<String> = position_warnings()
        .into_iter()
        .map(|w| match w {
            Warning::NoPosition(s) => {
                format!("{{\"kind\":\"no_position\",\"station\":{}}}", esc(s))
            }
            Warning::Spacing { line, a, b, km } => format!(
                "{{\"kind\":\"spacing\",\"line\":{},\"a\":{},\"b\":{},\"km\":{}}}",
                esc(line),
                esc(a),
                esc(b),
                km
            ),
        })
        .collect();
    format!("[{}]", items.join(","))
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

#[no_mangle]
pub extern "C" fn metro_nearest(lat: f64, lon: f64, n: usize) -> u64 {
    give(nearest_json(lat, lon, n))
}

#[no_mangle]
pub extern "C" fn metro_warnings() -> u64 {
    give(warnings_json())
}

#[cfg(test)]
mod tests;
