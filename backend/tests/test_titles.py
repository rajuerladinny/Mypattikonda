"""Titles that fit in a search result (app/titles.py)."""

import html
import re

import pytest

from app.titles import ROOM, fit, width
from tests.sitemaps import whole_sitemap
from tests.test_seo import site  # noqa: F401

SITE = [" · Mana Ooru", ""]
TOWN = [" · Mana Ooru Adoni", " · Adoni"]


@pytest.mark.parametrize("title, endings, want", [
    ("Buses in Adoni", SITE, "Buses in Adoni · Mana Ooru"),
    # the site's name goes before any words about the page do
    ("Government schemes for Guntakal: who can apply and how", SITE, "Government schemes for Guntakal: who can apply and how"),
    ("Srisailam · శ్రీశైలం", SITE, "Srisailam · శ్రీశైలం · Mana Ooru"),
    ("Sri Mahayogi Lakshmamma Avva, Adoni · శ్రీ మహాయోగి లక్ష్మమ్మ అవ్వ, ఆదోని", SITE, "Sri Mahayogi Lakshmamma Avva, Adoni · Mana Ooru"),
    ("Last dates to apply: exams, admissions, schemes and cards", TOWN, "Last dates to apply: exams, admissions, schemes · Adoni"),
    ("Tech & AI: free courses, open-source tools, AI news and job notifications", SITE, "Tech & AI: free courses, open-source tools, AI news"),
    ("Preschools, play schools and tuition centres near Housing Board Colony, Anantapur", SITE, "Preschools near Housing Board Colony, Anantapur · Mana Ooru"),
    ("Grocery and provision stores near Housing Board Colony, Anantapur", SITE, "Grocery stores near Housing Board Colony, Anantapur"),
])
def test_a_long_title_loses_its_least_useful_words(title, endings, want):
    assert fit(title, endings) == want and width(want) <= ROOM


def test_local_letters_are_wider_and_their_signs_take_no_room():
    assert width("abc") == 3 and width("కి") == width("క") > 1


def test_a_local_area_title_keeps_its_town():
    long = "హౌసింగ్ బోర్డ్ కాలనీ దగ్గరి ప్రీస్కూళ్లు, ట్యూషన్ సెంటర్లు · అనంతపురం"
    assert fit(long, SITE) == "హౌసింగ్ బోర్డ్ కాలనీ దగ్గరి ప్రీస్కూళ్లు · అనంతపురం"

    kn = "ಕೊಡಿಗೇಹಳ್ಳಿ, ಕೆ.ಆರ್. ಪುರಂ ಸಮೀಪದ ಶಾಲೆಗಳು, ಕಾಲೇಜುಗಳು ಮತ್ತು ಪ್ರಿಸ್ಕೂಲ್‌ಗಳು · ಬೆಂಗಳೂರು"
    assert fit(kn, SITE) == "ಕೊಡಿಗೇಹಳ್ಳಿ, ಕೆ.ಆರ್. ಪುರಂ ಸಮೀಪದ ಶಾಲೆಗಳು · ಬೆಂಗಳೂರು"


def test_every_listed_page_has_its_own_title_that_fits(client, site):  # noqa: F811
    titles, long = {}, []
    for u in re.findall(r"<loc>(.*?)</loc>", whole_sitemap(client)):
        page = client.get(html.unescape(u).replace("https://pattikonda.example", "")).text
        title = html.unescape(re.search(r"<title>(.*?)</title>", page, re.S).group(1))
        titles.setdefault(title, []).append(u)
        if width(title) > ROOM:
            long.append(title)
    assert not long, long
    assert not {t: us for t, us in titles.items() if len(us) > 1}
