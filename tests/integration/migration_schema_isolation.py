"""Transaction-scoped schema for migration lifecycle tests only."""

from __future__ import annotations

import os
import re
import uuid
from collections.abc import Iterator
from contextlib import contextmanager
from pathlib import Path
from threading import RLock

import pytest
from alembic import command
from alembic.config import Config
from sqlalchemy import Connection, create_engine, event, text
from sqlalchemy.engine import make_url

from tests.integration.conftest import TEST_DATABASE_NAME

_SCHEMA_PATTERN = re.compile(r"cp127_mig_[0-9a-f]{32}\Z")
_DESTRUCTIVE_SQL = re.compile(
    r"\A\s*(?:CREATE|DROP|ALTER|TRUNCATE|DELETE|UPDATE|INSERT|DO)\b",
    re.IGNORECASE,
)
_SHARED_REFERENCE = re.compile(r'\b(?:public|pg_catalog)"?\s*\.', re.IGNORECASE)
_REVISIONS = Path(__file__).resolve().parents[2] / "migrations" / "versions"
_ALEMBIC_LOCK = RLock()


def _assert_test_url(database_url: str) -> None:
    url = make_url(database_url)
    manifest = os.environ.get("CP127_ISOLATED_MANIFEST")
    if manifest:
        from scripts.isolated_test_db import url as owned_url
        from scripts.isolated_test_db import verify

        if database_url != owned_url(verify(Path(manifest))):
            raise pytest.UsageError(
                "migration schema requires exact second_brain_test URL"
            )
        return
    if (
        url.database != TEST_DATABASE_NAME
        or url.host != "127.0.0.1"
        or url.port != 5433
    ):
        raise pytest.UsageError("migration schema requires exact second_brain_test URL")


def _assert_migrations_isolatable() -> None:
    """Refuse lifecycle migrations that can target shared schemas/extensions."""
    for path in _REVISIONS.glob("*.py"):
        if path.name.startswith("0001_"):
            continue  # The private schema is stamped past the extension migration.
        source = path.read_text(encoding="utf-8").upper()
        if _SHARED_REFERENCE.search(source) or any(
            marker in source
            for marker in (
                "CREATE EXTENSION",
                "DROP EXTENSION",
                "AUTOCOMMIT",
                "CONCURRENTLY",
            )
        ):
            raise pytest.UsageError(f"migration isolation refused: {path.name}")


class OwnedMigrationSchema:
    """An uncommitted schema whose exact identity is checked before each action."""

    def __init__(self, connection: Connection, schema: str, token: str, oid: int):
        self.connection = connection
        self.schema = schema
        self.token = token
        self.oid = oid

    def assert_owned(self, database_url: str) -> None:
        _assert_test_url(database_url)
        if not _SCHEMA_PATTERN.fullmatch(self.schema):
            raise pytest.UsageError("migration schema name is not exact run identity")
        connection = self.connection
        if connection.scalar(text("SELECT current_database()")) != TEST_DATABASE_NAME:
            raise pytest.UsageError("migration schema database identity mismatch")
        if connection.scalar(text("SELECT current_schema()")) != self.schema:
            raise pytest.UsageError("migration schema resolution mismatch")
        schemas = connection.scalar(text("SELECT current_schemas(false)"))
        if list(schemas) != [self.schema, "public"]:
            raise pytest.UsageError("migration schema search_path mismatch")
        row = connection.execute(
            text(
                "SELECT n.oid, n.nspowner = "
                "(SELECT oid FROM pg_roles WHERE rolname = current_user) "
                "FROM pg_namespace n WHERE n.nspname = :schema"
            ),
            {"schema": self.schema},
        ).one_or_none()
        if row != (self.oid, True):
            raise pytest.UsageError("migration schema catalog ownership mismatch")
        token = connection.scalar(
            text(f'SELECT token FROM "{self.schema}".cp127_owner')
        )
        if token != self.token:
            raise pytest.UsageError("migration schema nonce mismatch")

    def migrate(self, database_url: str, action: str, revision: str) -> None:
        """Run only private-schema revisions, never extension migration 0001."""
        if action not in {"upgrade", "downgrade"}:
            raise pytest.UsageError("unsupported migration action")
        if revision in {"base", "0001_enable_pgvector"}:
            raise pytest.UsageError("extension migration is outside private schema")
        _assert_migrations_isolatable()
        self.assert_owned(database_url)
        config = Config("alembic.ini")
        config.attributes["connection"] = self.connection
        config.attributes["version_table_schema"] = self.schema
        with _ALEMBIC_LOCK:
            if action == "upgrade":
                command.upgrade(config, revision)
            else:
                command.downgrade(config, revision)
        self.assert_owned(database_url)


