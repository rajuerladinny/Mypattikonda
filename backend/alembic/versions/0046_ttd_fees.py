"""TTD fees, each tied to an official TTD page that the site re-reads every day

Revision ID: 0046
Revises: 0045
Create Date: 2026-12-04

Three starting fees are added as drafts (not shown) for an editor to check on TTD's site and publish.
"""
import sqlalchemy as sa
from alembic import op


revision = '0046'
down_revision = '0045'
branch_labels = None
depends_on = None

OFFICIAL = "https://ttdevasthanams.ap.gov.in"
DRAFT_NOTE = "Draft: check on TTD's official site, and link the exact page, before publishing."
SEEDS = [
    ("darshan", "Special Entry Darshan", "ప్రత్యేక ప్రవేశ దర్శనం", 300, "per person", "ఒక్కొక్కరికి", 10),
    ("prasadam", "Laddu prasadam (each extra laddu)", "లడ్డు ప్రసాదం (అదనపు లడ్డు ఒక్కొక్కటి)", 50, "per laddu", "ఒక్కో లడ్డు", 20),
    ("donation", "SRIVANI Trust donation (for a break-darshan ticket)", "శ్రీవాణి ట్రస్ట్ విరాళం (బ్రేక్ దర్శనం టికెట్ కోసం)", 10000, "per person", "ఒక్కొక్కరికి", 30),
    ("darshan", "SRIVANI break-darshan ticket (besides the donation)", "శ్రీవాణి బ్రేక్ దర్శనం టికెట్ (విరాళం కాకుండా)", 500, "per person", "ఒక్కొక్కరికి", 31),
]


def upgrade() -> None:
    op.create_table(
        'ttd_fees',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('category', sa.String(20), nullable=False),
        sa.Column('name_en', sa.String(160), nullable=False),
        sa.Column('name_te', sa.String(200), nullable=True),
        sa.Column('amount', sa.Integer(), nullable=False),
        sa.Column('unit_en', sa.String(80), nullable=True),
        sa.Column('unit_te', sa.String(100), nullable=True),
        sa.Column('note', sa.String(300), nullable=True),
        sa.Column('source_url', sa.Text(), nullable=False),
        sa.Column('verified_at', sa.Date(), nullable=True),
        sa.Column('sort_order', sa.Integer(), nullable=False, server_default='0'),
        sa.Column('status', sa.String(10), nullable=False, server_default='draft'),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.CheckConstraint("category IN ('darshan', 'seva', 'prasadam', 'donation', 'rooms', 'other')", name='ttd_fee_category'),
        sa.CheckConstraint("status IN ('draft', 'published', 'archived')", name='ttd_fee_status'),
    )
    op.create_table(
        'ttd_pages',
        sa.Column('url', sa.Text(), primary_key=True),
        sa.Column('amounts', sa.dialects.postgresql.JSONB(), nullable=False, server_default='[]'),
        sa.Column('text_hash', sa.String(64), nullable=True),
        sa.Column('checked_at', sa.DateTime(timezone=True), nullable=True),
        sa.Column('changed_at', sa.DateTime(timezone=True), nullable=True),
        sa.Column('error', sa.Text(), nullable=True),
    )
    fees = sa.table('ttd_fees', sa.column('category'), sa.column('name_en'), sa.column('name_te'), sa.column('amount'),
                    sa.column('unit_en'), sa.column('unit_te'), sa.column('note'), sa.column('source_url'),
                    sa.column('sort_order'), sa.column('status'))
    op.bulk_insert(fees, [dict(category=c, name_en=en, name_te=te, amount=a, unit_en=u, unit_te=ut, note=DRAFT_NOTE,
                               source_url=OFFICIAL, sort_order=o, status="draft") for c, en, te, a, u, ut, o in SEEDS])


def downgrade() -> None:
    op.drop_table('ttd_pages')
    op.drop_table('ttd_fees')
