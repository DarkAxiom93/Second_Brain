"""Behavioral safeguards for CP127 migration lifecycle schema isolation."""

import os
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from threading import Barrier

import pytest
from sqlalchemy import create_engine, text

from tests.integration.migration_schema_isolation import owned_migration_schema


def _public_snapshot(database_url: str) -> tuple[str, str | None, str | None]:
    engine = create_engine(database_url)
    try:
        with engine.connect() as connection:
            assert (
                connection.scalar(text("SELECT current_database()"))
                == "second_brain_test"
            )
            revision = connection.scalar(
                text("SELECT version_num FROM public.alembic_version")
            )
            memories = connection.scalar(
                text(
                    "SELECT md5(string_agg(id::text || content, ',' ORDER BY id)) "
                    "FROM public.memories"
                )
            )
            sources = connection.scalar(
                text(
                    "SELECT md5(string_agg(id::text || name, ',' ORDER BY id)) "
                    "FROM public.sources"
                )
            )
            return revision, memories, sources
    finally:
        engine.dispose()


def _schema_absent(database_url: str, schema: str) -> bool:
    engine = create_engine(database_url)
    try:
        with engine.connect() as connection:
            assert (
                connection.scalar(text("SELECT current_database()"))
                == "second_brain_test"
            )
            return (
                connection.scalar(
                    text("SELECT 1 FROM pg_namespace WHERE nspname = :schema"),
                    {"schema": schema},
                )
                is None
            )
    finally:
        engine.dispose()


def test_owned_schema_migration_preserves_public_and_rolls_back(
    test_database_url: str,
) -> None:
    before = _public_snapshot(test_database_url)
    with owned_migration_schema(test_database_url) as owned:
        schema = owned.schema
        owned.migrate(test_database_url, "upgrade", "0002_projects_memories")
        owned.migrate(test_database_url, "upgrade", "0003_sources")
        assert (
            owned.connection.scalar(text("SELECT version_num FROM alembic_version"))
            == "0003_sources"
        )
        assert owned.connection.scalar(text("SELECT current_schema()")) == schema
        owned.migrate(test_database_url, "downgrade", "0002_projects_memories")
        assert (
            owned.connection.scalar(text("SELECT version_num FROM alembic_version"))
            == "0002_projects_memories"
        )
        assert _public_snapshot(test_database_url) == before
    assert _schema_absent(test_database_url, schema)
    assert _public_snapshot(test_database_url) == before


def test_schema_refuses_wrong_database_and_identity_substitution(
    test_database_url: str,
) -> None:
    wrong_url = test_database_url.replace("/second_brain_test", "/second_brain")
    with (
        pytest.raises(pytest.UsageError, match="second_brain_test URL"),
        owned_migration_schema(wrong_url),
    ):
        pass
    with owned_migration_schema(test_database_url) as owned:
        schema = owned.schema
        with pytest.raises(pytest.UsageError, match="second_brain_test URL"):
            owned.migrate(wrong_url, "upgrade", "0002_projects_memories")
        with pytest.raises(pytest.UsageError, match="shared schema"):
            owned.connection.execute(
                text("CREATE TABLE public.cp127_forbidden (id integer)")
            )
        owned.schema = "public"
        with pytest.raises(pytest.UsageError, match="exact run identity"):
            owned.migrate(test_database_url, "upgrade", "0002_projects_memories")
        owned.schema = schema
        with pytest.raises(pytest.UsageError, match="extension migration"):
            owned.migrate(test_database_url, "downgrade", "0001_enable_pgvector")
        owned.connection.execute(
            text("SELECT set_config('search_path', 'public', true)")
        )
        with pytest.raises(pytest.UsageError, match="resolution mismatch"):
            owned.migrate(test_database_url, "upgrade", "0002_projects_memories")
    assert _schema_absent(test_database_url, schema)


