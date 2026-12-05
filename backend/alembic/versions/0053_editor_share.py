"""Local editors' revenue share: the share fixed on each payment, and payouts

Revision ID: 0053
Revises: 0052
Create Date: 2026-12-05
"""
import sqlalchemy as sa
from alembic import op


revision = '0053'
down_revision = '0052'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column('payments', sa.Column('share_pct', sa.Integer(), nullable=True))
    op.create_table(
        'editor_payouts',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('location_id', sa.Integer(), sa.ForeignKey('locations.id', ondelete='RESTRICT', name='fk_editor_payouts_location'), nullable=False),
        sa.Column('editor_id', sa.Integer(), sa.ForeignKey('admin_users.id', ondelete='RESTRICT'), nullable=False),
        sa.Column('month', sa.String(7), nullable=False),
        sa.Column('amount_rupees', sa.Integer(), nullable=False),
        sa.Column('reference', sa.String(60), nullable=False),
        sa.Column('paid_on', sa.Date(), nullable=False),
        sa.Column('paid_by_id', sa.Integer(), sa.ForeignKey('admin_users.id', ondelete='SET NULL'), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    op.create_index('ix_editor_payouts_location_id', 'editor_payouts', ['location_id'])
    op.create_index('ix_editor_payouts_editor_id', 'editor_payouts', ['editor_id'])


def downgrade() -> None:
    op.drop_table('editor_payouts')
    op.drop_column('payments', 'share_pct')
