"""PostgreSQL lifecycle tests for the Memory expiration status migration."""

import uuid

import pytest
from alembic.config import Config
from sqlalchemy import text
from sqlalchemy.exc import DBAPIError

from app.db.session import get_engine, reset_database_state
from tests.integration.conftest import run_verified_alembic


def test_expiration_migration_upgrade_clean_downgrade_and_reupgrade(
    test_database_url: str, alembic_config: Config
) -> None:
    run_verified_alembic(
        test_database_url, alembic_config, "downgrade", "0008_memory_proposals"
    )
    run_verified_alembic(
        test_database_url, alembic_config, "upgrade", "0009_memory_expiration"
    )
    with get_engine().begin() as connection:
        memory_id = uuid.uuid4()
        connection.execute(
            text(
                "INSERT INTO memories (id, content, status) "
                "VALUES (:id, 'x', 'expired')"
            ),
            {"id": memory_id},
        )
    with pytest.raises(DBAPIError, match="cannot downgrade memory expiration"):
        run_verified_alembic(
            test_database_url, alembic_config, "downgrade", "0008_memory_proposals"
        )
    with get_engine().begin() as connection:
        connection.execute(
            text("DELETE FROM memories WHERE id = :id"), {"id": memory_id}
        )
    run_verified_alembic(
        test_database_url, alembic_config, "downgrade", "0008_memory_proposals"
    )
    run_verified_alembic(test_database_url, alembic_config, "upgrade", "head")
    reset_database_state()
