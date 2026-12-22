import json

from app import area_places, soundkey


def test_the_same_spelling_as_the_phone():
    examples = json.loads((area_places.DATA.parent / "sound-examples.json").read_text(encoding="utf-8"))
    assert {k: soundkey.key(k) for k in examples} == examples
