use super::*;

const PINK_STATIONS: &[&str] = data::PINK.stations;

#[test]
fn every_station_is_listed_once_and_interchanges_have_two_lines() {
    let all = stations();
    assert_eq!(all.len(), 37 + 32 + 16 + 6 - 3);
    let lines_at = |n: &str| all.iter().find(|(s, _)| *s == n).unwrap().1.len();
    assert_eq!(lines_at("Majestic (Kempegowda)"), 2);
    assert_eq!(lines_at("Rashtreeya Vidyalaya Road"), 2);
    assert_eq!(lines_at("Indiranagar"), 1);
    assert_eq!(lines_at("Jayadeva Hospital"), 2); // Yellow and Pink
}

#[test]
fn pink_line_changes_to_yellow_at_jayadeva() {
    let j = plan("Kalena Agrahara", "Electronic City").expect("route");
    assert_eq!(j.changes(), 1);
    assert_eq!(j.legs[0].to, "Jayadeva Hospital");
    assert_eq!(search("iimb", 1), vec!["Bilekahalli IIMB"]);
    assert_eq!(search("suddagunte", 1), vec!["SG Palya (Suddagunte Palya)"]);
    assert!(stations_json().starts_with("{\"version\":\"2026-11-14\""));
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

#[test]
fn nearest_station_to_a_point() {
    // a point a few hundred metres from Indiranagar station
    let near = nearest(12.9780, 77.6410, 3);
    assert_eq!(near[0].0, "Indiranagar");
    assert!(near[0].1 < 0.5);
    assert!(near[1].1 >= near[0].1 && near[2].1 >= near[1].1);
    assert!(km(12.9716, 77.5946, 12.9716, 77.5946) < 1e-9);
    assert!((km(12.0, 77.0, 13.0, 77.0) - 111.2).abs() < 0.5);
}

#[test]
fn suspicious_positions_are_flagged_for_an_admin() {
    let w = position_warnings();
    // the Pink Line's positions are all plausible: nothing flagged there
    let pink = |n: &str| PINK_STATIONS.contains(&n);
    assert!(!w.iter().any(|x| match x {
        Warning::NoPosition(s) => pink(s),
        Warning::Spacing { a, b, .. } => pink(a) && pink(b),
    }));
    assert!(w.contains(&Warning::NoPosition("Attiguppe")));
    assert!(w.contains(&Warning::NoPosition("Banashankari")));
    // Wikipedia gives South End Circle exactly Jayanagar's position: flagged
    assert!(w.iter().any(|x| matches!(
        x,
        Warning::Spacing {
            a: "South End Circle",
            b: "Jayanagar",
            ..
        }
    )));
    assert!(w.iter().any(|x| matches!(
        x,
        Warning::Spacing {
            a: "Konanakunte Cross",
            b: "Doddakallasandra",
            ..
        }
    )));
    assert!(warnings_json().contains("\"kind\":\"no_position\""));
    assert!(nearest_json(12.978, 77.641, 1).starts_with("[{\"name\":\"Indiranagar\",\"km\":"));
}

#[test]
fn doubtful_positions_are_not_offered_as_nearest() {
    let near: Vec<&str> = nearest(12.938237, 77.580076, 3)
        .into_iter()
        .map(|(s, _)| s)
        .collect();
    assert!(!near.contains(&"South End Circle") && !near.contains(&"Jayanagar"));
    assert_eq!(near[0], "Lalbagh");
}
