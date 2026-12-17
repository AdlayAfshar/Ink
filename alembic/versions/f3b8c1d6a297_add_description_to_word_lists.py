"""add description to word lists

Revision ID: f3b8c1d6a297
Revises: d7a2b9e4c815
Create Date: 2026-12-16 22:45:00.000000

"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

# revision identifiers, used by Alembic.
revision: str = "f3b8c1d6a297"
down_revision: Union[str, Sequence[str], None] = "d7a2b9e4c815"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    # Nullable, so existing lists simply have no description.
    op.add_column(
        "word_lists",
        sa.Column("description", sa.String(length=280), nullable=True),
    )


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_column("word_lists", "description")
