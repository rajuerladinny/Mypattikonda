"""A loose sound-alike spelling: "Apollo", "apolo", "అపోలో" and "ಅಪೋಲೋ" all become "apolo".

The same rules as `key` in wasm/fuzzy/src/lib.rs, which the phone uses. tests/test_soundkey.py holds both to one list
of examples (data/sound-examples.json); the Rust tests read it too. Change the two together.
"""

from __future__ import annotations

import re
import unicodedata

CONSONANTS = {0x15: "k", 0x16: "kh", 0x17: "g", 0x18: "gh", 0x19: "n", 0x1A: "ch", 0x1B: "chh", 0x1C: "j", 0x1D: "jh", 0x1E: "n",
              0x1F: "t", 0x20: "th", 0x21: "d", 0x22: "dh", 0x23: "n", 0x24: "t", 0x25: "th", 0x26: "d", 0x27: "dh", 0x28: "n",
              0x2A: "p", 0x2B: "ph", 0x2C: "b", 0x2D: "bh", 0x2E: "m", 0x2F: "y", 0x30: "r", 0x31: "r", 0x32: "l", 0x33: "l",
              0x34: "l", 0x5E: "l", 0x35: "v", 0x36: "sh", 0x37: "sh", 0x38: "s", 0x39: "h"}
VOWELS = {0x05: "a", 0x06: "aa", 0x07: "i", 0x08: "ii", 0x09: "u", 0x0A: "uu", 0x0B: "ru", 0x0E: "e", 0x0F: "e", 0x10: "ai",
          0x12: "o", 0x13: "o", 0x14: "au"}
SIGNS = {0x3E: "aa", 0x3F: "i", 0x40: "ii", 0x41: "u", 0x42: "uu", 0x43: "ru", 0x44: "ru", 0x46: "e", 0x47: "e", 0x48: "ai",
         0x4A: "o", 0x4B: "o", 0x4C: "au"}


def _block(c: str) -> int | None:
    u = ord(c)
    return u - 0x0C00 if 0x0C00 <= u <= 0x0C7F else u - 0x0C80 if 0x0C80 <= u <= 0x0CFF else None


def normalise(s: str) -> str:
    """Lower case; anything that is not a letter or digit becomes one space."""
    return " ".join("".join(c if c.isalnum() or _block(c) is not None else " " for c in s.lower()).split())


def to_latin(s: str) -> str:
    out: list[str] = []
    inherent = False  # a consonant waiting for its vowel
    for i, c in enumerate(s):
        off = _block(c)
        if off is None:
            out.append(("a" if inherent else "") + c)
            inherent = False
            continue
        if off in SIGNS:
            out.append(SIGNS[off])
            inherent = False
            continue
        if off == 0x4D:
            inherent = False
            continue
        if off in (0x3C, 0x55, 0x56):
            continue
        if inherent:
            out.append("a")
            inherent = False
        if off in CONSONANTS:
            out.append(CONSONANTS[off])
            inherent = True
        elif off in VOWELS:
            out.append(VOWELS[off])
        elif off in (0x01, 0x02):  # "m" before p, b, m; otherwise "n"
            after = _block(s[i + 1]) if i + 1 < len(s) else None
            out.append("m" if after is not None and 0x2A <= after <= 0x2E else "n")
        elif off == 0x03:
            out.append("h")
        elif 0x66 <= off <= 0x6F:
            out.append(str(off - 0x66))
    return "".join(out) + ("a" if inherent else "")


def _word(w: str) -> str:
    s, i = "", 0
    while i < len(w):
        c, after = w[i], w[i + 1:i + 2]
        if c == "c" and after == "h":
            s += "C"
            i += 2
            while w[i:i + 1] == "h":
                i += 1
            continue
        if c == "c":
            s += "s" if after and after in "eiy" else "k"
        elif c == "h" and s and s[-1] in "kgjtdpbsC":
            pass  # kh, th, bh, sh
        elif c == "y" and s and not (after and after in "aeiou"):
            s += "i"
        else:
            s += {"w": "v", "z": "j", "q": "k", "f": "p", "x": "ks"}.get(c, c)
        i += 1
    s = re.sub(r"(.)\1+", r"\1", s.replace("ee", "i").replace("oo", "u"))
    s = s.replace("C", "c").replace("ayi", "ai")
    return s[:-1] if len(s) > 3 and s[-1] in "ue" and s[-2] not in "aeiou" else s


def key(s: str) -> str:
    return " ".join(_word(w) for w in normalise(to_latin(normalise(unicodedata.normalize("NFC", s)))).split())
