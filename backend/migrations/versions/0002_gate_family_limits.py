"""gate outcomes, family check-in, shared limits, change counter, translated announcements

Revision ID: 0002
Revises: 0001
"""

from alembic import op
import sqlalchemy as sa


revision = "0002"
down_revision = "0001"
branch_labels = None
depends_on = None


NEW_COLUMNS = {
    "sessions": [
        sa.Column("demo", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("device", sa.String(length=16), nullable=True),
    ],
    "queue_settings": [
        sa.Column("revision", sa.Integer(), nullable=False, server_default=sa.text("0")),
        sa.Column("seeded_for", sa.String(length=20), nullable=True),
    ],
    "alerts": [
        sa.Column("code", sa.String(length=20), nullable=True),
        sa.Column("subject", sa.String(length=60), nullable=True),
        sa.Column("device", sa.String(length=16), nullable=True),
    ],
    "announcements": [
        sa.Column("preset", sa.String(length=20), nullable=True),
        sa.Column("text_te", sa.String(length=400), nullable=True),
        sa.Column("text_hi", sa.String(length=400), nullable=True),
        sa.Column("device", sa.String(length=16), nullable=True),
    ],
    "scans": [
        sa.Column("reason", sa.String(length=20), nullable=True),
        sa.Column("params", sa.JSON(), nullable=True),
    ],
    "family_members": [sa.Column("seen_at", sa.BigInteger(), nullable=True)],
    "audit_log": [sa.Column("device", sa.String(length=16), nullable=True)],
}


def upgrade() -> None:
    op.create_table(
        "rate_hits",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("key", sa.String(length=120), nullable=False),
        sa.Column("at", sa.BigInteger(), nullable=False),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_rate_hits_key_at", "rate_hits", ["key", "at"])
    for table, columns in NEW_COLUMNS.items():
        with op.batch_alter_table(table) as batch:
            for column in columns:
                batch.add_column(column)


def downgrade() -> None:
    for table, columns in NEW_COLUMNS.items():
        with op.batch_alter_table(table) as batch:
            for column in columns:
                batch.drop_column(column.name)
    op.drop_index("ix_rate_hits_key_at", table_name="rate_hits")
    op.drop_table("rate_hits")
