"""News feeds of the wrong state, and a search that found trees.

Two all-India feeds (cricket and top stories, in English) were saved as Andhra Pradesh's: the seed asked for "no state",
and an empty value took the current town's state instead. So Bengaluru had no cricket news at all.
Bengaluru's cinema feed searched for "Sandalwood", which also finds sandalwood trees and an American school's teams. It
now searches for Kannada films by name, and the wrong stories already saved go (right ones come back with the next fetch).
Only these addresses change, and only where they are still as they were set up."""
import sqlalchemy as sa
from alembic import op

revision = "0120"
down_revision = "0119"
branch_labels = None
depends_on = None

EVERYWHERE = ("https://news.google.com/rss/search?q=cricket+India&hl=en-IN&gl=IN&ceid=IN:en", "https://news.google.com/rss?hl=en-IN&gl=IN&ceid=IN:en")
END = "&hl=en-IN&gl=IN&ceid=IN:en"
OLD = "https://news.google.com/rss/search?q=Sandalwood+OR+%22Kannada+film%22" + END
NEW = "https://news.google.com/rss/search?q=%22Kannada+film%22+OR+%22Kannada+movie%22+OR+%22Kannada+cinema%22+OR+%22Kannada+actor%22" + END


def _run(sql: str, **values) -> None:
    op.get_bind().execute(sa.text(sql), values)


def upgrade():
    for url in EVERYWHERE:
        _run("UPDATE news_feeds SET state = NULL WHERE url = :url AND state = 'Andhra Pradesh'", url=url)
    _run("DELETE FROM news_items WHERE title ILIKE '%sandalwood%' AND title NOT ILIKE '%kannada%' "
         "AND feed_id IN (SELECT id FROM news_feeds WHERE url = :url)", url=OLD)
    _run("UPDATE news_feeds SET url = :new WHERE url = :old AND NOT EXISTS (SELECT 1 FROM news_feeds WHERE url = :new)", new=NEW, old=OLD)


def downgrade():
    _run("UPDATE news_feeds SET url = :old WHERE url = :new AND NOT EXISTS (SELECT 1 FROM news_feeds WHERE url = :old)", new=NEW, old=OLD)
    for url in EVERYWHERE:
        _run("UPDATE news_feeds SET state = 'Andhra Pradesh' WHERE url = :url AND state IS NULL", url=url)
