//! Text matching shared by the site's Rust engines (metro planner, site search).
//!
//! - `normalise`: lower case, punctuation to single spaces (Telugu and Kannada letters kept whole).
//! - `to_latin`: Telugu or Kannada script to English letters, so "పత్తికొండ" reads "pattikonda".
//! - `key`: a loose sound-alike spelling, so the many ways people write a name in English letters meet:
//!   "Tamata", "tomato" and "టమాటా" are close; "Seetharampalya" and "Sitarampalya" are the same.
//! - `score`: how well a typed query matches a name: exact, start, word start, inside, or with a few typos.

/// Lower case; anything that is not a letter or digit becomes one space.
pub fn normalise(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    let mut space = true;
    for c in s.chars().flat_map(|c| c.to_lowercase()) {
        // Telugu and Kannada vowel signs and the virama are marks, not letters: keep them inside the word.
        if c.is_alphanumeric() || ('\u{0C00}'..='\u{0CFF}').contains(&c) {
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

/// How many typos a query of this many letters may have.
pub fn allowed_mistakes(len: usize) -> usize {
    match len {
        0..=3 => 0,
        4..=5 => 1,
        6..=9 => 2,
        _ => 3,
    }
}

/// How well `query` matches `name` (both already normalised or keyed): 0 for no match, up to 100.
pub fn score(query: &str, name: &str) -> u32 {
    if query.is_empty() || name.is_empty() {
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

// ---------- Telugu and Kannada to English letters ----------
// Both scripts lay out their letters in the same order, Kannada 0x80 after Telugu, so one table serves both
// (offsets within the block).

fn consonant(off: u32) -> Option<&'static str> {
    Some(match off {
        0x15 => "k", 0x16 => "kh", 0x17 => "g", 0x18 => "gh", 0x19 => "n",
        0x1A => "ch", 0x1B => "chh", 0x1C => "j", 0x1D => "jh", 0x1E => "n",
        0x1F => "t", 0x20 => "th", 0x21 => "d", 0x22 => "dh", 0x23 => "n",
        0x24 => "t", 0x25 => "th", 0x26 => "d", 0x27 => "dh", 0x28 => "n",
        0x2A => "p", 0x2B => "ph", 0x2C => "b", 0x2D => "bh", 0x2E => "m",
        0x2F => "y", 0x30 | 0x31 => "r", 0x32 | 0x33 | 0x34 | 0x5E => "l", 0x35 => "v",
        0x36 | 0x37 => "sh", 0x38 => "s", 0x39 => "h",
        _ => return None,
    })
}

fn vowel(off: u32) -> Option<&'static str> {
    Some(match off {
        0x05 => "a", 0x06 => "aa", 0x07 => "i", 0x08 => "ii", 0x09 => "u", 0x0A => "uu",
        0x0B => "ru", 0x0E | 0x0F => "e", 0x10 => "ai", 0x12 | 0x13 => "o", 0x14 => "au",
        _ => return None,
    })
}

fn vowel_sign(off: u32) -> Option<&'static str> {
    Some(match off {
        0x3E => "aa", 0x3F => "i", 0x40 => "ii", 0x41 => "u", 0x42 => "uu", 0x43 | 0x44 => "ru",
        0x46 | 0x47 => "e", 0x48 => "ai", 0x4A | 0x4B => "o", 0x4C => "au",
        _ => return None,
    })
}

fn block(c: char) -> Option<u32> {
    let u = c as u32;
    match u {
        0x0C00..=0x0C7F => Some(u - 0x0C00),
        0x0C80..=0x0CFF => Some(u - 0x0C80),
        _ => None,
    }
}

/// Telugu or Kannada letters written in English letters ("బెంగళూరు" → "bengaluuru"); other text unchanged.
pub fn to_latin(s: &str) -> String {
    let chars: Vec<char> = s.chars().collect();
    let mut out = String::with_capacity(s.len() * 2);
    let mut inherent = false; // a consonant waiting for its vowel (the "a" it carries unless told otherwise)
    for (i, &c) in chars.iter().enumerate() {
        let Some(off) = block(c) else {
            if inherent {
                out.push('a');
                inherent = false;
            }
            out.push(c);
            continue;
        };
        if let Some(v) = vowel_sign(off) {
            out.push_str(v);
            inherent = false;
            continue;
        }
        if off == 0x4D {
            inherent = false; // virama: no vowel
            continue;
        }
        if matches!(off, 0x3C | 0x55 | 0x56) {
            continue; // nukta and length marks
        }
        if inherent {
            out.push('a');
            inherent = false;
        }
        if let Some(k) = consonant(off) {
            out.push_str(k);
            inherent = true;
        } else if let Some(v) = vowel(off) {
            out.push_str(v);
        } else if off == 0x02 || off == 0x01 {
            // anusvara: "m" before p, ph, b, bh, m; otherwise "n"
            let lip = chars.get(i + 1).and_then(|&n| block(n)).is_some_and(|n| (0x2A..=0x2E).contains(&n));
            out.push(if lip { 'm' } else { 'n' });
        } else if off == 0x03 {
            out.push('h');
        } else if (0x66..=0x6F).contains(&off) {
            out.push(char::from(b'0' + (off - 0x66) as u8));
        }
    }
    if inherent {
        out.push('a');
    }
    out
}

fn is_vowel(c: char) -> bool {
    matches!(c, 'a' | 'e' | 'i' | 'o' | 'u')
}

fn key_word(w: &str) -> String {
    // 1. letters that sound alike
    let mut s = String::with_capacity(w.len());
    let cs: Vec<char> = w.chars().collect();
    let mut i = 0;
    while i < cs.len() {
        let c = cs[i];
        let next = cs.get(i + 1).copied();
        match c {
            'c' if next == Some('h') => {
                s.push('C'); // "ch" (చ), kept apart from English c
                i += 2;
                while cs.get(i) == Some(&'h') {
                    i += 1;
                }
                continue;
            }
            'c' if next == Some('k') => s.push('k'),
            'c' if matches!(next, Some('e' | 'i' | 'y')) => s.push('s'),
            'c' => s.push('k'),
            'h' if s.chars().last().is_some_and(|p| "kgjtdpbsC".contains(p)) => {} // aspirates: kh, th, bh, sh…
            'w' => s.push('v'),
            'z' => s.push('j'),
            'q' => s.push('k'),
            'f' => s.push('p'),
            'x' => s.push_str("ks"),
            'y' if !next.is_some_and(is_vowel) && !s.is_empty() => s.push('i'),
            _ => s.push(c),
        }
        i += 1;
    }
    // 2. long vowels as short ("ee" in English spelling is a long i, "oo" a long u)
    let s = s.replace("ee", "i").replace("oo", "u");
    // 3. doubled letters once
    let mut out = String::with_capacity(s.len());
    for c in s.chars() {
        if out.chars().last() != Some(c) {
            out.push(c);
        }
    }
    let out = out.replace('C', "c");
    // 4. the "-u" Telugu and Kannada add at the end of a word ("roddu", "kurnoolu")
    if out.chars().count() > 3 && out.ends_with('u') {
        let prev = out.chars().rev().nth(1).unwrap();
        if !is_vowel(prev) {
            return out[..out.len() - 1].to_string();
        }
    }
    out
}

/// Loose sound-alike spelling of any text (English letters, Telugu or Kannada), word by word.
pub fn key(s: &str) -> String {
    let latin = normalise(&to_latin(&normalise(s)));
    latin.split(' ').filter(|w| !w.is_empty()).map(key_word).collect::<Vec<_>>().join(" ")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn telugu_and_kannada_in_english_letters() {
        assert_eq!(to_latin("పత్తికొండ"), "pattikonda");
        assert_eq!(to_latin("కర్నూలు"), "karnuulu");
        assert_eq!(to_latin("బెంగళూరు"), "bengaluuru");
        assert_eq!(to_latin("ಬೆಂಗಳೂರು"), "bengaluuru");
        assert_eq!(to_latin("సంపంగి"), "sampangi");
        assert_eq!(to_latin("ఆసుపత్రి"), "aasupatri");
        assert_eq!(to_latin("Shop 12"), "Shop 12");
    }

    #[test]
    fn spellings_meet() {
        assert_eq!(key("Pattikonda"), key("పత్తికొండ"));
        assert_eq!(key("Seetharampalya"), key("Sitarampalya"));
        assert_eq!(key("Bengaluru"), key("ಬೆಂಗಳೂರು"));
        assert!(distance(&key("Kurnool"), &key("కర్నూలు")) <= 1);
        assert_eq!(key("Chennai"), key("చెన్నై"));
        assert_eq!(key("clinic"), key("క్లినిక్"));
        assert_eq!(key("Whitefield"), key("vhitefield"));
        assert!(distance(&key("tomato"), &key("టమాటా")) <= 2);
        assert!(distance(&key("hospital"), &key("హాస్పిటల్")) <= 1);
    }

    #[test]
    fn normalise_keeps_indic_words_whole() {
        assert_eq!(normalise("పత్తికొండ, బస్టాండ్!"), "పత్తికొండ బస్టాండ్");
        assert_eq!(normalise("  MG-Road  "), "mg road");
    }

    #[test]
    fn scores() {
        assert_eq!(score("hoodi", "hoodi"), 100);
        assert_eq!(score("ban", "banashankari"), 90);
        assert_eq!(score("road", "mg road"), 80);
        assert_eq!(score("hospitl", "hospital"), 50);
        assert_eq!(score("zzzz", "hospital"), 0);
        assert_eq!(distance("kitten", "sitting"), 3);
        assert_eq!(distance("hoodi", "hodoi"), 1);
    }
}
