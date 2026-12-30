"""sign in with Google: a pilgrim's Google id and email

Revision ID: 0003
Revises: 0002
"""

from alembic import op
import sqlalchemy as sa


revision = "0003"
down_revision = "0002"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("accounts", sa.Column("google_sub", sa.String(length=64), nullable=True))
    op.add_column("accounts", sa.Column("email", sa.String(length=254), nullable=True))
    op.create_index("uq_accounts_google_sub", "accounts", ["google_sub"], unique=True)


def downgrade() -> None:
    op.drop_index("uq_accounts_google_sub", table_name="accounts")
    with op.batch_alter_table("accounts") as batch:
        batch.drop_column("email")
        batch.drop_column("google_sub")
