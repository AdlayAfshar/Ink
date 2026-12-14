"""add definition and context sentence to user words

Revision ID: c4e1f7a92b30
Revises: a3138bd4431c
Create Date: 2026-12-14 15:20:00.000000

"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

# revision identifiers, used by Alembic.
revision: str = "c4e1f7a92b30"
down_revision: Union[str, Sequence[str], None] = "a3138bd4431c"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    op.add_column(
        "user_words",
        sa.Column("definition_id", sa.UUID(as_uuid=False), nullable=True),
    )
    op.add_column(
        "user_words",
        sa.Column("context_sentence", sa.Text(), nullable=True),
    )
    op.create_foreign_key(
        "fk_user_words_definition_id_word_definitions",
        "user_words",
        "word_definitions",
        ["definition_id"],
        ["id"],
    )


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_constraint(
        "fk_user_words_definition_id_word_definitions",
        "user_words",
        type_="foreignkey",
    )
    op.drop_column("user_words", "context_sentence")
    op.drop_column("user_words", "definition_id")
