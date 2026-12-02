"""Mana Ooru: news feeds by state, WhatsApp channel per town

- news_feeds.state: Telugu-language feeds and Telugu cinema show in Andhra towns; a Kannada cinema feed
  is added for Karnataka (Bengaluru); national English feeds (empty state) show everywhere.
- The WhatsApp channel and bot links become Pattikonda's own setting, so other towns don't show them.

Revision ID: 0031
Revises: 0030
Create Date: 2026-12-02
"""
from alembic import op
import sqlalchemy as sa


revision = '0031'
down_revision = '0030'
branch_labels = None
depends_on = None

KANNADA_CINEMA = "https://news.google.com/rss/search?q=Sandalwood+OR+%22Kannada+film%22&hl=en-IN&gl=IN&ceid=IN:en"


def upgrade() -> None:
    op.add_column('news_feeds', sa.Column('state', sa.String(length=80), nullable=True))
    op.create_index('ix_news_feeds_state', 'news_feeds', ['state'])
    op.execute("UPDATE news_feeds SET state = 'Andhra Pradesh' WHERE language = 'te' OR url LIKE '%Tollywood%'")
    op.execute("INSERT INTO news_feeds (section, name, url, language, enabled, state) VALUES "
               f"('cinema', 'Google News · Kannada cinema (English)', '{KANNADA_CINEMA}', 'en', true, 'Karnataka') "
               "ON CONFLICT (url) DO NOTHING")
    op.execute("UPDATE site_settings SET key = 'whatsapp_links@pattikonda' WHERE key = 'whatsapp_links'")


def downgrade() -> None:
    op.execute("UPDATE site_settings SET key = 'whatsapp_links' WHERE key = 'whatsapp_links@pattikonda'")
    op.execute("DELETE FROM site_settings WHERE key LIKE 'whatsapp_links@%'")
    op.execute(f"DELETE FROM news_feeds WHERE url = '{KANNADA_CINEMA}'")
    op.drop_index('ix_news_feeds_state', table_name='news_feeds')
    op.drop_column('news_feeds', 'state')
