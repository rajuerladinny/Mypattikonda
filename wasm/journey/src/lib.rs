//! Bus and train journey planner across the Mana Ooru towns, in the visitor's browser (WebAssembly).
//!
//! The page hands over the network once (/api/journeys/network): places (towns and where their buses
//! go) and legs (one bus or train departure from one place to another, with its time, how long it takes
//! and the days it runs). Every question after that is answered on the phone, with no signal needed:
//! "Pattikonda to Srisailam, leaving after 6 am today" gives the earliest arrivals, with where to change.
//!
//! The search is a round-based connection scan: round k knows the earliest time each place can be
//! reached with at most k legs, so the fewest changes win when two journeys arrive together. A change
//! needs 10 minutes between buses and 15 when a train is involved (the bus stand and the station are
//! often apart). Journeys may run past midnight into the next day.
//!
//! Input format (no JSON parser, so the WebAssembly file stays small): records split by U+001E,
//! fields by U+001F.
//!   P id name_en name_local
//!   L from_id to_id depart_minutes duration_minutes estimated(0/1) mode(b/t) days_mask label ref
//! days_mask: bit d set = runs on weekday d (Monday = 0); 0 = every day.

use fuzzy::{key, normalise, score};
use std::cell::RefCell;

pub const MAX_LEGS: usize = 4;
pub const CHANGE_BUS: u32 = 10;
pub const CHANGE_TRAIN: u32 = 15;
const DAY: u32 = 1440;
const INF: u32 = u32::MAX;

#[derive(Debug, Clone)]
pub struct Place {
    pub id: String,
    pub name: String,
    pub local: String,
    norm: String,
    key: String,
}

#[derive(Debug, Clone, PartialEq)]
pub struct Leg {
    pub from: usize,
    pub to: usize,
    pub depart: u32,
    pub minutes: u32,
    pub estimated: bool,
    pub train: bool,
    pub days: u8,
    pub label: String,
    pub reference: String,
}

impl Leg {
    pub fn runs_on(&self, weekday: u32) -> bool {
        self.days == 0 || self.days & (1 << (weekday % 7)) != 0
    }
}

#[derive(Debug, Default)]
pub struct Network {
    pub places: Vec<Place>,
    pub legs: Vec<Leg>,
}

/// One leg of a planned journey, with times counted from midnight of the day asked about.
#[derive(Debug, Clone, PartialEq)]
pub struct Step {
    pub leg: usize,
    pub depart: u32,
    pub arrive: u32,
}

#[derive(Debug, Clone, PartialEq)]
pub struct Journey {
    pub steps: Vec<Step>,
}

impl Journey {
    pub fn depart(&self) -> u32 {
        self.steps[0].depart
    }
    pub fn arrive(&self) -> u32 {
        self.steps[self.steps.len() - 1].arrive
    }
    pub fn changes(&self) -> usize {
        self.steps.len() - 1
    }
}

fn mins(s: &str) -> Option<u32> {
    s.trim().parse().ok()
}

impl Network {
    pub fn parse(raw: &str) -> Network {
        let mut net = Network::default();
        let mut pending: Vec<Vec<&str>> = Vec::new();
        for rec in raw.split('\u{1e}') {
            let f: Vec<&str> = rec.split('\u{1f}').collect();
            match f.first().map(|s| s.trim()) {
                Some("P") if f.len() >= 3 && !f[1].trim().is_empty() => {
                    let name = f[2].trim().to_string();
                    let local = f.get(3).map(|s| s.trim()).unwrap_or("").to_string();
                    let both = format!("{} {}", name, local);
                    net.places.push(Place { id: f[1].trim().to_string(), norm: normalise(&both), key: key(&both), name, local });
                }
                Some("L") if f.len() >= 10 => pending.push(f),
                _ => {}
            }
        }
        for f in pending {
            let (Some(from), Some(to)) = (net.index(f[1]), net.index(f[2])) else { continue };
            let (Some(depart), Some(minutes)) = (mins(f[3]), mins(f[4])) else { continue };
            if from == to || depart >= DAY || minutes == 0 || minutes > 2 * DAY {
                continue;
            }
            net.legs.push(Leg {
                from,
                to,
                depart,
                minutes,
                estimated: f[5].trim() == "1",
                train: f[6].trim() == "t",
                days: f[7].trim().parse().unwrap_or(0),
                label: f[8].trim().to_string(),
                reference: f[9].trim().to_string(),
            });
        }
        net
    }

