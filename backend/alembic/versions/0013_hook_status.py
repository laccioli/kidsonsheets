"""Situação do rumor: coluna status em campaign_hooks (open, heard, debunked).

Revision ID: 0013_hook_status
Revises: 0012_scene_card_revealed
Create Date: 2026-12-20
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0013_hook_status"
down_revision: str | Sequence[str] | None = "0012_scene_card_revealed"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # Só add_column (nunca batch_alter_table: recriar tabela apaga filhos em cascata).
    op.add_column(
        "campaign_hooks",
        sa.Column("status", sa.Text(), nullable=False, server_default=sa.text("'open'")),
    )
    # Riscado antes vira "os jogadores ouviram".
    op.execute("UPDATE campaign_hooks SET status = 'heard' WHERE used")


def downgrade() -> None:
    op.drop_column("campaign_hooks", "status")
