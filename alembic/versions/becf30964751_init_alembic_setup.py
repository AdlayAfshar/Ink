"""init alembic setup

Revision ID: becf30964751
Revises:
Create Date: 2026-07-06 19:43:45.795015

"""

from collections.abc import Sequence

# revision identifiers, used by Alembic.
revision: str = "becf30964751"
down_revision: str | Sequence[str] | None = None
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    """Upgrade schema."""
    pass


def downgrade() -> None:
    """Downgrade schema."""
    pass
