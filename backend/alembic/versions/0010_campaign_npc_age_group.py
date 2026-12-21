"""Faixa etária do NPC: coluna age_group em campaign_npcs.

Revision ID: 0010_campaign_npc_age_group
Revises: 0009_campaign_npc_sheet
Create Date: 2026-12-20
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0010_campaign_npc_age_group"
down_revision: str | Sequence[str] | None = "0009_campaign_npc_sheet"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # Só add_column (nunca batch_alter_table: recriar tabela apaga filhos em cascata).
    op.add_column("campaign_npcs", sa.Column("age_group", sa.Text(), nullable=True))


def downgrade() -> None:
    op.drop_column("campaign_npcs", "age_group")
