"""create word lists tables

Revision ID: d7a2b9e4c815
Revises: c4e1f7a92b30
Create Date: 2026-12-15 12:30:00.000000

"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

# revision identifiers, used by Alembic.
revision: str = "d7a2b9e4c815"
down_revision: Union[str, Sequence[str], None] = "c4e1f7a92b30"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    op.create_table(
        "word_lists",
        sa.Column(
            "id",
            sa.UUID(as_uuid=False),
            server_default=sa.text("gen_random_uuid()"),
            nullable=False,
        ),
        sa.Column("user_id", sa.UUID(as_uuid=False), nullable=False),
        sa.Column("name", sa.String(length=80), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"]),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        op.f("ix_word_lists_user_id"), "word_lists", ["user_id"], unique=False
    )
    op.create_index(
        "uq_word_lists_user_id_lower_name",
        "word_lists",
        ["user_id", sa.text("lower(name)")],
        unique=True,
    )

    op.create_table(
        "word_list_items",
        sa.Column("list_id", sa.UUID(as_uuid=False), nullable=False),
        sa.Column("user_word_id", sa.UUID(as_uuid=False), nullable=False),
        sa.Column(
            "added_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(["list_id"], ["word_lists.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(
            ["user_word_id"], ["user_words.id"], ondelete="CASCADE"
        ),
        sa.PrimaryKeyConstraint("list_id", "user_word_id"),
    )
    op.create_index(
        op.f("ix_word_list_items_user_word_id"),
        "word_list_items",
        ["user_word_id"],
        unique=False,
    )


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_index(op.f("ix_word_list_items_user_word_id"), table_name="word_list_items")
    op.drop_table("word_list_items")
    op.drop_index("uq_word_lists_user_id_lower_name", table_name="word_lists")
    op.drop_index(op.f("ix_word_lists_user_id"), table_name="word_lists")
    op.drop_table("word_lists")
