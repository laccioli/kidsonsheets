"""Imagens da cena (tabela campaign_images), imagem do cartão e início da cena planejada.

Revision ID: 0016_scene_images_timer
Revises: 0015_planned_scenes
Create Date: 2026-12-20
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0016_scene_images_timer"
down_revision: str | Sequence[str] | None = "0015_planned_scenes"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # Tabela nova e add_column (nunca batch_alter_table: recriar tabela apaga filhos em cascata).
    # AUTOINCREMENT: o id de imagem apagada nunca volta (o endereço fica em cache por um ano).
    op.create_table(
        "campaign_images",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("campaign_id", sa.Integer(), nullable=False),
        sa.Column("filename", sa.Text(), nullable=False),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.ForeignKeyConstraint(
            ["campaign_id"],
            ["campaigns.id"],
            name="fk_campaign_images_campaign_id_campaigns",
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name="pk_campaign_images"),
        sqlite_autoincrement=True,
    )
    op.create_index("ix_campaign_images_campaign_id", "campaign_images", ["campaign_id"])
    op.add_column("campaign_scene_cards", sa.Column("image_id", sa.Integer(), nullable=True))
    op.add_column(
        "campaign_planned_scenes", sa.Column("started_at", sa.DateTime(), nullable=True)
    )


def downgrade() -> None:
    op.drop_column("campaign_planned_scenes", "started_at")
    op.drop_column("campaign_scene_cards", "image_id")
    op.drop_index("ix_campaign_images_campaign_id", table_name="campaign_images")
    op.drop_table("campaign_images")
