//! `textkit <op>`: reads one request on standard input, writes the answer on standard output.
//!
//! Plain text, so the backend needs no parser: sections are separated by U+001D, records by U+001E and
//! fields by U+001F (none of these can be typed by people, and the backend removes them from what it sends).
//!
//! - `fix`: vocabulary ␝ words of a message. Answer: for each word, the vocabulary entry it meant, or "".
//! - `mentions`: texts ␝ listings (id ␟ name ␟ other name…). Answer: for each text, the ids it names.
//! - `pairs [min]`: posts A (id ␟ text) ␝ posts B (id ␟ text). Answer: a ␟ b ␟ shared words…, one record
//!   for each pair sharing at least `min` words (default 2), most shared first.

use std::io::{Read, Write};
use textkit::{common, fix, mentions, words};

const SECTION: char = '\u{1d}';
const RECORD: char = '\u{1e}';
const FIELD: char = '\u{1f}';

fn records(section: &str) -> Vec<&str> {
    section.split(RECORD).filter(|r| !r.is_empty()).collect()
}

fn run(op: &str, arg: Option<&str>, input: &str) -> Result<String, String> {
    let mut sections = input.split(SECTION);
    let first = records(sections.next().unwrap_or(""));
    let second = records(sections.next().unwrap_or(""));
    let out: Vec<String> = match op {
        "fix" => fix(&first, &second)
            .into_iter()
            .map(Option::unwrap_or_default)
            .collect(),
        "mentions" => {
            let listings: Vec<(&str, Vec<&str>)> = second
                .iter()
                .filter_map(|r| {
                    let mut f = r.split(FIELD);
                    Some((f.next()?, f.collect()))
                })
                .collect();
            first
                .iter()
                .map(|text| {
                    let tw = words(text);
                    listings
                        .iter()
                        .filter(|(_, names)| names.iter().any(|n| mentions(&tw, n)))
                        .map(|(id, _)| *id)
                        .collect::<Vec<_>>()
                        .join(&FIELD.to_string())
                })
                .collect()
        }
        "pairs" => {
            let min: usize = arg.and_then(|a| a.parse().ok()).unwrap_or(2).max(1);
            let posts = |rs: &[&str]| -> Vec<(String, Vec<textkit::Word>)> {
                rs.iter()
                    .filter_map(|r| {
                        let (id, text) = r.split_once(FIELD)?;
                        Some((id.to_string(), words(text)))
                    })
                    .collect()
            };
            let (a, b) = (posts(&first), posts(&second));
            let mut found: Vec<(usize, String)> = Vec::new();
            for (ia, wa) in &a {
                for (ib, wb) in &b {
                    let c = common(wa, wb);
                    if c.len() >= min {
                        let mut rec = vec![ia.clone(), ib.clone()];
                        rec.extend(c.iter().cloned());
                        found.push((c.len(), rec.join(&FIELD.to_string())));
                    }
                }
            }
            found.sort_by_key(|x| std::cmp::Reverse(x.0)); // stable: ties keep the order given
            found.into_iter().map(|(_, r)| r).collect()
        }
        _ => return Err(format!("unknown op {op:?}: fix, mentions or pairs")),
    };
    Ok(out.join(&RECORD.to_string()))
}

fn main() {
    let args: Vec<String> = std::env::args().skip(1).collect();
    let mut input = String::new();
    if std::io::stdin().read_to_string(&mut input).is_err() {
        eprintln!("textkit: input is not UTF-8 text");
        std::process::exit(2);
    }
    match run(
        args.first().map(String::as_str).unwrap_or(""),
        args.get(1).map(String::as_str),
        &input,
    ) {
        Ok(out) => {
            let _ = std::io::stdout().write_all(out.as_bytes());
        }
        Err(e) => {
            eprintln!("textkit: {e}");
            std::process::exit(2);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::run;

    #[test]
    fn protocol() {
        assert_eq!(
            run("fix", None, "bus\u{1e}kurnool\u{1d}bas\u{1e}kurnol").unwrap(),
            "\u{1e}kurnool" // "bas" is too short to be sure of; "kurnol" meant Kurnool
        );
        assert_eq!(
            run(
                "mentions",
                None,
                "add Sree Sai Medical\u{1e}hello\u{1d}7\u{1f}Sri Sai Medicals\u{1f}శ్రీ సాయి మెడికల్స్\u{1e}9\u{1f}Raju Kirana"
            )
            .unwrap(),
            "7\u{1e}"
        );
        assert_eq!(
            run(
                "pairs",
                None,
                "1\u{1f}lost black purse\u{1d}2\u{1f}found purse, black\u{1e}3\u{1f}found keys"
            )
            .unwrap(),
            "1\u{1f}2\u{1f}black\u{1f}purse"
        );
        assert!(run("nope", None, "").is_err());
    }
}
