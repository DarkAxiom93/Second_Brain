"""PostgreSQL integration coverage for Memory lexical search."""

import uuid
from datetime import UTC, datetime, timedelta

from alembic.config import Config
from sqlalchemy import inspect, text
from sqlalchemy.orm import Session

from app.db.session import get_engine
from app.models import Memory
from app.repositories.memories import list_memories
from tests.integration.migration_schema_isolation import owned_migration_schema


def test_search_migration_lifecycle_preserves_rows(
    test_database_url: str, alembic_config: Config
) -> None:
    del alembic_config  # Private schema owns its own Alembic connection.
    with owned_migration_schema(test_database_url) as owned:
        connection = owned.connection
        owned.migrate(test_database_url, "upgrade", "0004_memory_metadata")
        memory_id = uuid.uuid4()
        connection.execute(
            text(
                "INSERT INTO memories (id, content, title) "
                "VALUES (:id, 'legacy content', 'Legacy title')"
            ),
            {"id": memory_id},
        )
        owned.migrate(test_database_url, "upgrade", "0005_memory_search")
        inspector = inspect(connection)
        assert "search_vector" in {
            column["name"]
            for column in inspector.get_columns("memories", schema=owned.schema)
        }
        assert "ix_memories_search_vector" in {
            index["name"]
            for index in inspector.get_indexes("memories", schema=owned.schema)
        }
        assert connection.scalar(
            text("SELECT search_vector IS NOT NULL FROM memories WHERE id=:id"),
            {"id": memory_id},
        )
        assert (
            connection.scalar(
                text("SELECT count(*) FROM pg_extension WHERE extname='vector'")
            )
            == 1
        )
        owned.migrate(test_database_url, "downgrade", "0004_memory_metadata")
        inspector = inspect(connection)
        assert "search_vector" not in {
            column["name"]
            for column in inspector.get_columns("memories", schema=owned.schema)
        }
        assert (
            connection.scalar(
                text("SELECT count(*) FROM memories WHERE id=:id"), {"id": memory_id}
            )
            == 1
        )


def test_search_fields_syntax_ranking_filters_pagination_and_updates(
    migrated_test_database: None,
) -> None:
    now = datetime.now(UTC)
    project_id = uuid.uuid4()
    with get_engine().begin() as connection:
        connection.execute(
            text("INSERT INTO projects (id, name) VALUES (:id, 'Search project')"),
            {"id": project_id},
        )
    rows = [
        Memory(
            title="Alpha rocket",
            content="neutral",
            project_id=project_id,
            importance=0.9,
            confidence=0.8,
            memory_type="decision",
            status="active",
            event_time=now,
        ),
        Memory(summary="alpha quoted phrase", content="neutral"),
        Memory(content="alpha beta content"),
        Memory(content="neutral", source="alpha legacy"),
        Memory(content="unrelated"),
        Memory(title=None, summary=None, content="nullable alpha", source=None),
    ]
    with Session(get_engine()) as session:
        session.add_all(rows)
        session.commit()
        title_id = rows[0].id
        assert (
            list_memories(session, project_id=None, query="ALPHA", limit=50, offset=0)[
                0
            ].id
            == title_id
        )
        assert (
            len(
                list_memories(
                    session,
                    project_id=None,
                    query='"quoted phrase"',
                    limit=50,
                    offset=0,
                )
            )
            == 1
        )
        assert (
            len(
                list_memories(
                    session,
                    project_id=None,
                    query="alpha OR unrelated",
                    limit=50,
                    offset=0,
                )
            )
            == 6
        )
        assert (
            len(
                list_memories(
                    session, project_id=None, query="alpha -beta", limit=50, offset=0
                )
            )
            == 4
        )
        assert (
            len(
                list_memories(
                    session, project_id=None, query="alpha beta", limit=50, offset=0
                )
            )
            == 1
        )
        filtered = list_memories(
            session,
            project_id=project_id,
            query="alpha",
            memory_type="decision",
            status="active",
            importance_min=0.8,
            confidence_min=0.7,
            event_time_from=now - timedelta(minutes=1),
            event_time_to=now + timedelta(minutes=1),
            limit=1,
            offset=0,
        )
        assert [item.id for item in filtered] == [title_id]
        assert (
            len(
                list_memories(
                    session, project_id=None, query="alpha", limit=2, offset=1
                )
            )
            == 2
        )
        rows[4].content = "updated alpha"
        session.commit()
        assert rows[4].id in {
            item.id
            for item in list_memories(
                session, project_id=None, query="alpha", limit=50, offset=0
            )
        }
