"""Quadro de investigação da mesa: revisão, peças e linhas.

Revision ID: 0018_campaign_board
Revises: 0017_planned_scene_description
Create Date: 2026-12-23
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0018_campaign_board"
down_revision: str | Sequence[str] | None = "0017_planned_scene_description"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # Só tabelas novas (nunca batch_alter_table: recriar tabela apaga filhos em cascata).
    op.create_table(
        "campaign_boards",
        sa.Column("campaign_id", sa.Integer(), nullable=False),
        sa.Column("rev", sa.Integer(), nullable=False, server_default=sa.text("0")),
        sa.ForeignKeyConstraint(
            ["campaign_id"],
            ["campaigns.id"],
            name="fk_campaign_boards_campaign_id_campaigns",
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("campaign_id", name="pk_campaign_boards"),
    )
    # AUTOINCREMENT: o id de peça ou linha apagada nunca volta (a tela junta as mudanças pelo id).
    op.create_table(
        "campaign_board_items",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("campaign_id", sa.Integer(), nullable=False),
        sa.Column("kind", sa.Text(), nullable=False),
        sa.Column("x", sa.Float(), nullable=False),
        sa.Column("y", sa.Float(), nullable=False),
        sa.Column("w", sa.Float(), nullable=False),
        sa.Column("rotation", sa.Float(), nullable=False),
        sa.Column("z", sa.Integer(), nullable=False),
        sa.Column("color", sa.Text(), nullable=False, server_default=sa.text("''")),
        sa.Column("title", sa.Text(), nullable=False, server_default=sa.text("''")),
        sa.Column("body", sa.Text(), nullable=False, server_default=sa.text("''")),
        sa.Column("image_file", sa.Text(), nullable=True),
        sa.Column("rev", sa.Integer(), nullable=False),
        sa.Column("created_by", sa.Integer(), nullable=True),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.Column("updated_at", sa.DateTime(), nullable=False),
        sa.ForeignKeyConstraint(
            ["campaign_id"],
            ["campaigns.id"],
            name="fk_campaign_board_items_campaign_id_campaigns",
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name="pk_campaign_board_items"),
        sqlite_autoincrement=True,
    )
    op.create_index(
        "ix_campaign_board_items_campaign_id", "campaign_board_items", ["campaign_id"]
    )
    op.create_table(
        "campaign_board_links",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("campaign_id", sa.Integer(), nullable=False),
        sa.Column("a_id", sa.Integer(), nullable=False),
        sa.Column("b_id", sa.Integer(), nullable=False),
        sa.Column("label", sa.Text(), nullable=False, server_default=sa.text("''")),
        sa.Column("rev", sa.Integer(), nullable=False),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.ForeignKeyConstraint(
            ["campaign_id"],
            ["campaigns.id"],
            name="fk_campaign_board_links_campaign_id_campaigns",
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name="pk_campaign_board_links"),
        sqlite_autoincrement=True,
    )
    op.create_index(
        "ix_campaign_board_links_campaign_id", "campaign_board_links", ["campaign_id"]
    )


def downgrade() -> None:
    op.drop_index("ix_campaign_board_links_campaign_id", table_name="campaign_board_links")
    op.drop_table("campaign_board_links")
    op.drop_index("ix_campaign_board_items_campaign_id", table_name="campaign_board_items")
    op.drop_table("campaign_board_items")
    op.drop_table("campaign_boards")
