"""Exact Bengaluru business names shared with the neighbourhood UI."""
import json
import unicodedata
from pathlib import Path

_PATH = Path(__file__).resolve().parents[2] / "data" / "bengaluru-aliases.json"


def _key(text: str) -> str:
    return "".join(c for c in unicodedata.normalize("NFKC", text).casefold()
                   if c.isalnum() or unicodedata.category(c).startswith("M"))


_NAMES: dict[str, set[str]] = {}
for name, variants in json.loads(_PATH.read_text(encoding="utf-8")).items():
    group = [name, *variants]
    for variant in group:
        _NAMES.setdefault(_key(variant), set()).update(s.lower() for s in group)


def names(town: str, query: str) -> list[str]:
    return sorted(_NAMES.get(_key(query), ())) if town == "bengaluru" else []
