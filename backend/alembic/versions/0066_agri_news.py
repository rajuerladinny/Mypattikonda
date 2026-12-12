"""News section for farming: natural and organic farming, agritech and farm business, as Google News
feeds in English and Telugu, shown on the /agri page and as a tab on the News page.

Revision ID: 0066
Revises: 0065
Create Date: 2026-12-12
"""
import sqlalchemy as sa
from alembic import op

revision = '0066'
down_revision = '0065'
branch_labels = None
depends_on = None

AP, KA = "Andhra Pradesh", "Karnataka"
FEEDS = [
    ("agri", "Google News · Natural farming and agritech (English)", "https://news.google.com/rss/search?q=%22natural+farming%22+OR+%22organic+farming%22+OR+agritech+OR+%22agri+startup%22+India&hl=en-IN&gl=IN&ceid=IN:en", "en", None),
    ("agri", "Google News · ప్రకృతి వ్యవసాయం (Telugu)", "https://news.google.com/rss/search?q=%E0%B0%AA%E0%B1%8D%E0%B0%B0%E0%B0%95%E0%B1%83%E0%B0%A4%E0%B0%BF+%E0%B0%B5%E0%B1%8D%E0%B0%AF%E0%B0%B5%E0%B0%B8%E0%B0%BE%E0%B0%AF%E0%B0%82+OR+%E0%B0%B8%E0%B1%87%E0%B0%82%E0%B0%A6%E0%B1%8D%E0%B0%B0%E0%B0%BF%E0%B0%AF+%E0%B0%B5%E0%B1%8D%E0%B0%AF%E0%B0%B5%E0%B0%B8%E0%B0%BE%E0%B0%AF%E0%B0%82+OR+%E0%B0%B5%E0%B1%8D%E0%B0%AF%E0%B0%B5%E0%B0%B8%E0%B0%BE%E0%B0%AF+%E0%B0%A1%E0%B1%8D%E0%B0%B0%E0%B1%8B%E0%B0%A8%E0%B1%8D&hl=te&gl=IN&ceid=IN:te", "te", AP),
    ("agri", "Google News · Karnataka farming (English)", "https://news.google.com/rss/search?q=Karnataka+%22organic+farming%22+OR+%22natural+farming%22+OR+farmers&hl=en-IN&gl=IN&ceid=IN:en", "en", KA),
]


def upgrade() -> None:
    op.drop_constraint('feed_section', 'news_feeds', type_='check')
    op.create_check_constraint('feed_section', 'news_feeds', "section IN ('cricket', 'cinema', 'trending', 'tirumala', 'tech', 'jobs', 'agri')")
    feeds = sa.table('news_feeds', sa.column('section'), sa.column('name'), sa.column('url'), sa.column('language'),
                     sa.column('enabled', sa.Boolean), sa.column('state'))
    conn = op.get_bind()
    for section, name, url, lang, state in FEEDS:
        if conn.execute(sa.text("SELECT 1 FROM news_feeds WHERE url = :u"), {"u": url}).first() is None:
            conn.execute(feeds.insert().values(section=section, name=name, url=url, language=lang, enabled=True, state=state))


def downgrade() -> None:
    op.execute("DELETE FROM news_items WHERE section = 'agri'")
    op.execute("DELETE FROM news_feeds WHERE section = 'agri'")
    op.drop_constraint('feed_section', 'news_feeds', type_='check')
    op.create_check_constraint('feed_section', 'news_feeds', "section IN ('cricket', 'cinema', 'trending', 'tirumala', 'tech', 'jobs')")
