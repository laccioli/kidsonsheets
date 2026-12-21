"""Atmosfera da mesa: relógio e notas, cartões da cena e ameaças.

Revision ID: 0011_campaign_atmosphere
Revises: 0010_campaign_npc_age_group
Create Date: 2026-12-20
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0011_campaign_atmosphere"
down_revision: str | Sequence[str] | None = "0010_campaign_npc_age_group"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # Só cria tabelas novas (nunca batch_alter_table: recriar tabela apaga filhos em cascata).
    op.create_table(
        "campaign_atmosphere",
        sa.Column("campaign_id", sa.Integer(), nullable=False),
        sa.Column("clock_day", sa.Text(), nullable=False, server_default=sa.text("''")),
        sa.Column("clock_time", sa.Text(), nullable=False, server_default=sa.text("''")),
        sa.Column("clock_scene", sa.Text(), nullable=False, server_default=sa.text("''")),
        sa.Column("notes", sa.Text(), nullable=False, server_default=sa.text("''")),
        sa.Column("updated_at", sa.DateTime(), nullable=False),
        sa.ForeignKeyConstraint(
            ["campaign_id"],
            ["campaigns.id"],
            name="fk_campaign_atmosphere_campaign_id_campaigns",
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("campaign_id", name="pk_campaign_atmosphere"),
    )

    op.create_table(
        "campaign_scene_cards",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("campaign_id", sa.Integer(), nullable=False),
        sa.Column("kind", sa.Text(), nullable=False),
        sa.Column("title", sa.Text(), nullable=False),
        sa.Column("body", sa.Text(), nullable=False, server_default=sa.text("''")),
        sa.Column("archived", sa.Boolean(), nullable=False, server_default=sa.text("0")),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.ForeignKeyConstraint(
            ["campaign_id"],
            ["campaigns.id"],
            name="fk_campaign_scene_cards_campaign_id_campaigns",
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name="pk_campaign_scene_cards"),
    )
    op.create_index("ix_campaign_scene_cards_campaign_id", "campaign_scene_cards", ["campaign_id"])

    op.create_table(
        "campaign_threats",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("campaign_id", sa.Integer(), nullable=False),
        sa.Column("name", sa.Text(), nullable=False),
        sa.Column("psyche", sa.Integer(), nullable=True),
        sa.Column("rules", sa.Text(), nullable=False, server_default=sa.text("''")),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.ForeignKeyConstraint(
            ["campaign_id"],
            ["campaigns.id"],
            name="fk_campaign_threats_campaign_id_campaigns",
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name="pk_campaign_threats"),
    )
    op.create_index("ix_campaign_threats_campaign_id", "campaign_threats", ["campaign_id"])


def downgrade() -> None:
    op.drop_index("ix_campaign_threats_campaign_id", table_name="campaign_threats")
    op.drop_table("campaign_threats")
    op.drop_index("ix_campaign_scene_cards_campaign_id", table_name="campaign_scene_cards")
    op.drop_table("campaign_scene_cards")
    op.drop_table("campaign_atmosphere")
