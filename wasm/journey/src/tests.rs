use super::*;

const R: char = '\u{1e}';
const F: char = '\u{1f}';

fn place(id: &str, en: &str, local: &str) -> String {
    format!("P{F}{id}{F}{en}{F}{local}{R}")
}

#[allow(clippy::too_many_arguments)]
fn leg(from: &str, to: &str, dep: &str, mins: u32, est: bool, mode: char, days: u8, label: &str) -> String {
    let (h, m) = dep.split_once(':').unwrap();
    let d = h.parse::<u32>().unwrap() * 60 + m.parse::<u32>().unwrap();
    format!("L{F}{from}{F}{to}{F}{d}{F}{mins}{F}{}{F}{mode}{F}{days}{F}{label}{F}ref-{from}-{to}-{dep}{R}", if est { 1 } else { 0 })
}

fn net() -> Network {
    let mut raw = String::new();
    for (id, en, te) in [("pattikonda", "Pattikonda", "పత్తికొండ"), ("kurnool", "Kurnool", "కర్నూలు"), ("gooty", "Gooty", "గుత్తి"),
        ("guntakal", "Guntakal", "గుంతకల్లు"), ("srisailam", "Srisailam", "శ్రీశైలం"), ("bengaluru", "Bengaluru", "ಬೆಂಗಳೂರು")] {
        raw.push_str(&place(id, en, te));
    }
    raw.push_str(&leg("pattikonda", "kurnool", "06:00", 120, false, 'b', 0, "Express"));
    raw.push_str(&leg("pattikonda", "kurnool", "09:00", 120, false, 'b', 0, "Express"));
    raw.push_str(&leg("kurnool", "srisailam", "08:05", 240, false, 'b', 0, "Ghat bus")); // 5 min after arrival: too tight
    raw.push_str(&leg("kurnool", "srisailam", "08:30", 240, false, 'b', 0, "Ghat bus"));
    raw.push_str(&leg("kurnool", "srisailam", "13:00", 240, false, 'b', 0, "Ghat bus"));
    raw.push_str(&leg("pattikonda", "gooty", "07:00", 60, true, 'b', 0, "Palle Velugu"));
    raw.push_str(&leg("gooty", "bengaluru", "08:10", 300, false, 't', 0b0011111, "12345 Express")); // weekdays only
    raw.push_str(&leg("gooty", "bengaluru", "08:20", 280, false, 't', 0, "11111 Daily")); // changes need 15 min with trains
    raw.push_str(&leg("guntakal", "bengaluru", "23:30", 360, false, 't', 0, "Night train"));
    raw.push_str(&leg("pattikonda", "guntakal", "21:00", 60, false, 'b', 0, "Night bus"));
    Network::parse(&raw)
}

fn ids(n: &Network, j: &Journey) -> Vec<String> {
    let mut out = vec![n.places[n.legs[j.steps[0].leg].from].id.clone()];
    out.extend(j.steps.iter().map(|s| n.places[n.legs[s.leg].to].id.clone()));
    out
}

#[test]
fn parses_places_and_legs() {
    let n = net();
    assert_eq!(n.places.len(), 6);
    assert_eq!(n.legs.len(), 10);
    assert!(n.legs.iter().any(|l| l.train && l.days == 0b0011111));
}

#[test]
fn bad_records_are_skipped() {
    let raw = format!("{}{}L{F}x{F}nowhere{F}60{F}30{F}0{F}b{F}0{F}?{F}?{R}L{F}x{F}x{F}60{F}30{F}0{F}b{F}0{F}?{F}?{R}garbage{R}",
        place("x", "X", ""), place("y", "Y", ""));
    let n = Network::parse(&raw);
    assert_eq!(n.places.len(), 2);
    assert!(n.legs.is_empty());
}

#[test]
fn one_change_with_enough_time() {
    let n = net();
    let (a, b) = (n.index("pattikonda").unwrap(), n.index("srisailam").unwrap());
    let j = n.earliest(a, b, 5 * 60, 0).unwrap();
    assert_eq!(ids(&n, &j), ["pattikonda", "kurnool", "srisailam"]);
    assert_eq!((hhmm(j.depart()), hhmm(j.arrive()), j.changes()), ("06:00".into(), "12:30".into(), 1));
}

#[test]
fn later_options_follow() {
    let n = net();
    let (a, b) = (n.index("pattikonda").unwrap(), n.index("srisailam").unwrap());
    let all = n.plan(a, b, 5 * 60, 0, 3);
    let times: Vec<(String, String)> = all.iter().map(|j| (hhmm(j.depart()), hhmm(j.arrive()))).collect();
    assert_eq!(times[0], ("06:00".into(), "12:30".into()));
    assert_eq!(times[1], ("09:00".into(), "17:00".into()));
}

#[test]
fn train_changes_need_fifteen_minutes_and_weekdays_count() {
    let n = net();
    let (a, b) = (n.index("pattikonda").unwrap(), n.index("bengaluru").unwrap());
    // Monday: the 08:10 is only 10 minutes after the bus, so the 08:20 is the one.
    let j = n.earliest(a, b, 6 * 60, 0).unwrap();
    assert_eq!(n.legs[j.steps[1].leg].label, "11111 Daily");
    // Estimated legs are flagged in the JSON.
    let js = plan_json(&n, "pattikonda", "bengaluru", 6 * 60, 0, 1);
    assert!(js.contains(r#""estimated":true"#) && js.contains(r#""mode":"train""#));
}

#[test]
fn runs_past_midnight() {
    let n = net();
    let (a, b) = (n.index("pattikonda").unwrap(), n.index("bengaluru").unwrap());
    let j = n.earliest(a, b, 20 * 60, 0).unwrap();
    assert_eq!(ids(&n, &j), ["pattikonda", "guntakal", "bengaluru"]);
    assert_eq!(j.arrive() / DAY, 1);
    assert!(plan_json(&n, "pattikonda", "bengaluru", 20 * 60, 0, 1).contains(r#""arrive_day":1"#));
}

#[test]
fn next_day_service_found_late_in_the_evening() {
    let n = net();
    let (a, b) = (n.index("pattikonda").unwrap(), n.index("srisailam").unwrap());
    let j = n.earliest(a, b, 22 * 60, 0).unwrap();
    assert_eq!(j.depart(), DAY + 6 * 60); // tomorrow's 06:00
}

#[test]
fn no_way_there() {
    let n = net();
    let (a, b) = (n.index("srisailam").unwrap(), n.index("pattikonda").unwrap());
    assert!(n.plan(a, b, 0, 0, 3).is_empty());
    assert_eq!(plan_json(&n, "srisailam", "nowhere", 0, 0, 3), "[]");
}

#[test]
fn search_in_any_script_and_with_typos() {
    let n = net();
    let first = |q: &str| n.places[n.search(q, 3)[0].0].id.clone();
    assert_eq!(first("kurnol"), "kurnool");
    assert_eq!(first("శ్రీశైలం"), "srisailam");
    assert_eq!(first("gutti"), "gooty");
    assert_eq!(first("ಬೆಂಗಳೂರು"), "bengaluru");
    assert!(n.search("", 3).is_empty());
}

#[test]
fn json_is_escaped() {
    let raw = format!("{}{}{}", place("a", "A \"quoted\"", ""), place("b", "B\\", ""), leg("a", "b", "10:00", 30, false, 'b', 0, "x"));
    let n = Network::parse(&raw);
    let js = plan_json(&n, "a", "b", 0, 0, 1);
    assert!(js.contains(r#"A \"quoted\""#) && js.contains(r#"B\\"#));
}