@contextmanager
def owned_migration_schema(database_url: str) -> Iterator[OwnedMigrationSchema]:
    """Create an exact-owned schema; rollback removes every test-owned object."""
    _assert_test_url(database_url)
    _assert_migrations_isolatable()
    schema = "cp127_mig_" + uuid.uuid4().hex
    token = uuid.uuid4().hex
    engine = create_engine(database_url)
    created = False
    try:
        with engine.connect() as connection:
            transaction = connection.begin()
            try:
                if (
                    connection.scalar(text("SELECT current_database()"))
                    != TEST_DATABASE_NAME
                ):
                    raise pytest.UsageError(
                        "migration schema database identity mismatch"
                    )
                if (
                    connection.scalar(
                        text("SELECT 1 FROM pg_namespace WHERE nspname = :schema"),
                        {"schema": schema},
                    )
                    is not None
                ):
                    raise pytest.UsageError("migration schema collision")
                connection.execute(text(f'CREATE SCHEMA "{schema}"'))
                created = True
                connection.execute(
                    text(f'CREATE TABLE "{schema}".cp127_owner (token text NOT NULL)')
                )
                connection.execute(
                    text(f'INSERT INTO "{schema}".cp127_owner (token) VALUES (:token)'),
                    {"token": token},
                )
                connection.execute(
                    text("SELECT set_config('search_path', :path, true)"),
                    {"path": f"{schema},public"},
                )
                oid = connection.scalar(
                    text("SELECT oid FROM pg_namespace WHERE nspname = :schema"),
                    {"schema": schema},
                )
                owned = OwnedMigrationSchema(connection, schema, token, oid)
                owned.assert_owned(database_url)

                def guard_destructive_sql(
                    active_connection: Connection,
                    _cursor: object,
                    statement: str,
                    _parameters: object,
                    _context: object,
                    _executemany: bool,
                ) -> None:
                    if _DESTRUCTIVE_SQL.match(statement):
                        owned.assert_owned(database_url)
                        if _SHARED_REFERENCE.search(statement) or re.search(
                            r"\bEXTENSION\b", statement, re.IGNORECASE
                        ):
                            raise pytest.UsageError(
                                "migration SQL targets shared schema or extension"
                            )

                event.listen(connection, "before_cursor_execute", guard_destructive_sql)
                config = Config("alembic.ini")
                config.attributes["connection"] = connection
                config.attributes["version_table_schema"] = schema
                with _ALEMBIC_LOCK:
                    command.stamp(config, "0001_enable_pgvector")
                owned.assert_owned(database_url)
                if (
                    connection.scalar(
                        text("SELECT to_regclass(:table_name)"),
                        {"table_name": f"{schema}.alembic_version"},
                    )
                    is None
                ):
                    raise pytest.UsageError("private Alembic version table missing")
                yield owned
            finally:
                transaction.rollback()
    finally:
        engine.dispose()
        if created:
            verifier = create_engine(database_url)
            try:
                with verifier.connect() as connection:
                    if (
                        connection.scalar(text("SELECT current_database()"))
                        != TEST_DATABASE_NAME
                    ):
                        raise pytest.UsageError(
                            "rollback verification database mismatch"
                        )
                    if (
                        connection.scalar(
                            text("SELECT 1 FROM pg_namespace WHERE nspname = :schema"),
                            {"schema": schema},
                        )
                        is not None
                    ):
                        raise pytest.UsageError(
                            "owned schema rollback uncertain; preserve evidence: "
                            + schema
                        )
            finally:
                verifier.dispose()
