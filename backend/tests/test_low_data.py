"""Low data mode: the page arrives without the first photo and already marked, by the visitor's choice or the phone's."""

from types import SimpleNamespace

import pytest

from app.routers.pages import render_index, wants_low_data

INDEX = '<html lang="en"><head><title>x</title></head><body><div id="root"></div></body></html>'


@pytest.mark.parametrize("cookie, header, expected", [
    (None, None, False), (None, "on", True), ("1", None, True), ("0", "on", False), ("junk", None, False), ("junk", "on", True)])
def test_the_visitors_choice_comes_before_the_phones_setting(cookie, header, expected):
    request = SimpleNamespace(cookies={"low_data": cookie} if cookie else {}, headers={"save-data": header} if header else {})
    assert wants_low_data(request) is expected


def test_low_data_home_page_has_no_photo_waiting(db):
    normal, _ = render_index(INDEX, "", db)
    low, _ = render_index(INDEX, "", db, low_data=True)
    assert 'rel="preload" as="image"' in normal and "data-low-data" not in normal
    assert 'rel="preload" as="image"' not in low and '<html lang="en" data-low-data>' in low
