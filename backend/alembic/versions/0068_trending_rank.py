"""Trending keeps Google's order of importance and adds state news.

Each headline remembers its place in the feed at the last fetch (rank) and when that was (seen_at), so the
Trending tab can show the current top stories in Google's order instead of newest first, which buried big
stories under newer small ones. Also adds Andhra Pradesh, Telangana and Karnataka feeds to Trending.

Revision ID: 0068
Revises: 0067
Create Date: 2026-12-12
"""
import sqlalchemy as sa
from alembic import op

revision = '0068'
down_revision = '0067'
branch_labels = None
depends_on = None

AP, KA = "Andhra Pradesh", "Karnataka"
FEEDS = [
    ("trending", "Google News · Andhra Pradesh (English)", "https://news.google.com/rss/search?q=%22Andhra+Pradesh%22&hl=en-IN&gl=IN&ceid=IN:en", "en", AP),
    ("trending", "Google News · Telangana (English)", "https://news.google.com/rss/search?q=Telangana&hl=en-IN&gl=IN&ceid=IN:en", "en", AP),
    ("trending", "Google News · ఆంధ్రప్రదేశ్, తెలంగాణ (Telugu)", "https://news.google.com/rss/search?q=%E0%B0%86%E0%B0%82%E0%B0%A7%E0%B1%8D%E0%B0%B0%E0%B0%AA%E0%B1%8D%E0%B0%B0%E0%B0%A6%E0%B1%87%E0%B0%B6%E0%B1%8D+OR+%E0%B0%A4%E0%B1%86%E0%B0%B2%E0%B0%82%E0%B0%97%E0%B0%BE%E0%B0%A3&hl=te&gl=IN&ceid=IN:te", "te", AP),
    ("trending", "Google News · Karnataka (English)", "https://news.google.com/rss/search?q=Karnataka&hl=en-IN&gl=IN&ceid=IN:en", "en", KA),
]


def upgrade() -> None:
    op.add_column('news_items', sa.Column('rank', sa.Integer(), nullable=True))
    op.add_column('news_items', sa.Column('seen_at', sa.DateTime(timezone=True), nullable=True))
    feeds = sa.table('news_feeds', sa.column('section'), sa.column('name'), sa.column('url'), sa.column('language'),
                     sa.column('enabled', sa.Boolean), sa.column('state'))
    conn = op.get_bind()
    for section, name, url, lang, state in FEEDS:
        if conn.execute(sa.text("SELECT 1 FROM news_feeds WHERE url = :u"), {"u": url}).first() is None:
            conn.execute(feeds.insert().values(section=section, name=name, url=url, language=lang, enabled=True, state=state))


def downgrade() -> None:
    conn = op.get_bind()
    for _s, _n, url, _l, _st in FEEDS:
        conn.execute(sa.text("DELETE FROM news_feeds WHERE url = :u"), {"u": url})
    op.drop_column('news_items', 'seen_at')
    op.drop_column('news_items', 'rank')
