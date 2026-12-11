"""PostgreSQL lifecycle tests for the Memory expiration status migration."""

import uuid

import pytest
from alembic.config import Config
from sqlalchemy import text
from sqlalchemy.exc import DBAPIError

from tests.integration.migration_schema_isolation import owned_migration_schema


def test_expiration_migration_upgrade_clean_downgrade_and_reupgrade(
    test_database_url: str, alembic_config: Config
) -> None:
    del alembic_config  # Private schema owns its own Alembic connection.
    with owned_migration_schema(test_database_url) as owned:
        connection = owned.connection
        owned.migrate(test_database_url, "upgrade", "0008_memory_proposals")
        owned.migrate(test_database_url, "upgrade", "0009_memory_expiration")
        memory_id = uuid.uuid4()
        connection.execute(
            text(
                "INSERT INTO memories (id, content, status) "
                "VALUES (:id, 'x', 'expired')"
            ),
            {"id": memory_id},
        )
        savepoint = connection.begin_nested()
        try:
            with pytest.raises(DBAPIError, match="cannot downgrade memory expiration"):
                owned.migrate(test_database_url, "downgrade", "0008_memory_proposals")
        finally:
            savepoint.rollback()
        owned.assert_owned(test_database_url)
        connection.execute(
            text("DELETE FROM memories WHERE id = :id"), {"id": memory_id}
        )
        owned.migrate(test_database_url, "downgrade", "0008_memory_proposals")
        owned.migrate(test_database_url, "upgrade", "head")
