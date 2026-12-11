"""Alembic migration environment."""

from logging.config import fileConfig

from alembic import context
from sqlalchemy import engine_from_config, pool

from app.core.config import get_settings
from app.db.base import Base
from app.models import (
    CaptureItem,
    Memory,
    MemoryEmbedding,
    MemoryExtractionOperation,
    MemoryExtractionRun,
    MemoryProposal,
    MemorySource,
    Project,
    Source,
    SourceChunk,
    SourceDocument,
)

_REGISTERED_MODELS = (
    CaptureItem,
    Memory,
    MemoryEmbedding,
    MemoryExtractionOperation,
    MemoryExtractionRun,
    MemoryProposal,
    MemorySource,
    Project,
    Source,
    SourceDocument,
    SourceChunk,
)

config = context.config
if config.config_file_name is not None:
    fileConfig(config.config_file_name)

config.set_main_option(
    "sqlalchemy.url",
    get_settings().database_url.replace("%", "%%"),
)
target_metadata = Base.metadata


def run_migrations_offline() -> None:
    """Generate migration SQL without creating an Engine."""

    context.configure(
        url=config.get_main_option("sqlalchemy.url"),
        target_metadata=target_metadata,
        literal_binds=True,
        dialect_opts={"paramstyle": "named"},
        compare_type=True,
    )
    with context.begin_transaction():
        context.run_migrations()


def run_migrations_online() -> None:
    """Run migrations through a short-lived synchronous connection."""

    supplied_connection = config.attributes.get("connection")
    if supplied_connection is not None:
        version_table_schema = config.attributes.get("version_table_schema")
        context.configure(
            connection=supplied_connection,
            target_metadata=target_metadata,
            compare_type=True,
            version_table_schema=version_table_schema,
        )
        with context.begin_transaction():
            context.run_migrations()
        return

    connectable = engine_from_config(
        config.get_section(config.config_ini_section, {}),
        prefix="sqlalchemy.",
        poolclass=pool.NullPool,
    )
    with connectable.connect() as connection:
        context.configure(
            connection=connection,
            target_metadata=target_metadata,
            compare_type=True,
        )
        with context.begin_transaction():
            context.run_migrations()


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
