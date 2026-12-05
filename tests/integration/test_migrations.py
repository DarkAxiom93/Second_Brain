"""Integration tests for the pgvector baseline migration."""

import uuid

from alembic.config import Config
from alembic.script import ScriptDirectory
from sqlalchemy import inspect, text

from app.db.session import get_engine
from tests.integration.conftest import run_verified_alembic


def test_alembic_upgrade_reaches_head(migrated_test_database: None) -> None:
    with get_engine().connect() as connection:
        revision = connection.scalar(text("SELECT version_num FROM alembic_version"))

    assert revision == "0018_extraction_reconciliation"


def test_alembic_version_table_exists(migrated_test_database: None) -> None:
    assert inspect(get_engine()).has_table("alembic_version")


def test_vector_extension_is_installed_at_expected_version(
    migrated_test_database: None,
) -> None:
    with get_engine().connect() as connection:
        version = connection.scalar(
            text("SELECT extversion FROM pg_extension WHERE extname = 'vector'")
        )

    assert version == "0.8.5"


def test_only_approved_application_tables_exist(migrated_test_database: None) -> None:
    inspector = inspect(get_engine())
    tables = set(inspector.get_table_names(schema="public"))

    assert tables == {
        "alembic_version",
        "projects",
        "memories",
        "sources",
        "memory_sources",
        "memory_embeddings",
        "source_documents",
        "source_chunks",
        "memory_extraction_runs",
        "memory_extraction_operations",
        "memory_proposals",
        "agent_runs",
        "agent_steps",
        "tool_invocations",
        "approval_requests",
        "agent_events",
        "automations",
        "automation_occurrences",
        "automation_notifications",
        "connector_accounts",
        "connector_sync_runs",
        "external_items",
        "external_item_imports",
        "connector_refresh_schedules",
        "connector_refresh_occurrences",
        "connector_refresh_notifications",
        "calendar_account_revisions",
        "calendar_identities",
        "calendar_sync_runs",
        "calendar_event_revisions",
        "calendar_event_observations",
        "capture_items",
    }
    unique_columns = {
        tuple(value["column_names"])
        for value in inspector.get_unique_constraints("external_item_imports")
    }
    assert unique_columns == {("external_item_id",), ("source_document_id",)}
    foreign_keys = {
        (tuple(value["constrained_columns"]), value["referred_table"])
        for value in inspector.get_foreign_keys("external_item_imports")
    }
    assert foreign_keys == {
        (("external_item_id",), "external_items"),
        (("source_document_id",), "source_documents"),
    }
    evidence_column = next(
        value
        for value in inspector.get_columns("calendar_sync_runs")
        if value["name"] == "observation_evidence_version"
    )
    assert evidence_column["nullable"] is True
    assert evidence_column["default"] is None
    observation_uniques = {
        tuple(value["column_names"])
        for value in inspector.get_unique_constraints("calendar_event_observations")
    }
    assert observation_uniques == {("sync_run_id", "occurrence_key")}
    observation_fks = {
        (tuple(value["constrained_columns"]), value["referred_table"])
        for value in inspector.get_foreign_keys("calendar_event_observations")
    }
    assert observation_fks == {
        (
            ("sync_run_id", "calendar_identity_id", "account_revision_id"),
            "calendar_sync_runs",
        ),
        (
            (
                "event_revision_id",
                "account_revision_id",
                "calendar_identity_id",
                "occurrence_key",
            ),
            "calendar_event_revisions",
        ),
    }


def test_migration_graph_has_expected_single_head(
    migrated_test_database: None,
    alembic_config: Config,
) -> None:
    script = ScriptDirectory.from_config(alembic_config)
    assert script.get_heads() == ["0018_extraction_reconciliation"]
    assert script.get_revision("0018_extraction_reconciliation").down_revision == (
        "0017_capture_items"
    )
    assert script.get_revision("0017_capture_items").down_revision == (
        "0016_calendar_event_observations"
    )
    assert script.get_revision("0016_calendar_event_observations").down_revision == (
        "0015_calendar_persistence"
    )
    assert script.get_revision("0015_calendar_persistence").down_revision == (
        "0014_connector_refresh_schedules"
    )
    assert script.get_revision("0014_connector_refresh_schedules").down_revision == (
        "0013_external_item_imports"
    )
    assert script.get_revision("0013_external_item_imports").down_revision == (
        "0012_connector_persistence"
    )
    assert script.get_revision("0012_connector_persistence").down_revision == (
        "0011_automation_persistence"
    )
    assert script.get_revision("0011_automation_persistence").down_revision == (
        "0010_agent_runtime_persistence"
    )
    assert script.get_revision("0010_agent_runtime_persistence").down_revision == (
        "0009_memory_expiration"
    )
    assert script.get_revision("0008_memory_proposals").down_revision == (
        "0007_source_documents"
    )
    assert script.get_revision("0007_source_documents").down_revision == (
        "0006_memory_embeddings"
    )
    assert script.get_revision("0006_memory_embeddings").down_revision == (
        "0005_memory_search"
    )
    assert script.get_revision("0004_memory_metadata").down_revision == "0003_sources"
    assert script.get_revision("0002_projects_memories").down_revision == (
        "0001_enable_pgvector"
    )


