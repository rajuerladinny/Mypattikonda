//! The site's text matching, for the server (a small native program, `textkit`).
//!
//! The same engine as site search in the browser (`wasm/fuzzy`), used by the backend where words typed by
//! people have to meet words the site knows:
//!
//! - `fix`: the WhatsApp bot. Each word of a message is matched against the bot's vocabulary, so spelling
//!   mistakes ("kurnol", "wether") and Telugu typed in English letters ("tamata dhara") still reach the
//!   right answer.
//! - `mentions`: duplicate warnings. Which existing listings a "suggest a listing" message names, however it
//!   is spelt ("Sree Sai Medical" for "Sri Sai Medicals", or in Telugu letters).
//! - `pairs`: lost and found. Which "lost" and "found" posts share words about the item, across spellings
//!   and scripts ("purse" and "పర్సు", "mobail" and "mobile").

use fuzzy::{allowed_mistakes, distance, key, normalise, to_latin};

/// A word ready for comparing: as written (normalised) and as it sounds.
#[derive(Clone, Debug)]
pub struct Word {
    pub norm: String,
    pub key: String,
    /// first letter in English letters ("ప" → 'p')
    first: Option<char>,
}

impl Word {
    pub fn new(w: &str) -> Word {
        let norm = normalise(w);
        Word {
            first: to_latin(&norm).chars().next(),
            key: key(w).replace(' ', ""),
            norm,
        }
    }
}

/// Words of a text, two letters or more (digits on their own say nothing).
pub fn words(text: &str) -> Vec<Word> {
    normalise(text)
        .split(' ')
        .filter(|w| w.chars().count() >= 2 && !w.chars().all(|c| c.is_ascii_digit()))
        .map(Word::new)
        .collect()
}

fn latin(w: &str) -> bool {
    !w.chars().any(|c| ('\u{0C00}'..='\u{0CFF}').contains(&c))
}

/// How far apart two words are: 0 the same, 1 sounds the same, 2.. a typo or two; None not the same word.
///
/// `strict` is for changing what someone wrote (the bot acts on the result): the first letter must agree
/// ("fine" is not "pin" or "పిన్", though all sound like "pin" once f is read as ఫ), and across
/// scripts a short word must sound exactly the same ("very" is not వరి, paddy). Suggestions for an editor
/// (duplicates, lost and found) take the looser match: "purse" and "పర్సు".
pub fn word_cost(a: &Word, b: &Word, strict: bool) -> Option<usize> {
    if a.norm.is_empty() || b.norm.is_empty() {
        return None;
    }
    if a.norm == b.norm {
        return Some(0);
    }
    let len = a.key.chars().count().min(b.key.chars().count());
    // a key that kept too little of the word ("qqq" → "k") would meet everything
    if len < 3 {
        return None;
    }
    let same_script = latin(&a.norm) == latin(&b.norm);
    if strict && a.first != b.first {
        return None;
    }
    if a.key == b.key {
        return Some(1);
    }
    // a typo rarely changes a word's first sound ("rice" is not "price")
    if a.key.chars().next() != b.key.chars().next() {
        return None;
    }
    if strict && !same_script && len < 6 {
        return None;
    }
    let d = distance(&a.key, &b.key);
    (len >= 4 && d <= allowed_mistakes(len)).then_some(1 + d)
}

/// For each word, the vocabulary entry it was most likely meant to be, or None when it is already a
/// vocabulary word or nothing is close. Ties go to the earlier entry.
pub fn fix(vocab: &[&str], message: &[&str]) -> Vec<Option<String>> {
    let vocab: Vec<(&str, Word)> = vocab
        .iter()
        .filter(|v| !v.trim().is_empty())
        .map(|v| (*v, Word::new(v)))
        .collect();
    message
        .iter()
        .map(|m| {
            let w = Word::new(m);
            let mut best: Option<(usize, &str)> = None;
            for (v, vw) in &vocab {
                if let Some(c) = word_cost(&w, vw, true) {
                    if c == 0 {
                        return None;
                    }
                    if best.is_none_or(|(bc, _)| c < bc) {
                        best = Some((c, v));
                    }
                }
            }
            best.map(|(_, v)| v.to_string())
        })
        .collect()
}

