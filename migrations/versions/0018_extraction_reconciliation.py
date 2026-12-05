"""Add authorization-bound extraction operation identities and attempt fencing."""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0018_extraction_reconciliation"
down_revision: str | None = "0017_capture_items"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "memory_extraction_runs",
        sa.Column("attempt", sa.Integer(), server_default="1", nullable=False),
    )
    op.create_check_constraint(
        "ck_memory_extraction_runs_attempt", "memory_extraction_runs", "attempt > 0"
    )
    op.create_table(
        "memory_extraction_operations",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("run_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("attempt", sa.Integer(), nullable=False),
        sa.Column("source_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("document_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("scope_kind", sa.String(20), nullable=False),
        sa.Column("project_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("provider", sa.String(50), nullable=False),
        sa.Column("model", sa.String(100), nullable=False),
        sa.Column("prompt_version", sa.String(50), nullable=False),
        sa.Column("input_hash", sa.CHAR(64), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.CheckConstraint(
            "attempt > 0", name="ck_memory_extraction_operations_attempt"
        ),
        sa.CheckConstraint(
            "scope_kind IN ('legacy', 'unassigned', 'project')",
            name="ck_memory_extraction_operations_scope_kind",
        ),
        sa.CheckConstraint(
            "(scope_kind = 'project' AND project_id IS NOT NULL) OR "
            "(scope_kind <> 'project' AND project_id IS NULL)",
            name="ck_memory_extraction_operations_scope_fields",
        ),
        sa.CheckConstraint(
            "input_hash ~ '^[0-9a-f]{64}$'",
            name="ck_memory_extraction_operations_input_hash",
        ),
        sa.ForeignKeyConstraint(
            ["run_id"], ["memory_extraction_runs.id"], ondelete="CASCADE"
        ),
        sa.ForeignKeyConstraint(["source_id"], ["sources.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(
            ["document_id"], ["source_documents.id"], ondelete="CASCADE"
        ),
        sa.ForeignKeyConstraint(["project_id"], ["projects.id"], ondelete="RESTRICT"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        "ix_memory_extraction_operations_run_id",
        "memory_extraction_operations",
        ["run_id"],
    )


def downgrade() -> None:
    op.drop_index(
        "ix_memory_extraction_operations_run_id",
        table_name="memory_extraction_operations",
    )
    op.drop_table("memory_extraction_operations")
    op.drop_constraint(
        "ck_memory_extraction_runs_attempt", "memory_extraction_runs", type_="check"
    )
    op.drop_column("memory_extraction_runs", "attempt")
