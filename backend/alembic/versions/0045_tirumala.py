"""Tirumala: TTD news section, ticket-release dates entered by editors, and a phone alert the evening before

Revision ID: 0045
Revises: 0044
Create Date: 2026-12-04
"""
import sqlalchemy as sa
from alembic import op


revision = '0045'
down_revision = '0044'
branch_labels = None
depends_on = None

FEEDS = [
    ("tirumala", "TTD official news (news.tirumala.org)", "https://news.tirumala.org/feed/", "en", None),
    ("tirumala", "Google News · TTD Tirumala (English)", "https://news.google.com/rss/search?q=TTD+Tirumala&hl=en-IN&gl=IN&ceid=IN:en", "en", None),
    ("tirumala", "Google News · తిరుమల (Telugu)",
     "https://news.google.com/rss/search?q=%E0%B0%A4%E0%B0%BF%E0%B0%B0%E0%B1%81%E0%B0%AE%E0%B0%B2+%E0%B0%9F%E0%B1%80%E0%B0%9F%E0%B1%80%E0%B0%A1%E0%B1%80&hl=te&gl=IN&ceid=IN:te",
     "te", "Andhra Pradesh"),
]


def upgrade() -> None:
    op.drop_constraint('feed_section', 'news_feeds', type_='check')
    op.create_check_constraint('feed_section', 'news_feeds', "section IN ('cricket', 'cinema', 'trending', 'tirumala')")
    op.create_table(
        'ttd_releases',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('kind', sa.String(20), nullable=False),
        sa.Column('title_en', sa.String(160), nullable=False),
        sa.Column('title_te', sa.String(200), nullable=True),
        sa.Column('for_month', sa.Date(), nullable=True),
        sa.Column('opens_at', sa.DateTime(timezone=True), nullable=False, index=True),
        sa.Column('note', sa.String(300), nullable=True),
        sa.Column('source', sa.String(300), nullable=False),
        sa.Column('status', sa.String(10), nullable=False, server_default='draft'),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.CheckConstraint("kind IN ('special_entry', 'srivani', 'seniors', 'seva_dip', 'seva', 'angapradakshinam', 'rooms', 'other')", name='ttd_kind'),
        sa.CheckConstraint("status IN ('draft', 'published', 'archived')", name='ttd_status'),
    )
    feeds = sa.table('news_feeds', sa.column('section'), sa.column('name'), sa.column('url'), sa.column('language'),
                     sa.column('enabled', sa.Boolean), sa.column('state'))
    conn = op.get_bind()
    for section, name, url, lang, state in FEEDS:
        if conn.execute(sa.text("SELECT 1 FROM news_feeds WHERE url = :u"), {"u": url}).first() is None:
            conn.execute(feeds.insert().values(section=section, name=name, url=url, language=lang, enabled=True, state=state))


def downgrade() -> None:
    op.execute("DELETE FROM news_feeds WHERE section = 'tirumala'")
    op.drop_table('ttd_releases')
    op.drop_constraint('feed_section', 'news_feeds', type_='check')
    op.create_check_constraint('feed_section', 'news_feeds', "section IN ('cricket', 'cinema', 'trending')")