/// Whether `text` names `name`: every word of the name (two letters or more) is in the text, in any
/// spelling. A name of one short word is too common to say anything ("Sai"), so it needs six letters.
pub fn mentions(text: &[Word], name: &str) -> bool {
    let nw = words(name);
    if nw.is_empty() || (nw.len() == 1 && nw[0].key.chars().count() < 6) {
        return false;
    }
    nw.iter()
        .all(|n| text.iter().any(|t| word_cost(t, n, false).is_some()))
}

/// Words that both texts have, in any spelling, as written in the first text. Each word of the second
/// text counts once.
pub fn common(a: &[Word], b: &[Word]) -> Vec<String> {
    let mut used = vec![false; b.len()];
    let mut out: Vec<String> = Vec::new();
    for w in a {
        if out.contains(&w.norm) {
            continue;
        }
        if let Some(j) = (0..b.len()).find(|&j| !used[j] && word_cost(w, &b[j], false).is_some()) {
            used[j] = true;
            out.push(w.norm.clone());
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    fn fixed(vocab: &[&str], msg: &str) -> Vec<Option<String>> {
        let ws: Vec<&str> = msg.split(' ').collect();
        fix(vocab, &ws)
    }

    const VOCAB: &[&str] = &[
        "bus",
        "price",
        "ధర",
        "weather",
        "tomato",
        "టమాటా",
        "kurnool",
        "doctor",
        "bank",
    ];

    #[test]
    fn spelling_mistakes_reach_the_word() {
        assert_eq!(
            fixed(VOCAB, "bus kurnol"),
            vec![None, Some("kurnool".into())]
        );
        assert_eq!(fixed(VOCAB, "wether"), vec![Some("weather".into())]);
        assert_eq!(fixed(VOCAB, "doctr"), vec![Some("doctor".into())]);
        assert_eq!(fixed(VOCAB, "prise"), vec![Some("price".into())]);
    }

    #[test]
    fn telugu_typed_in_english_letters() {
        assert_eq!(fixed(VOCAB, "dhara"), vec![Some("ధర".into())]);
        assert_eq!(fixed(VOCAB, "tamata"), vec![Some("టమాటా".into())]); // sounds the same
        assert_eq!(fixed(VOCAB, "కర్నూలు"), vec![Some("kurnool".into())]);
    }

    #[test]
    fn ordinary_words_stay() {
        for w in [
            "hello", "when", "is", "the", "next", "to", "sir", "ok", "thanks", "where", "rain",
            "sale", "rice",
        ] {
            assert_eq!(fixed(VOCAB, w), vec![None], "{w}");
        }
    }

    #[test]
    fn listing_named_in_a_message() {
        let msg = words("Please add Sree Sai Medical near the bus stand, phone 98480 12345");
        assert!(mentions(&msg, "Sri Sai Medicals"));
        assert!(mentions(
            &words("శ్రీ సాయి మెడికల్స్ కొత్తగా తెరిచారు"),
            "Sri Sai Medicals"
        ));
        assert!(!mentions(&msg, "Sai Ram Hospital"));
        assert!(!mentions(&msg, "Sai")); // too short to say anything
        assert!(mentions(
            &words("Lakshmi Narasimha Swamy temple timings"),
            "Lakshmi Narasimha Swamy Temple"
        ));
        assert!(!mentions(
            &words("my shop sells shoes"),
            "Sri Venkateswara Shoe Mart"
        ));
    }

    #[test]
    fn lost_and_found_across_spellings() {
        let lost = words("Lost black purse with mobail near market");
        let found = words("పర్సు దొరికింది, black colour, mobile inside");
        let c = common(&lost, &found);
        assert!(c.contains(&"purse".to_string()), "{c:?}");
        assert!(c.contains(&"black".to_string()));
        assert!(c.contains(&"mobail".to_string()));
        assert!(!c.contains(&"market".to_string()));
    }
}
