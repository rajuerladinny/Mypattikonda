"""Sankranti 2027: the dates (given by the site's owner) and the week of its muggulu photo contest.

For next year, change DAYS; everything else follows."""

from datetime import date, timedelta

DAYS = {"bhogi": date(2027, 1, 14), "sankranti": date(2027, 1, 15), "kanuma": date(2027, 1, 16)}
WEEK = DAYS["sankranti"] - timedelta(days=DAYS["sankranti"].weekday())  # the Monday: contest weeks run Monday to Sunday
LISTED_UNTIL = WEEK + timedelta(days=20)  # linked from the home page and the sitemap until the end of January

THEME = {
    "emoji": "🌸", "en": "Sankranti muggulu", "te": "సంక్రాంతి ముగ్గులు", "kn": "ಸಂಕ್ರಾಂತಿ ರಂಗೋಲಿ",
    "tip_en": "The muggu at your door this Sankranti. Stand straight above it, in daylight.",
    "tip_te": "ఈ సంక్రాంతికి మీ ఇంటి ముందు ముగ్గు. వెలుతురులో, పై నుంచి నేరుగా తీయండి.",
    "tip_kn": "ಈ ಸಂಕ್ರಾಂತಿಗೆ ನಿಮ್ಮ ಮನೆ ಮುಂದಿನ ರಂಗೋಲಿ. ಬೆಳಕಿನಲ್ಲಿ, ಮೇಲಿನಿಂದ ನೇರವಾಗಿ ತೆಗೆಯಿರಿ.",
}
