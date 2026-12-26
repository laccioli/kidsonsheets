"""Moldura e recorte da foto do quadro: colunas frame e crop em campaign_board_items.

Revision ID: 0021_board_photo_frame
Revises: 0020_board_item_font
Create Date: 2026-12-25
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0021_board_photo_frame"
down_revision: str | Sequence[str] | None = "0020_board_item_font"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # Só add_column (nunca batch_alter_table: recriar tabela apaga filhos em cascata).
    op.add_column(
        "campaign_board_items",
        sa.Column("frame", sa.Text(), nullable=False, server_default=sa.text("''")),
    )
    op.add_column("campaign_board_items", sa.Column("crop", sa.JSON(), nullable=True))


def downgrade() -> None:
    op.drop_column("campaign_board_items", "crop")
    op.drop_column("campaign_board_items", "frame")
