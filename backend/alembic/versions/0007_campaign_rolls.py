"""Rolagens da mesa: tabela campaign_rolls.

Revision ID: 0007_campaign_rolls
Revises: 0006_bug_reports
Create Date: 2026-12-19
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0007_campaign_rolls"
down_revision: str | Sequence[str] | None = "0006_bug_reports"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # Só cria a tabela nova (nunca batch_alter_table: recriar tabela apaga filhos em cascata).
    op.create_table(
        "campaign_rolls",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("campaign_id", sa.Integer(), nullable=False),
        sa.Column("sheet_id", sa.Text(), nullable=True),
        sa.Column("user_id", sa.Integer(), nullable=True),
        sa.Column("username", sa.Text(), nullable=False),
        sa.Column("character_name", sa.Text(), nullable=False),
        sa.Column("attr", sa.Text(), nullable=False),
        sa.Column("die", sa.Text(), nullable=False),
        sa.Column("faces", sa.JSON(), nullable=False),
        sa.Column("bonus", sa.Integer(), nullable=False),
        sa.Column("total", sa.Integer(), nullable=False),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.ForeignKeyConstraint(
            ["campaign_id"],
            ["campaigns.id"],
            name="fk_campaign_rolls_campaign_id_campaigns",
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["user_id"], ["users.id"], name="fk_campaign_rolls_user_id_users", ondelete="SET NULL"
        ),
        sa.PrimaryKeyConstraint("id", name="pk_campaign_rolls"),
    )
    op.create_index("ix_campaign_rolls_campaign_id", "campaign_rolls", ["campaign_id"])


def downgrade() -> None:
    op.drop_index("ix_campaign_rolls_campaign_id", table_name="campaign_rolls")
    op.drop_table("campaign_rolls")
