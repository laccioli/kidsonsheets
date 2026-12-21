"""Cenas planejadas: tabela campaign_planned_scenes e a cena que criou cada cartão.

Revision ID: 0015_planned_scenes
Revises: 0014_scene_source_clock_date
Create Date: 2026-12-20
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0015_planned_scenes"
down_revision: str | Sequence[str] | None = "0014_scene_source_clock_date"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # Tabela nova e add_column (nunca batch_alter_table: recriar tabela apaga filhos em cascata).
    op.create_table(
        "campaign_planned_scenes",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("campaign_id", sa.Integer(), nullable=False),
        sa.Column("title", sa.Text(), nullable=False),
        sa.Column("time", sa.Text(), nullable=False, server_default=sa.text("''")),
        sa.Column("npcs", sa.JSON(), nullable=False, server_default=sa.text("'[]'")),
        sa.Column("clues", sa.JSON(), nullable=False, server_default=sa.text("'[]'")),
        sa.Column("done", sa.Boolean(), nullable=False, server_default=sa.text("0")),
        sa.Column("playing", sa.Boolean(), nullable=False, server_default=sa.text("0")),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.ForeignKeyConstraint(
            ["campaign_id"],
            ["campaigns.id"],
            name="fk_campaign_planned_scenes_campaign_id_campaigns",
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name="pk_campaign_planned_scenes"),
    )
    op.create_index(
        "ix_campaign_planned_scenes_campaign_id", "campaign_planned_scenes", ["campaign_id"]
    )
    op.add_column(
        "campaign_scene_cards", sa.Column("planned_scene_id", sa.Integer(), nullable=True)
    )


def downgrade() -> None:
    op.drop_column("campaign_scene_cards", "planned_scene_id")
    op.drop_index("ix_campaign_planned_scenes_campaign_id", table_name="campaign_planned_scenes")
    op.drop_table("campaign_planned_scenes")