    pub fn index(&self, id: &str) -> Option<usize> {
        let id = id.trim();
        self.places.iter().position(|p| p.id == id)
    }

    /// Places matching what was typed, in English, Telugu or Kannada letters, best first.
    pub fn search(&self, query: &str, limit: usize) -> Vec<(usize, u32)> {
        let (q, k) = (normalise(query), key(query));
        if q.is_empty() {
            return Vec::new();
        }
        let mut hits: Vec<(usize, u32)> = self
            .places
            .iter()
            .enumerate()
            .filter_map(|(i, p)| {
                let s = score(&q, &p.norm).max(score(&k, &p.key));
                (s > 0).then_some((i, s))
            })
            .collect();
        hits.sort_by(|a, b| b.1.cmp(&a.1).then(self.places[a.0].name.cmp(&self.places[b.0].name)));
        hits.truncate(limit);
        hits
    }

    /// Every departure on the asked day and the next, as (leg, depart, arrive) in minutes from the asked midnight.
    fn timetable(&self, weekday: u32) -> Vec<(usize, u32, u32)> {
        let mut out = Vec::new();
        for day in 0..2u32 {
            for (i, l) in self.legs.iter().enumerate() {
                if l.runs_on(weekday + day) {
                    let d = day * DAY + l.depart;
                    out.push((i, d, d + l.minutes));
                }
            }
        }
        out.sort_by_key(|c| (c.1, c.2));
        out
    }

    fn change(&self, before: Option<usize>, next: usize) -> u32 {
        match before {
            None => 0,
            Some(b) if self.legs[b].train || self.legs[next].train => CHANGE_TRAIN,
            Some(_) => CHANGE_BUS,
        }
    }

    /// The earliest arrival leaving `from` at or after `after`, fewest changes when arrivals tie.
    pub fn earliest(&self, from: usize, to: usize, after: u32, weekday: u32) -> Option<Journey> {
        if from == to {
            return None;
        }
        let tt = self.timetable(weekday);
        let n = self.places.len();
        // arr[k][p]: earliest arrival at p with at most k legs; via[k][p]: the timetable entry that got there.
        let mut arr = vec![vec![INF; n]; MAX_LEGS + 1];
        let mut via: Vec<Vec<Option<usize>>> = vec![vec![None; n]; MAX_LEGS + 1];
        arr[0][from] = after;
        for k in 1..=MAX_LEGS {
            arr[k] = arr[k - 1].clone();
            via[k] = via[k - 1].clone();
            for (ti, &(leg, dep, arrive)) in tt.iter().enumerate() {
                let l = &self.legs[leg];
                let ready = arr[k - 1][l.from];
                if ready == INF {
                    continue;
                }
                let before = via[k - 1][l.from].map(|t| tt[t].0);
                if ready + self.change(before, leg) <= dep && arrive < arr[k][l.to] {
                    arr[k][l.to] = arrive;
                    via[k][l.to] = Some(ti);
                }
            }
        }
        let best = (1..=MAX_LEGS).filter(|&k| arr[k][to] != INF).min_by_key(|&k| (arr[k][to], k))?;
        let mut steps = Vec::new();
        let (mut place, mut k) = (to, best);
        while place != from {
            let ti = via[k][place]?;
            let (leg, dep, arrive) = tt[ti];
            steps.push(Step { leg, depart: dep, arrive });
            place = self.legs[leg].from;
            k -= 1;
        }
        steps.reverse();
        Some(Journey { steps })
    }

    /// Up to `count` journeys, each leaving after the one before, earliest first.
    pub fn plan(&self, from: usize, to: usize, after: u32, weekday: u32, count: usize) -> Vec<Journey> {
        let mut out: Vec<Journey> = Vec::new();
        let mut t = after;
        while out.len() < count && t < DAY + after {
            let Some(j) = self.earliest(from, to, t, weekday) else { break };
            t = j.depart() + 1;
            if j.depart() >= DAY + after {
                break;
            }
            // Leaving later and arriving no later is simply better: it replaces the earlier option.
            match out.last_mut() {
                Some(last) if last.arrive() >= j.arrive() => *last = j,
                _ => out.push(j),
            }
        }
        out
    }
}

