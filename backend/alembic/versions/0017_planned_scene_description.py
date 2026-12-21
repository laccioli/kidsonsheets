"""Descrição da cena planejada: coluna description em campaign_planned_scenes.

Revision ID: 0017_planned_scene_description
Revises: 0016_scene_images_timer
Create Date: 2026-12-20
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0017_planned_scene_description"
down_revision: str | Sequence[str] | None = "0016_scene_images_timer"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # Só add_column (nunca batch_alter_table: recriar tabela apaga filhos em cascata).
    op.add_column(
        "campaign_planned_scenes",
        sa.Column("description", sa.Text(), nullable=False, server_default=sa.text("''")),
    )


def downgrade() -> None:
    op.drop_column("campaign_planned_scenes", "description")
