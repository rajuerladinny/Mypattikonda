"""The WhatsApp SIM rule page for readers without scripts and for search engines: the words of data/sim_rule.json, as on the page."""

import json
from functools import cache
from html import escape as e
from pathlib import Path


@cache
def words() -> dict:
    return json.loads((Path(__file__).resolve().parents[2] / "data" / "sim_rule.json").read_text(encoding="utf-8"))


def text(lang: str) -> str:
    w, i = words(), {"te": 1, "kn": 2}.get(lang, 0)
    cases = "".join(f"<h3>{e(c['name'][i])}</h3><p>{e(c['do'][i])} {e(c['more'][i])}</p>" for c in w["cases"])
    steps = "".join(f"<li>{e(s[i][0])}: {e(s[i][1])}</li>" for s in w["steps"])
    dont = "".join(f"<li>{e(d[i])}</li>" for d in (*w["dont"], w["check"], w["lost"]))
    return (f"<p>{e(w['lead'][i])} {e(w['calm'][i])}</p><h2>{e(w['ask'][i])}</h2>{cases}"
            f"<h2>{e(w['steps_title'][i])}</h2><ol>{steps}</ol><h2>{e(w['new'][i])}</h2><p>{e(w['new_text'][i])}</p>"
            f"<h2>{e(w['fake'][i])}</h2><ul>{dont}</ul>"
            f'<p><a href="{e(w["source"])}">{e(w["from"][i])}</a>. {e(w["from_note"][i])}</p>')