// ---------- JSON out ----------

fn esc(s: &str) -> String {
    let mut o = String::with_capacity(s.len() + 2);
    for c in s.chars() {
        match c {
            '"' => o.push_str("\\\""),
            '\\' => o.push_str("\\\\"),
            c if (c as u32) < 0x20 => o.push_str(&format!("\\u{:04x}", c as u32)),
            c => o.push(c),
        }
    }
    o
}

pub fn hhmm(m: u32) -> String {
    format!("{:02}:{:02}", (m % DAY) / 60, m % 60)
}

pub fn places_json(net: &Network, query: &str, limit: usize) -> String {
    let items: Vec<String> = net
        .search(query, limit)
        .into_iter()
        .map(|(i, s)| {
            let p = &net.places[i];
            format!(r#"{{"id":"{}","name":"{}","local":"{}","score":{}}}"#, esc(&p.id), esc(&p.name), esc(&p.local), s)
        })
        .collect();
    format!("[{}]", items.join(","))
}

pub fn plan_json(net: &Network, from: &str, to: &str, after: u32, weekday: u32, count: usize) -> String {
    let (Some(a), Some(b)) = (net.index(from), net.index(to)) else { return "[]".into() };
    let items: Vec<String> = net
        .plan(a, b, after, weekday, count)
        .iter()
        .map(|j| {
            let steps: Vec<String> = j
                .steps
                .iter()
                .map(|s| {
                    let l = &net.legs[s.leg];
                    let (pf, pt) = (&net.places[l.from], &net.places[l.to]);
                    format!(
                        r#"{{"from":"{}","from_local":"{}","to":"{}","to_local":"{}","depart":"{}","arrive":"{}","depart_day":{},"arrive_day":{},"minutes":{},"mode":"{}","estimated":{},"label":"{}","ref":"{}"}}"#,
                        esc(&pf.name), esc(&pf.local), esc(&pt.name), esc(&pt.local),
                        hhmm(s.depart), hhmm(s.arrive), s.depart / DAY, s.arrive / DAY, l.minutes,
                        if l.train { "train" } else { "bus" }, l.estimated, esc(&l.label), esc(&l.reference)
                    )
                })
                .collect();
            format!(
                r#"{{"depart":"{}","arrive":"{}","arrive_day":{},"minutes":{},"changes":{},"estimated":{},"steps":[{}]}}"#,
                hhmm(j.depart()), hhmm(j.arrive()), j.arrive() / DAY, j.arrive() - j.depart(), j.changes(),
                j.steps.iter().any(|s| net.legs[s.leg].estimated), steps.join(",")
            )
        })
        .collect();
    format!("[{}]", items.join(","))
}

// ---------- WebAssembly interface (as in wasm/metro) ----------

thread_local! {
    static NET: RefCell<Network> = RefCell::new(Network::default());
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

/// Load the network; returns how many legs were understood.
/// # Safety
/// The text must be `len` bytes of memory from `alloc`.
#[no_mangle]
pub unsafe extern "C" fn journey_load(ptr: *const u8, len: usize) -> u32 {
    let net = Network::parse(&read(ptr, len));
    let n = net.legs.len() as u32;
    NET.with(|c| *c.borrow_mut() = net);
    n
}

/// # Safety
/// The query must be `len` bytes of memory from `alloc`.
#[no_mangle]
pub unsafe extern "C" fn journey_places(ptr: *const u8, len: usize, limit: usize) -> u64 {
    let q = read(ptr, len);
    give(NET.with(|c| places_json(&c.borrow(), &q, limit)))
}

/// # Safety
/// Both ids must be memory from `alloc` of the given lengths.
#[no_mangle]
pub unsafe extern "C" fn journey_plan(from: *const u8, from_len: usize, to: *const u8, to_len: usize, after: u32, weekday: u32, count: usize) -> u64 {
    let (a, b) = (read(from, from_len), read(to, to_len));
    give(NET.with(|c| plan_json(&c.borrow(), &a, &b, after, weekday, count)))
}

#[cfg(test)]
mod tests;
