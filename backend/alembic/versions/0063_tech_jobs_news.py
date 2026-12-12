"""News sections for AI and technology, and for job notifications: Google News feeds in English and Telugu,
shown as their own tabs in the live feed and on the News page.

Revision ID: 0063
Revises: 0062
Create Date: 2026-12-12
"""
import sqlalchemy as sa
from alembic import op

revision = '0063'
down_revision = '0062'
branch_labels = None
depends_on = None

AP, KA = "Andhra Pradesh", "Karnataka"
FEEDS = [
    ("tech", "Google News · AI and technology (English)", "https://news.google.com/rss/search?q=%22artificial+intelligence%22+OR+%22AI+tools%22+OR+ChatGPT+OR+Gemini+AI&hl=en-IN&gl=IN&ceid=IN:en", "en", None),
    ("tech", "Google News · కృత్రిమ మేధ (Telugu)", "https://news.google.com/rss/search?q=%E0%B0%95%E0%B1%83%E0%B0%A4%E0%B1%8D%E0%B0%B0%E0%B0%BF%E0%B0%AE+%E0%B0%AE%E0%B1%87%E0%B0%A7+OR+%E0%B0%8F%E0%B0%90+OR+%E0%B0%9A%E0%B0%BE%E0%B0%9F%E0%B1%8D%E2%80%8C%E0%B0%9C%E0%B1%80%E0%B0%AA%E0%B1%80%E0%B0%9F%E0%B1%80&hl=te&gl=IN&ceid=IN:te", "te", AP),
    ("jobs", "Google News · AP job notifications (English)", "https://news.google.com/rss/search?q=%22Andhra+Pradesh%22+recruitment+notification+jobs&hl=en-IN&gl=IN&ceid=IN:en", "en", AP),
    ("jobs", "Google News · ఉద్యోగ నోటిఫికేషన్లు (Telugu)", "https://news.google.com/rss/search?q=%E0%B0%89%E0%B0%A6%E0%B1%8D%E0%B0%AF%E0%B1%8B%E0%B0%97+%E0%B0%A8%E0%B1%8B%E0%B0%9F%E0%B0%BF%E0%B0%AB%E0%B0%BF%E0%B0%95%E0%B1%87%E0%B0%B7%E0%B0%A8%E0%B1%8D+OR+%E0%B0%89%E0%B0%A6%E0%B1%8D%E0%B0%AF%E0%B1%8B%E0%B0%97%E0%B0%BE%E0%B0%B2%E0%B1%81+%E0%B0%AD%E0%B0%B0%E0%B1%8D%E0%B0%A4%E0%B1%80&hl=te&gl=IN&ceid=IN:te", "te", AP),
    ("jobs", "Google News · Karnataka job notifications (English)", "https://news.google.com/rss/search?q=Karnataka+recruitment+notification+jobs&hl=en-IN&gl=IN&ceid=IN:en", "en", KA),
    ("jobs", "Google News · Central government recruitment (English)", "https://news.google.com/rss/search?q=recruitment+%22apply+online%22+vacancies&hl=en-IN&gl=IN&ceid=IN:en", "en", None),
]


def upgrade() -> None:
    op.drop_constraint('feed_section', 'news_feeds', type_='check')
    op.create_check_constraint('feed_section', 'news_feeds', "section IN ('cricket', 'cinema', 'trending', 'tirumala', 'tech', 'jobs')")
    feeds = sa.table('news_feeds', sa.column('section'), sa.column('name'), sa.column('url'), sa.column('language'),
                     sa.column('enabled', sa.Boolean), sa.column('state'))
    conn = op.get_bind()
    for section, name, url, lang, state in FEEDS:
        if conn.execute(sa.text("SELECT 1 FROM news_feeds WHERE url = :u"), {"u": url}).first() is None:
            conn.execute(feeds.insert().values(section=section, name=name, url=url, language=lang, enabled=True, state=state))


def downgrade() -> None:
    op.execute("DELETE FROM news_items WHERE section IN ('tech', 'jobs')")
    op.execute("DELETE FROM news_feeds WHERE section IN ('tech', 'jobs')")
    op.drop_constraint('feed_section', 'news_feeds', type_='check')
    op.create_check_constraint('feed_section', 'news_feeds', "section IN ('cricket', 'cinema', 'trending', 'tirumala')")
