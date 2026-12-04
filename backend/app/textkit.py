"""Text matching that forgives spelling and meets across Telugu, Kannada and English letters.

A small Rust program (wasm/textkit, the same engine as site search in the browser) does the matching; this
module hands it the words and reads the answer. The Docker image builds it into /usr/local/bin/textkit; for
local work build it with ``cargo build --release`` in wasm/textkit, or point TEXTKIT_BIN at it.

If the program is missing or fails, every function falls back to plain matching (exact words, as before
it existed), so the site keeps working, only less forgiving. ``available()`` says which is in use.
"""

from __future__ import annotations

import logging
import os
import re
import subprocess
from functools import lru_cache
from pathlib import Path

log = logging.getLogger(__name__)

SECTION, RECORD, FIELD = "\x1d", "\x1e", "\x1f"
_CONTROL = re.compile(r"[\x00-\x1f\x7f]+")
_WORD = re.compile(r"[\wఀ-೿]+")
TIMEOUT = 3  # seconds; the program answers in milliseconds


@lru_cache(maxsize=1)
def _binary() -> str | None:
    here = Path(__file__).resolve()
    candidates = [os.environ.get("TEXTKIT_BIN"), "/usr/local/bin/textkit",
                  str(here.parents[2] / "wasm" / "textkit" / "target" / "release" / "textkit")]
    for c in candidates:
        if c and os.path.isfile(c) and os.access(c, os.X_OK):
            return c
    log.warning("textkit program not found; using plain matching (see app/textkit.py)")
    return None


def available() -> bool:
    return _binary() is not None


def _clean(s: str) -> str:
    return _CONTROL.sub(" ", s or "").strip()


def _call(op: str, *sections: list[str], arg: str | None = None) -> list[str] | None:
    """Records of the answer, or None when the program is missing or failed (the caller falls back)."""
    exe = _binary()
    if exe is None:
        return None
    payload = SECTION.join(RECORD.join(sec) for sec in sections)
    try:
        r = subprocess.run([exe, op, *([arg] if arg else [])], input=payload.encode(), capture_output=True,
                           timeout=TIMEOUT, check=True)
    except (OSError, subprocess.SubprocessError) as e:
        log.warning("textkit %s failed: %s", op, e)
        return None
    out = r.stdout.decode()
    return out.split(RECORD) if out else []


def words(text: str) -> list[str]:
    return _WORD.findall((text or "").lower())


# ---------- the WhatsApp bot: what each word was meant to be ----------

def fix(vocabulary: list[str], message_words: list[str]) -> list[str | None]:
    """For each word, the vocabulary entry it was meant to be (a spelling mistake, or Telugu typed in English
    letters), or None when it is fine as it is or nothing is close."""
    if not message_words:
        return []
    vocab = [v for v in (_clean(x) for x in vocabulary) if v]
    out = _call("fix", vocab, [_clean(w) or "-" for w in message_words])
    if out is None or len(out) != len(message_words):
        return [None] * len(message_words)
    return [x or None for x in out]


def understood(text: str, vocabulary: list[str]) -> str:
    """The message with each misspelt word replaced by the word it meant; the rest exactly as sent."""
    found = [m for m in _WORD.finditer(text) if len(m.group()) >= 2 and not m.group().isdigit()][:60]
    fixes = fix(vocabulary, [m.group() for m in found])
    out, last = [], 0
    for m, f in zip(found, fixes):
        if f:
            out += [text[last:m.start()], f.lower()]
            last = m.end()
    return "".join(out) + text[last:]


# ---------- duplicate warnings: which listings a message names ----------

def _plain(s: str) -> str:
    return " ".join(words(s))


def mentions(texts: list[str], listings: list[tuple[str, list[str]]]) -> list[list[str]]:
    """For each text, the ids of listings (id, [names]) it names, in any spelling or script."""
    if not texts:
        return []
    listings = [(i, [n for n in (_clean(x) for x in names) if n]) for i, names in listings]
    listings = [(i, names) for i, names in listings if names]
    out = _call("mentions", [_clean(t) or "-" for t in texts], [FIELD.join([i, *names]) for i, names in listings])
    if out is not None and len(out) == len(texts):
        return [[x for x in rec.split(FIELD) if x] for rec in out]
    # plain: the whole name, as written, inside the text
    plain = [f" {_plain(t)} " for t in texts]
    return [[i for i, names in listings if any(len(_plain(n)) >= 6 and f" {_plain(n)} " in p for n in names)] for p in plain]


# ---------- lost and found: posts that share words ----------

def pairs(a: list[tuple[str, list[str]]], b: list[tuple[str, list[str]]], minimum: int = 2) -> list[tuple[str, str, list[str]]]:
    """Pairs (a id, b id, shared words) of posts (id, [words]) sharing at least `minimum` words, in any
    spelling or script, most shared first."""
    if not a or not b:
        return []
    rec = lambda posts: [FIELD.join([i, " ".join(_clean(w) for w in ws)]) for i, ws in posts]  # noqa: E731
    out = _call("pairs", rec(a), rec(b), arg=str(minimum))
    if out is not None:
        res = []
        for r in out:
            f = r.split(FIELD)
            if len(f) >= 2 + minimum:
                res.append((f[0], f[1], f[2:]))
        return res
    found = []
    for ia, wa in a:
        for ib, wb in b:
            common = sorted(set(wa) & set(wb))
            if len(common) >= minimum:
                found.append((ia, ib, common))
    return sorted(found, key=lambda x: -len(x[2]))
