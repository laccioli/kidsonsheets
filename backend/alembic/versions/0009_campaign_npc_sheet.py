"""Ficha do NPC: tropo, idade, dados, relações e foto em campaign_npcs.

Revision ID: 0009_campaign_npc_sheet
Revises: 0008_campaign_npcs_hooks
Create Date: 2026-12-20
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0009_campaign_npc_sheet"
down_revision: str | Sequence[str] | None = "0008_campaign_npcs_hooks"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # Só add_column (nunca batch_alter_table: recriar tabela apaga filhos em cascata).
    op.add_column(
        "campaign_npcs",
        sa.Column("trope", sa.Text(), nullable=False, server_default=sa.text("''")),
    )
    op.add_column(
        "campaign_npcs",
        sa.Column("age", sa.Text(), nullable=False, server_default=sa.text("''")),
    )
    op.add_column(
        "campaign_npcs",
        sa.Column("attributes", sa.JSON(), nullable=False, server_default=sa.text("'{}'")),
    )
    op.add_column(
        "campaign_npcs",
        sa.Column("relations", sa.JSON(), nullable=False, server_default=sa.text("'[]'")),
    )
    op.add_column("campaign_npcs", sa.Column("portrait_file", sa.Text(), nullable=True))
    op.add_column(
        "campaign_npcs",
        sa.Column("portrait_rev", sa.Integer(), nullable=False, server_default=sa.text("0")),
    )


def downgrade() -> None:
    op.drop_column("campaign_npcs", "portrait_rev")
    op.drop_column("campaign_npcs", "portrait_file")
    op.drop_column("campaign_npcs", "relations")
    op.drop_column("campaign_npcs", "attributes")
    op.drop_column("campaign_npcs", "age")
    op.drop_column("campaign_npcs", "trope")
