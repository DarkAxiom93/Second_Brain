"""Connector schema migration lifecycle in an owned test schema."""

from sqlalchemy import inspect, text

from tests.integration.migration_schema_isolation import owned_migration_schema


def test_connector_migration_test_database_lifecycle(test_database_url: str) -> None:
    with owned_migration_schema(test_database_url) as owned:
        owned.migrate(test_database_url, "upgrade", "head")
        owned.migrate(test_database_url, "downgrade", "0011_automation_persistence")
        assert not inspect(owned.connection).has_table(
            "connector_accounts", schema=owned.schema
        )
        assert owned.connection.scalar(
            text("SELECT version_num FROM alembic_version")
        ) == ("0011_automation_persistence")
        owned.migrate(test_database_url, "upgrade", "head")
        assert inspect(owned.connection).has_table(
            "external_items", schema=owned.schema
        )