def test_schema_ownership_mismatch_and_interrupted_run_preserve_public(
    test_database_url: str,
) -> None:
    before = _public_snapshot(test_database_url)
    with (
        pytest.raises(RuntimeError, match="injected interruption"),
        owned_migration_schema(test_database_url) as owned,
    ):
        schema = owned.schema
        owned.migrate(test_database_url, "upgrade", "0002_projects_memories")
        owned.assert_owned(test_database_url)
        owned.connection.execute(
            text(f'UPDATE "{schema}".cp127_owner SET token = :token'),
            {"token": "substituted"},
        )
        with pytest.raises(pytest.UsageError, match="nonce mismatch"):
            owned.migrate(test_database_url, "upgrade", "0002_projects_memories")
        raise RuntimeError("injected interruption")
    assert _schema_absent(test_database_url, schema)
    assert _public_snapshot(test_database_url) == before


def test_repeated_runs_have_distinct_schema_and_never_reuse_prior_run(
    test_database_url: str,
) -> None:
    names = []
    for _ in range(2):
        with owned_migration_schema(test_database_url) as owned:
            names.append(owned.schema)
            owned.migrate(test_database_url, "upgrade", "0002_projects_memories")
        assert _schema_absent(test_database_url, names[-1])
    assert len(set(names)) == 2


def test_unqualified_missing_table_falls_back_to_public(
    test_database_url: str,
) -> None:
    """Prove search_path alone is insufficient for whole-suite write isolation."""
    with owned_migration_schema(test_database_url) as owned:
        resolved = owned.connection.scalar(
            text(
                "SELECT n.nspname FROM pg_class c "
                "JOIN pg_namespace n ON n.oid = c.relnamespace "
                "WHERE c.oid = to_regclass('memories')"
            )
        )
        assert resolved == "public"
        assert owned.connection.scalar(
            text(
                "SELECT has_table_privilege(current_user, 'public.memories', 'DELETE')"
            )
        )
        engine = create_engine(test_database_url)
        try:
            with engine.connect() as other_connection:
                assert other_connection.scalar(text("SELECT current_database()")) == (
                    "second_brain_test"
                )
                assert other_connection.scalar(text("SELECT current_schema()")) == (
                    "public"
                )
        finally:
            engine.dispose()


def test_private_only_search_path_cannot_resolve_vector_type(
    test_database_url: str,
) -> None:
    """Show why removing public from the path needs a pgvector type design."""
    with owned_migration_schema(test_database_url) as owned:
        owned.connection.execute(
            text("SELECT set_config('search_path', :path, true)"),
            {"path": owned.schema},
        )
        assert owned.connection.scalar(text("SELECT current_schema()")) == owned.schema
        assert owned.connection.scalar(text("SELECT to_regtype('vector')")) is None
        assert (
            owned.connection.scalar(text("SELECT to_regtype('public.vector')"))
            is not None
        )


def test_unbound_subprocess_resolves_shared_schema(test_database_url: str) -> None:
    """A new process does not inherit the transaction-local schema path."""
    code = (
        "import os; from sqlalchemy import create_engine, text; "
        "e=create_engine(os.environ['TEST_DATABASE_URL']); "
        "c=e.connect(); print(c.scalar(text('SELECT current_schema()'))); "
        "c.close(); e.dispose()"
    )
    with owned_migration_schema(test_database_url):
        env = {**os.environ, "TEST_DATABASE_URL": test_database_url}
        result = subprocess.run(
            [sys.executable, "-c", code],
            env=env,
            capture_output=True,
            text=True,
            check=True,
            timeout=20,
        )
        assert result.stdout.strip() == "public"


def test_concurrent_owned_migration_schemas_do_not_collide(
    test_database_url: str,
) -> None:
    barrier = Barrier(2)

    def run_one() -> str:
        with owned_migration_schema(test_database_url) as owned:
            barrier.wait(timeout=15)
            owned.assert_owned(test_database_url)
            return owned.schema

    with ThreadPoolExecutor(max_workers=2) as executor:
        futures = [executor.submit(run_one) for _ in range(2)]
        names = [future.result(timeout=30) for future in futures]
    assert len(set(names)) == 2
    assert all(_schema_absent(test_database_url, name) for name in names)
