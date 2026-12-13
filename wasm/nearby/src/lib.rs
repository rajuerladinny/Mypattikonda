//! Private to the browser. IDs are per-query dictionary indices, not string hashes.
use std::cell::RefCell;

#[derive(Clone, Copy)]
struct Shop {
    index: u32,
    name: u32,
    kind: u32,
    lat: f64,
    lon: f64,
    distance: f64,
    relevance: u32,
}

#[derive(Default)]
struct Search {
    verified: Vec<(u32, f64, f64)>,
    results: Vec<Shop>,
    lat: f64,
    lon: f64,
    radius: f64,
}

thread_local! { static SEARCH: RefCell<Search> = RefCell::new(Search::default()); }

fn valid(lat: f64, lon: f64) -> bool {
    lat.abs() <= 90.0 && lon.abs() <= 180.0
}

#[no_mangle]
pub extern "C" fn distance_km(a: f64, b: f64, c: f64, d: f64) -> f64 {
    if !valid(a, b) || !valid(c, d) {
        return f64::INFINITY;
    }
    let h = ((c.to_radians() - a.to_radians()) / 2.0).sin().powi(2)
        + a.to_radians().cos() * c.to_radians().cos() * ((d - b).to_radians() / 2.0).sin().powi(2);
    12742.0 * h.clamp(0.0, 1.0).sqrt().asin()
}

#[no_mangle]
pub extern "C" fn begin(lat: f64, lon: f64, radius: f64) {
    SEARCH.with(|s| {
        *s.borrow_mut() = Search {
            lat,
            lon,
            radius,
            ..Search::default()
        }
    });
}

#[no_mangle]
pub extern "C" fn verified(name: u32, lat: f64, lon: f64) {
    SEARCH.with(|s| s.borrow_mut().verified.push((name, lat, lon)));
}

// A positive band is a conservative upper bound in km. Never assign a pin to it.
// Name 0 means the name alone is ambiguous (e.g. two branches of one dairy).
#[no_mangle]
pub extern "C" fn candidate(
    index: u32,
    name: u32,
    kind: u32,
    lat: f64,
    lon: f64,
    band: f64,
    relevance: u32,
) {
    SEARCH.with(|s| {
        let mut q = s.borrow_mut();
        let distance = if band > 0.0 {
            band
        } else {
            distance_km(q.lat, q.lon, lat, lon)
        };
        if !distance.is_finite() || !(distance <= q.radius) {
            return;
        }
        if name != 0
            && q.verified
                .iter()
                .any(|&(n, a, b)| n == name && (band > 0.0 || distance_km(a, b, lat, lon) < 0.15))
        {
            return;
        }
        q.results.push(Shop {
            index,
            name,
            kind,
            lat,
            lon,
            distance,
            relevance,
        });
    });
}

#[no_mangle]
pub extern "C" fn rank() -> u32 {
    SEARCH.with(|s| {
        let mut q = s.borrow_mut();
        q.results.sort_unstable_by(|a, b| {
            a.relevance
                .cmp(&b.relevance)
                .then_with(|| a.distance.total_cmp(&b.distance))
                .then_with(|| a.index.cmp(&b.index))
        });
        let mut keep = 0;
        for i in 0..q.results.len() {
            let item = q.results[i];
            if item.name != 0
                && valid(item.lat, item.lon)
                && q.results[..keep].iter().any(|prior| {
                    prior.kind == item.kind
                        && prior.name == item.name
                        && distance_km(item.lat, item.lon, prior.lat, prior.lon) < 0.025
                })
            {
                continue;
            }
            q.results[keep] = item;
            keep += 1;
        }
        q.results.truncate(keep);
        keep as u32
    })
}

#[no_mangle]
pub extern "C" fn index_at(i: u32) -> u32 {
    SEARCH.with(|s| {
        s.borrow()
            .results
            .get(i as usize)
            .map_or(u32::MAX, |x| x.index)
    })
}
#[no_mangle]
pub extern "C" fn distance_at(i: u32) -> f64 {
    SEARCH.with(|s| {
        s.borrow()
            .results
            .get(i as usize)
            .map_or(f64::INFINITY, |x| x.distance)
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn geography() {
        assert_eq!(distance_km(13., 77., 13., 77.), 0.);
        assert!((distance_km(0., 179.5, 0., -179.5) - 111.195).abs() < 0.001);
        assert!(!distance_km(91., 0., 0., 0.).is_finite());
    }
    #[test]
    fn prefer_verified_and_keep_distinct_branches() {
        begin(13., 77., 1.);
        verified(1, 13., 77.);
        for (i, lat) in [13.001, 13.003, 13.0031, 13.006, 13.02]
            .into_iter()
            .enumerate()
        {
            candidate(i as u32, 1, 1, lat, 77., 0., 0);
        }
        assert_eq!(rank(), 2);
        assert_eq!((index_at(0), index_at(1)), (1, 3));
    }
    #[test]
    fn bands_and_match_priority() {
        begin(0., 0., 1.);
        for (i, band) in [0.1, 1., 1.1, 0.1].into_iter().enumerate() {
            candidate(
                i as u32,
                0,
                2,
                f64::NAN,
                f64::NAN,
                band,
                if i == 1 { 0 } else { 1 },
            );
        }
        assert_eq!(rank(), 3);
        assert_eq!((index_at(0), index_at(1), index_at(2)), (1, 0, 3));
        begin(0., 0., 1.);
        assert_eq!(rank(), 0);
    }
}
