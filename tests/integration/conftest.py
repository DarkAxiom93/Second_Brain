"""Safety fixtures for PostgreSQL integration tests."""

import os
from collections.abc import Generator
from pathlib import Path

import pytest
from alembic import command
from alembic.config import Config
from sqlalchemy import create_engine, text
from sqlalchemy.engine import make_url

from app.core.config import get_settings
from app.db.session import reset_database_state

TEST_DATABASE_NAME = "second_brain_test"
FORBIDDEN_DATABASE_NAMES = {"second_brain", "postgres", "template0", "template1"}


def validate_test_database_url(database_url: str) -> str:
    """Return a URL only when it targets the one approved test database."""

    database_name = make_url(database_url).database
    if database_name in FORBIDDEN_DATABASE_NAMES or database_name != TEST_DATABASE_NAME:
        raise pytest.UsageError(
            "TEST_DATABASE_URL must target the exact database 'second_brain_test'; "
            "development and unrecognized databases are refused"
        )
    manifest = os.environ.get("CP127_ISOLATED_MANIFEST")
    if manifest:
        from scripts.isolated_test_db import url, verify

        state = verify(Path(manifest))
        if database_url != url(state) or os.environ.get("DATABASE_URL") != database_url:
            raise pytest.UsageError("test database is not the owned isolated run")
    return database_url


def pytest_collection_modifyitems(
    config: pytest.Config, items: list[pytest.Item]
) -> None:
    config._cp113_security_selected = any(  # type: ignore[attr-defined]
        item.get_closest_marker("cp113_security") is not None for item in items
    )
    config._cp121_security_selected = any(  # type: ignore[attr-defined]
        item.get_closest_marker("cp121_security") is not None for item in items
    )
    config._cp122_acceptance_selected = any(  # type: ignore[attr-defined]
        item.get_closest_marker("cp122_acceptance") is not None for item in items
    )


@pytest.fixture(scope="session")
def test_database_url(pytestconfig: pytest.Config) -> str:
    """Load the explicit test URL without falling back to DATABASE_URL."""

    value = os.environ.get("TEST_DATABASE_URL")
    if value is None:
        if getattr(pytestconfig, "_cp113_security_selected", False):
            pytest.fail(
                "CP113 security tests require TEST_DATABASE_URL=second_brain_test",
                pytrace=False,
            )
        if getattr(pytestconfig, "_cp121_security_selected", False):
            pytest.fail(
                "CP121 security tests require TEST_DATABASE_URL=second_brain_test",
                pytrace=False,
            )
        if getattr(pytestconfig, "_cp122_acceptance_selected", False):
            pytest.fail(
                "CP122 acceptance requires TEST_DATABASE_URL=second_brain_test",
                pytrace=False,
            )
        pytest.skip("TEST_DATABASE_URL is required for PostgreSQL integration tests")
    return validate_test_database_url(value)


def verify_connected_test_database(database_url: str) -> None:
    """Verify server identity immediately before destructive migration work."""

    engine = create_engine(validate_test_database_url(database_url))
    try:
        with engine.connect() as connection:
            database_name = connection.scalar(text("SELECT current_database()"))
        if database_name != TEST_DATABASE_NAME:
            raise pytest.UsageError(
                "Connected database is not the approved 'second_brain_test'; "
                "destructive migration work refused"
            )
    finally:
        engine.dispose()


def run_verified_alembic(
    database_url: str,
    alembic_config: Config,
    action: str,
    revision: str,
) -> None:
    """Run one migration action on the same connection that proves identity."""
    engine = create_engine(validate_test_database_url(database_url))
    try:
        with engine.connect() as connection:
            if (
                connection.scalar(text("SELECT current_database()"))
                != TEST_DATABASE_NAME
            ):
                raise pytest.UsageError(
                    "Connected database is not the approved 'second_brain_test'; "
                    "destructive migration work refused"
                )
            alembic_config.attributes["connection"] = connection
            if action == "upgrade":
                command.upgrade(alembic_config, revision)
            elif action == "downgrade":
                command.downgrade(alembic_config, revision)
            else:
                raise ValueError(f"unsupported Alembic action: {action}")
            connection.commit()
    finally:
        alembic_config.attributes.pop("connection", None)
        engine.dispose()


@pytest.fixture(autouse=True)
def configure_test_database(test_database_url: str) -> Generator[None, None, None]:
    """Point application database access explicitly at the approved test database."""

    previous_database_url = os.environ.get("DATABASE_URL")
    os.environ["DATABASE_URL"] = test_database_url
    get_settings.cache_clear()
    reset_database_state()
    yield
    reset_database_state()
    get_settings.cache_clear()
    if previous_database_url is None:
        os.environ.pop("DATABASE_URL", None)
    else:
        os.environ["DATABASE_URL"] = previous_database_url


@pytest.fixture(scope="session")
def alembic_config() -> Config:
    """Return the project Alembic configuration."""

    return Config("alembic.ini")


@pytest.fixture(scope="session")
def migrated_test_database(
    test_database_url: str,
) -> Generator[None, None, None]:
    """Require the shared test schema at head without migrating it."""

    previous_database_url = os.environ.get("DATABASE_URL")
    os.environ["DATABASE_URL"] = test_database_url
    get_settings.cache_clear()
    try:
        engine = create_engine(validate_test_database_url(test_database_url))
        try:
            with engine.connect() as connection:
                if (
                    connection.scalar(text("SELECT current_database()"))
                    != TEST_DATABASE_NAME
                ):
                    raise pytest.UsageError("shared test database identity mismatch")
                revision = connection.scalar(
                    text("SELECT version_num FROM public.alembic_version")
                )
                if revision != "0018_extraction_reconciliation":
                    raise pytest.UsageError(
                        "shared test database is not at approved head"
                    )
        finally:
            engine.dispose()
        yield
    finally:
        get_settings.cache_clear()
        if previous_database_url is None:
            os.environ.pop("DATABASE_URL", None)
        else:
            os.environ["DATABASE_URL"] = previous_database_url
