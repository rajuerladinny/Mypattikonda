"""Two all-India feeds (cricket and top stories, in English) were saved as Andhra Pradesh's: the seed asked for "no
state", and an empty value took the current town's state instead. So Bengaluru had no cricket news at all. Only these two
addresses change, and only where they still say Andhra Pradesh."""
from alembic import op

revision = "0120"
down_revision = "0119"
branch_labels = None
depends_on = None

URLS = ("https://news.google.com/rss/search?q=cricket+India&hl=en-IN&gl=IN&ceid=IN:en", "https://news.google.com/rss?hl=en-IN&gl=IN&ceid=IN:en")
WHERE = "url IN ({})".format(", ".join("'" + u.replace(":", "\\:") + "'" for u in URLS))


def upgrade():
    op.execute(f"UPDATE news_feeds SET state = NULL WHERE {WHERE} AND state = 'Andhra Pradesh'")


def downgrade():
    op.execute(f"UPDATE news_feeds SET state = 'Andhra Pradesh' WHERE {WHERE} AND state IS NULL")
