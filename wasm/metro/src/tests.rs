use super::*;

#[test]
fn every_station_is_listed_once_and_interchanges_have_two_lines() {
    let all = stations();
    assert_eq!(all.len(), 37 + 32 + 16 - 2);
    let lines_at = |n: &str| all.iter().find(|(s, _)| *s == n).unwrap().1.len();
    assert_eq!(lines_at("Majestic (Kempegowda)"), 2);
    assert_eq!(lines_at("Rashtreeya Vidyalaya Road"), 2);
    assert_eq!(lines_at("Indiranagar"), 1);
}

#[test]
fn aliases_point_at_real_stations() {
    let all = stations();
    for (alias, station) in ALIASES {
        assert!(all.iter().any(|(s, _)| s == station), "{alias} → {station}");
    }
}

#[test]
fn search_forgives_typos_and_knows_other_names() {
    assert_eq!(search("majestc", 1), vec!["Majestic (Kempegowda)"]);
    assert_eq!(search("kempegowda", 1), vec!["Majestic (Kempegowda)"]);
    assert_eq!(search("silk board", 1), vec!["Central Silk Board"]);
    assert_eq!(search("KR Puram", 1), vec!["Krishnarajapura (KR Puram)"]);
    assert_eq!(search("indranagar", 1), vec!["Indiranagar"]);
    assert_eq!(search("yeshwantpur", 1), vec!["Yeshwanthpur"]);
    assert_eq!(search("whitefeild", 1), vec!["Whitefield (Kadugodi)"]);
    assert_eq!(search("ecity", 1), vec!["Electronic City"]);
    assert!(search("jaya", 6).contains(&"Jayanagar"));
    assert!(search("", 6).is_empty());
    assert!(search("zzzzzz", 6).is_empty());
}

#[test]
fn distance_counts_swaps_as_one() {
    assert_eq!(distance("hoodi", "hodoi"), 1);
    assert_eq!(distance("kitten", "sitting"), 3);
}

#[test]
fn same_line_trip() {
    let j = plan("Indiranagar", "MG Road").unwrap();
    assert_eq!(j.legs.len(), 1);
    assert_eq!(j.stops(), 3);
    assert_eq!(j.legs[0].towards, "Challaghatta");
    assert_eq!(j.changes(), 0);
    let back = plan("MG Road", "Indiranagar").unwrap();
    assert_eq!(back.legs[0].towards, "Whitefield (Kadugodi)");
}

#[test]
fn one_change_at_majestic() {
    let j = plan("Indiranagar", "Yeshwanthpur").unwrap();
    assert_eq!(j.changes(), 1);
    assert_eq!(j.legs[0].to, "Majestic (Kempegowda)");
    assert_eq!(j.legs[1].from, "Majestic (Kempegowda)");
    assert_eq!(j.legs[1].line.id, "green");
    assert_eq!(j.legs[1].towards, "Madavara");
}

#[test]
fn two_changes_to_electronic_city() {
    let j = plan("Whitefield", "Electronic City").unwrap();
    let ids: Vec<&str> = j.legs.iter().map(|l| l.line.id).collect();
    assert_eq!(ids, ["purple", "green", "yellow"]);
    assert_eq!(j.changes(), 2);
    assert_eq!(j.legs[2].from, "Rashtreeya Vidyalaya Road");
    assert_eq!(
        j.minutes(),
        (j.stops() as f64 * MINUTES_PER_STOP + 10.0).round() as u32
    );
}

#[test]
fn starting_at_an_interchange_needs_no_change() {
    let j = plan("Majestic", "Jayanagar").unwrap();
    assert_eq!(j.legs.len(), 1);
    assert_eq!(j.legs[0].line.id, "green");
}

#[test]
fn nothing_for_same_or_unknown_station() {
    assert!(plan("MG Road", "mg road").is_none());
    assert!(plan("MG Road", "qqqqqqq").is_none());
    assert_eq!(plan_json("MG Road", "qqqqqqq"), "{\"found\":false}");
}

#[test]
fn json_is_well_formed() {
    let s = plan_json("Hoodi", "Lalbagh");
    assert!(s.starts_with("{\"found\":true,\"from\":\"Hoodi\",\"to\":\"Lalbagh\""));
    assert!(s.contains("\"line\":\"green\""));
    assert!(stations_json().contains("\"Pantharapalya - Nayandahalli\""));
    assert_eq!(esc("a\"b\\c\n"), "\"a\\\"b\\\\c\\u000a\"");
    assert!(search_json("rv road", 1).contains("[\"green\",\"yellow\"]"));
}
