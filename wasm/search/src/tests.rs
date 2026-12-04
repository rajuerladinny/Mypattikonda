use super::*;

fn rec(id: &str, fields: &[&str]) -> String {
    std::iter::once(id)
        .chain(fields.iter().copied())
        .collect::<Vec<_>>()
        .join("\u{1f}")
}

fn index() -> Index {
    let raw = [
        rec(
            "p:/places/govt-hospital",
            &[
                "TGovernment Hospital",
                "Tప్రభుత్వ ఆసుపత్రి",
                "KHospitals",
                "Kఆసుపత్రులు",
                "KPattikonda",
            ],
        ),
        rec(
            "p:/shops/sri-sai-medicals",
            &[
                "TSri Sai Medicals",
                "Tశ్రీ సాయి మెడికల్స్",
                "KMedical shops",
                "KBus stand road",
            ],
        ),
        rec(
            "b:/buses/kurnool",
            &["TPattikonda to Kurnool", "Tపత్తికొండ నుంచి కర్నూలు", "KBus"],
        ),
        rec(
            "g:/market-prices",
            &["TMarket prices", "Tమార్కెట్ ధరలు", "KTomato", "Kటమాటా", "Kmandi"],
        ),
        rec("g:/timings", &["TRahu kalam today", "Tనేటి రాహుకాలం"]),
        rec("g:/metro", &["TNamma Metro route", "Tನಮ್ಮ ಮೆಟ್ರೋ ಮಾರ್ಗ"]),
        rec(
            "p:/visit/alampur",
            &["TJogulamba Temple", "KNavabrahma temples"],
        ),
    ]
    .join("\u{1e}");
    Index::parse(&raw)
}

fn first(q: &str) -> String {
    index()
        .search(q, 1)
        .first()
        .map(|(id, _)| id.to_string())
        .unwrap_or_default()
}

#[test]
fn parses_records_and_skips_junk() {
    let i = Index::parse(&format!(
        "{}\u{1e}\u{1e}bad\u{1e}{}",
        rec("a", &["TOne"]),
        rec("b", &["XNo kind"])
    ));
    assert_eq!(i.len(), 1);
}

#[test]
fn spelling_mistakes() {
    assert_eq!(first("hospitl"), "p:/places/govt-hospital");
    assert_eq!(first("medicls"), "p:/shops/sri-sai-medicals");
    assert_eq!(first("kurnol"), "b:/buses/kurnool");
    assert_eq!(first("rahukalam"), "g:/timings");
}

#[test]
fn across_scripts() {
    assert_eq!(first("ఆసుపత్రి"), "p:/places/govt-hospital");
    assert_eq!(first("aasupatri"), "p:/places/govt-hospital");
    assert_eq!(first("tamata"), "g:/market-prices"); // keyword in Telugu, typed in English letters
    assert_eq!(first("కర్నూలు"), "b:/buses/kurnool");
    assert_eq!(first("metro"), "g:/metro");
    assert_eq!(first("ಮೆಟ್ರೋ"), "g:/metro");
}

#[test]
fn several_words_each_found() {
    assert_eq!(first("hospital pattikonda"), "p:/places/govt-hospital");
    assert!(index().search("hospital mumbai", 5).is_empty());
}

#[test]
fn names_beat_keywords() {
    let idx = index();
    let hits = idx.search("bus", 5);
    assert_eq!(hits[0].0, "b:/buses/kurnool");
    assert!(hits
        .iter()
        .any(|(id, _)| *id == "p:/shops/sri-sai-medicals")); // "Bus stand road" keyword
    assert!(hits[0].1 > hits[1].1);
}

#[test]
fn sound_alike_is_not_found_inside_other_words() {
    let idx = index();
    let hits = idx.search("rahu", 5);
    assert_eq!(hits.len(), 1);
    assert_eq!(hits[0].0, "g:/timings");
}

#[test]
fn nothing_for_nonsense_or_empty() {
    assert!(index().search("qqqqqq", 5).is_empty());
    assert!(index().search("  ", 5).is_empty());
    assert_eq!(
        search_json(&index(), "metro", 1),
        "[{\"id\":\"g:/metro\",\"score\":80}]"
    );
}