def test_automation_migration_test_database_downgrade_upgrade_lifecycle(
    migrated_test_database: None,
    test_database_url: str,
    alembic_config: Config,
) -> None:
    try:
        run_verified_alembic(
            test_database_url,
            alembic_config,
            "downgrade",
            "0010_agent_runtime_persistence",
        )
        assert not inspect(get_engine()).has_table("automations")
        with get_engine().connect() as connection:
            assert (
                connection.scalar(text("SELECT version_num FROM alembic_version"))
                == "0010_agent_runtime_persistence"
            )
    finally:
        run_verified_alembic(test_database_url, alembic_config, "upgrade", "head")
    assert inspect(get_engine()).has_table("automations")


def test_capture_migration_upgrades_exact_0016_to_0017(
    migrated_test_database: None,
    test_database_url: str,
    alembic_config: Config,
) -> None:
    try:
        run_verified_alembic(
            test_database_url,
            alembic_config,
            "downgrade",
            "0016_calendar_event_observations",
        )
        assert not inspect(get_engine()).has_table("capture_items")
        run_verified_alembic(
            test_database_url,
            alembic_config,
            "upgrade",
            "0017_capture_items",
        )
        assert inspect(get_engine()).has_table("capture_items")
        with get_engine().connect() as connection:
            assert (
                connection.scalar(text("SELECT version_num FROM alembic_version"))
                == "0017_capture_items"
            )
    finally:
        run_verified_alembic(test_database_url, alembic_config, "upgrade", "head")


def test_extraction_reconciliation_migration_preserves_runs_and_lifecycle(
    migrated_test_database: None,
    test_database_url: str,
    alembic_config: Config,
) -> None:
    source_id, document_id = uuid.uuid4(), uuid.uuid4()
    failed_id, pending_id = uuid.uuid4(), uuid.uuid4()
    try:
        run_verified_alembic(
            test_database_url,
            alembic_config,
            "downgrade",
            "0017_capture_items",
        )
        with get_engine().begin() as connection:
            assert connection.scalar(text("SELECT current_database()")) == (
                "second_brain_test"
            )
            connection.execute(
                text(
                    "INSERT INTO sources (id, source_type, name) "
                    "VALUES (:id, 'note', :name)"
                ),
                {"id": source_id, "name": f"cp125-migration-{source_id}"},
            )
            connection.execute(
                text(
                    "INSERT INTO source_documents "
                    "(id, source_id, media_type, ingestion_status) "
                    "VALUES (:id, :source_id, 'text/plain', 'extracted')"
                ),
                {"id": document_id, "source_id": source_id},
            )
            connection.execute(
                text(
                    "INSERT INTO memory_extraction_runs "
                    "(id, document_id, provider, model, prompt_version, input_hash, "
                    "run_status, error_code) VALUES "
                    "(:failed, :document, 'openai', 'legacy-failed', 'v1', :hash1, "
                    "'failed', 'invalid_provider_response'), "
                    "(:pending, :document, 'openai', 'legacy-pending', 'v1', :hash2, "
                    "'pending', NULL)"
                ),
                {
                    "failed": failed_id,
                    "pending": pending_id,
                    "document": document_id,
                    "hash1": "a" * 64,
                    "hash2": "b" * 64,
                },
            )
        run_verified_alembic(test_database_url, alembic_config, "upgrade", "head")
        with get_engine().connect() as connection:
            rows = connection.execute(
                text(
                    "SELECT id, attempt, run_status, error_code "
                    "FROM memory_extraction_runs WHERE id IN (:failed, :pending) "
                    "ORDER BY model"
                ),
                {"failed": failed_id, "pending": pending_id},
            ).all()
        assert {(row.attempt, row.run_status, row.error_code) for row in rows} == {
            (1, "failed", "invalid_provider_response"),
            (1, "pending", None),
        }

        inspector = inspect(get_engine())
        assert inspector.has_table("memory_extraction_operations")
        operation_columns = {
            column["name"]: column
            for column in inspector.get_columns("memory_extraction_operations")
        }
        assert operation_columns["id"]["nullable"] is False
        assert operation_columns["run_id"]["nullable"] is False
        assert operation_columns["project_id"]["nullable"] is True
        assert {
            index["name"]
            for index in inspector.get_indexes("memory_extraction_operations")
        } == {"ix_memory_extraction_operations_run_id"}
        assert {
            (tuple(fk["constrained_columns"]), fk["referred_table"])
            for fk in inspector.get_foreign_keys("memory_extraction_operations")
        } == {
            (("run_id",), "memory_extraction_runs"),
            (("source_id",), "sources"),
            (("document_id",), "source_documents"),
            (("project_id",), "projects"),
        }

        run_verified_alembic(
            test_database_url,
            alembic_config,
            "downgrade",
            "0017_capture_items",
        )
        assert not inspect(get_engine()).has_table("memory_extraction_operations")
        with get_engine().connect() as connection:
            preserved = connection.execute(
                text(
                    "SELECT run_status, error_code FROM memory_extraction_runs "
                    "WHERE id IN (:failed, :pending)"
                ),
                {"failed": failed_id, "pending": pending_id},
            ).all()
        assert {(row.run_status, row.error_code) for row in preserved} == {
            ("failed", "invalid_provider_response"),
            ("pending", None),
        }
        run_verified_alembic(test_database_url, alembic_config, "upgrade", "head")
    finally:
        run_verified_alembic(test_database_url, alembic_config, "upgrade", "head")
        with get_engine().begin() as connection:
            assert connection.scalar(text("SELECT current_database()")) == (
                "second_brain_test"
            )
            connection.execute(
                text("DELETE FROM sources WHERE id = :source_id"),
                {"source_id": source_id},
            )
