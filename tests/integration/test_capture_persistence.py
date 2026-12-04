"""PostgreSQL coverage for CP117 Capture persistence and creation."""

import threading
import uuid
from collections.abc import Callable, Generator
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass, field
from datetime import UTC, datetime
from hashlib import sha256

import pytest
from sqlalchemy import delete, func, inspect, select, text, update
from sqlalchemy.exc import IntegrityError

from app.captures.service import (
    CaptureCreate,
    CaptureIdempotencyConflictError,
    CaptureProjectNotFoundError,
    create_capture,
    request_fingerprint,
)
from app.db.session import get_session_factory
from app.models.capture_item import CaptureItem
from app.models.project import Project
from app.models.source import Source
from tests.integration.conftest import TEST_DATABASE_NAME, validate_test_database_url

pytestmark = pytest.mark.usefixtures("migrated_test_database")


@dataclass
class _PersistenceOwnership:
    project_ids: set[uuid.UUID] = field(default_factory=set)
    capture_ids: set[uuid.UUID] = field(default_factory=set)
    source_ids: set[uuid.UUID] = field(default_factory=set)
    key_hashes: set[str] = field(default_factory=set)

    def key(self, label: str) -> str:
        value = f"cp123-persistence-{label}-{uuid.uuid4()}"
        self.key_hashes.add(sha256(value.encode("ascii")).hexdigest())
        return value


def _cleanup_persistence_rows(
    ownership: _PersistenceOwnership,
    test_database_url: str,
    *,
    before_delete: Callable[[str], None] | None = None,
) -> None:
    validate_test_database_url(test_database_url)
    with get_session_factory()() as session:
        if session.scalar(text("SELECT current_database()")) != TEST_DATABASE_NAME:
            raise pytest.UsageError(
                "persistence cleanup refused outside second_brain_test"
            )
        capture_ids = ownership.capture_ids | set(
            session.scalars(
                select(CaptureItem.id).where(
                    CaptureItem.idempotency_key_hash.in_(ownership.key_hashes)
                )
            )
        )
        if capture_ids:
            if before_delete is not None:
                before_delete("capture")
            session.execute(delete(CaptureItem).where(CaptureItem.id.in_(capture_ids)))
        if ownership.source_ids:
            if before_delete is not None:
                before_delete("source")
            session.execute(delete(Source).where(Source.id.in_(ownership.source_ids)))
        if ownership.project_ids:
            if before_delete is not None:
                before_delete("project")
            session.execute(
                delete(Project).where(Project.id.in_(ownership.project_ids))
            )
        session.commit()


@pytest.fixture(autouse=True)
def persistence_ownership(
    test_database_url: str,
) -> Generator[_PersistenceOwnership, None, None]:
    ownership = _PersistenceOwnership()
    original: BaseException | None = None
    try:
        yield ownership
    except BaseException as error:
        original = error
    try:
        _cleanup_persistence_rows(ownership, test_database_url)
    except BaseException as cleanup_error:
        if original is not None:
            raise BaseExceptionGroup(
                "persistence test and cleanup both failed", [original, cleanup_error]
            ) from None
        raise
    if original is not None:
        raise original


def _create_project(ownership: _PersistenceOwnership) -> uuid.UUID:
    project_id = uuid.uuid4()
    ownership.project_ids.add(project_id)
    with get_session_factory()() as session:
        project = Project(id=project_id, name=f"capture-{uuid.uuid4()}")
        session.add(project)
        session.flush()
        session.commit()
        return project.id


def _create(
    request: CaptureCreate,
    ownership: _PersistenceOwnership,
    *,
    after_commit: Callable[[], None] | None = None,
):
    ownership.key_hashes.add(
        sha256(request.idempotency_key.encode("ascii")).hexdigest()
    )
    with get_session_factory()() as session:
        result = create_capture(session, request)
        session.commit()
        if after_commit is not None:
            after_commit()
        ownership.capture_ids.add(result.item.id)
        return result


def _valid_capture(
    *, content: str = "valid", project_id: uuid.UUID | None = None
) -> CaptureItem:
    identity = uuid.uuid4()
    return CaptureItem(
        id=identity,
        project_id=project_id,
        content=content,
        state="pending",
        revision=1,
        idempotency_key_hash=sha256(f"key:{identity}".encode()).hexdigest(),
        request_fingerprint=sha256(f"request:{identity}".encode()).hexdigest(),
    )


@pytest.mark.cp121_security
def test_persistence_cleanup_is_atomic_exact_retry_safe_and_idempotent(
    persistence_ownership: _PersistenceOwnership,
    test_database_url: str,
    request: pytest.FixtureRequest,
) -> None:
    sentinel = _PersistenceOwnership()
    request.addfinalizer(lambda: _cleanup_persistence_rows(sentinel, test_database_url))
    sentinel_project = _create_project(sentinel)
    sentinel_capture = _create(
        CaptureCreate("unrelated", sentinel.key("sentinel"), sentinel_project), sentinel
    )
    sentinel_rows = (sentinel_project, sentinel_capture.item.id)
    owned_project = _create_project(persistence_ownership)
    owned = _create(
        CaptureCreate("owned", persistence_ownership.key("rollback"), owned_project),
        persistence_ownership,
    )
    with get_session_factory()() as session:
        before = (
            tuple(
                getattr(session.get(Project, sentinel_project), column.name)
                for column in Project.__table__.columns
            ),
            tuple(
                getattr(session.get(CaptureItem, sentinel_capture.item.id), column.name)
                for column in CaptureItem.__table__.columns
            ),
        )

    def fail(stage: str) -> None:
        if stage == "project":
            raise RuntimeError("injected persistence cleanup failure")

    with pytest.raises(RuntimeError, match="injected persistence"):
        _cleanup_persistence_rows(
            persistence_ownership, test_database_url, before_delete=fail
        )
    with get_session_factory()() as session:
        assert session.get(Project, owned_project) is not None
        assert session.get(CaptureItem, owned.item.id) is not None
    _cleanup_persistence_rows(persistence_ownership, test_database_url)
    _cleanup_persistence_rows(persistence_ownership, test_database_url)
    with get_session_factory()() as session:
        assert session.get(Project, owned_project) is None
        assert session.get(CaptureItem, owned.item.id) is None
        after = (
            tuple(
                getattr(session.get(Project, sentinel_rows[0]), column.name)
                for column in Project.__table__.columns
            ),
            tuple(
                getattr(session.get(CaptureItem, sentinel_rows[1]), column.name)
                for column in CaptureItem.__table__.columns
            ),
        )
    assert after == before
    _cleanup_persistence_rows(sentinel, test_database_url)


def test_persistence_cleanup_rejects_wrong_database_before_connecting(
    persistence_ownership: _PersistenceOwnership,
    test_database_url: str,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    connected = False

    def forbidden_factory() -> None:
        nonlocal connected
        connected = True
        raise AssertionError("connected before parsed identity validation")

    monkeypatch.setattr(
        "tests.integration.test_capture_persistence.get_session_factory",
        forbidden_factory,
    )
    with pytest.raises(pytest.UsageError, match="exact database"):
        _cleanup_persistence_rows(
            persistence_ownership,
            test_database_url.replace("/second_brain_test", "/second_brain"),
        )
    assert connected is False


@pytest.mark.cp121_security
def test_persistence_sentinel_cleanup_recovers_immediate_post_commit_interruption(
    persistence_ownership: _PersistenceOwnership,
    test_database_url: str,
    request: pytest.FixtureRequest,
) -> None:
    unrelated = _PersistenceOwnership()
    request.addfinalizer(
        lambda: _cleanup_persistence_rows(unrelated, test_database_url)
    )
    unrelated_project = _create_project(unrelated)
    unrelated_capture = _create(
        CaptureCreate("unrelated", unrelated.key("unrelated"), unrelated_project),
        unrelated,
    )
    with get_session_factory()() as session:
        unrelated_snapshot = (
            tuple(
                getattr(session.get(Project, unrelated_project), column.name)
                for column in Project.__table__.columns
            ),
            tuple(
                getattr(
                    session.get(CaptureItem, unrelated_capture.item.id), column.name
                )
                for column in CaptureItem.__table__.columns
            ),
        )
    sentinel = _PersistenceOwnership()
    request.addfinalizer(lambda: _cleanup_persistence_rows(sentinel, test_database_url))
    sentinel_project = _create_project(sentinel)
    sentinel_key = sentinel.key("interrupt")

    def interrupt() -> None:
        raise RuntimeError("interrupted immediately after sentinel commit")

    with pytest.raises(RuntimeError, match="immediately after sentinel commit"):
        _create(
            CaptureCreate("sentinel", sentinel_key, sentinel_project),
            sentinel,
            after_commit=interrupt,
        )
    sentinel_hash = sha256(sentinel_key.encode("ascii")).hexdigest()
    with get_session_factory()() as session:
        sentinel_capture_id = session.scalar(
            select(CaptureItem.id).where(
                CaptureItem.idempotency_key_hash == sentinel_hash
            )
        )
        assert sentinel_capture_id is not None
    _cleanup_persistence_rows(sentinel, test_database_url)
    _cleanup_persistence_rows(sentinel, test_database_url)
    with get_session_factory()() as session:
        assert session.get(Project, sentinel_project) is None
        assert session.get(CaptureItem, sentinel_capture_id) is None
        assert unrelated_snapshot == (
            tuple(
                getattr(session.get(Project, unrelated_project), column.name)
                for column in Project.__table__.columns
            ),
            tuple(
                getattr(
                    session.get(CaptureItem, unrelated_capture.item.id), column.name
                )
                for column in CaptureItem.__table__.columns
            ),
        )


@pytest.mark.cp121_security
def test_schema_indexes_defaults_and_generated_search_vector(
    persistence_ownership: _PersistenceOwnership,
) -> None:
    with get_session_factory()() as session:
        inspector = inspect(session.connection())
        indexes = {row["name"]: row for row in inspector.get_indexes("capture_items")}
        assert {
            "ix_capture_items_scope_state_browse",
            "ix_capture_items_search_vector",
        }.issubset(indexes)
        assert (
            indexes["ix_capture_items_search_vector"]["dialect_options"][
                "postgresql_using"
            ]
            == "gin"
        )
        index_definitions = {
            name: definition
            for name, definition in session.execute(
                text(
                    "SELECT indexname, indexdef FROM pg_indexes "
                    "WHERE schemaname='public' AND tablename='capture_items'"
                )
            )
        }
        browse_definition = " ".join(
            index_definitions["ix_capture_items_scope_state_browse"].lower().split()
        )
        assert "using btree (project_id, state, created_at desc, id desc)" in (
            browse_definition
        )
        vector_definition = " ".join(
            index_definitions["ix_capture_items_search_vector"].lower().split()
        )
        assert "using gin (search_vector)" in vector_definition
        generated = session.execute(
            text(
                "SELECT is_generated, generation_expression FROM "
                "information_schema.columns WHERE table_schema='public' "
                "AND table_name='capture_items' AND column_name='search_vector'"
            )
        ).one()
        expression = " ".join(generated.generation_expression.lower().split())
        assert generated.is_generated == "ALWAYS"
        assert "to_tsvector('simple'::regconfig" in expression
        assert "coalesce(content, ''::text)" in expression
        result = create_capture(
            session,
            CaptureCreate(
                content="lexical needle",
                idempotency_key=persistence_ownership.key("schema"),
            ),
        )
        session.commit()
        persistence_ownership.capture_ids.add(result.item.id)
        row = session.get(CaptureItem, result.item.id)
        assert row is not None
        assert row.state == "pending" and row.revision == 1
        assert row.created_at.tzinfo is not None and row.updated_at.tzinfo is not None
        assert session.scalar(
            text(
                "SELECT search_vector @@ plainto_tsquery('simple', 'needle') "
                "FROM capture_items WHERE id=:id"
            ),
            {"id": row.id},
        )
        original_updated_at = row.updated_at
        row.content = "replacement changed"
        session.commit()
        session.refresh(row)
        assert row.updated_at > original_updated_at
        assert session.scalar(
            text(
                "SELECT NOT search_vector @@ plainto_tsquery('simple', 'needle') "
                "AND search_vector @@ plainto_tsquery('simple', 'changed') "
                "FROM capture_items WHERE id=:id"
            ),
            {"id": row.id},
        )


@pytest.mark.parametrize(
    ("values", "requires_source"),
    [
        ({"state": "unknown"}, False),
        ({"revision": 0}, False),
        ({"revision": -1}, False),
        ({"state": "processed", "processed_at": datetime.now(UTC)}, False),
        ({"state": "processed"}, True),
        ({"processed_at": datetime.now(UTC)}, False),
        ({"state": "discarded"}, True),
        ({"idempotency_key_hash": "not-a-digest"}, False),
        ({"request_fingerprint": "A" * 64}, False),
        ({"content": "a" * 8_001}, False),
        ({"content": "😀" * 8_000 + "a"}, False),
    ],
    ids=(
        "invalid-state",
        "zero-revision",
        "negative-revision",
        "processed-missing-source",
        "processed-missing-time",
        "pending-retains-time",
        "discarded-retains-source",
        "malformed-key-hash",
        "malformed-fingerprint",
        "character-overflow",
        "utf8-byte-overflow",
    ),
)
def test_each_database_check_rejects_invalid_rows(
    values: dict[str, object], requires_source: bool
) -> None:
    with get_session_factory()() as session:
        source = Source(source_type="text", name="constraint source")
        if requires_source:
            session.add(source)
            session.flush()
            values = {**values, "resulting_source_id": source.id}
        item = _valid_capture()
        session.add(item)
        session.flush()
        with pytest.raises(IntegrityError):
            session.execute(
                update(CaptureItem).where(CaptureItem.id == item.id).values(**values)
            )
            session.commit()


def test_assigned_unassigned_replay_and_conflicts(
    persistence_ownership: _PersistenceOwnership,
) -> None:
    project_id = _create_project(persistence_ownership)
    key = persistence_ownership.key("replay")
    first = _create(CaptureCreate("  note\r\n", key, project_id), persistence_ownership)
    replay = _create(CaptureCreate("  note\n", key, project_id), persistence_ownership)
    assert first.created is True and replay.created is False
    assert first.item == replay.item
    unassigned = _create(
        CaptureCreate("note", persistence_ownership.key("unassigned")),
        persistence_ownership,
    )
    assert unassigned.item.project_id is None
    with pytest.raises(CaptureIdempotencyConflictError):
        _create(CaptureCreate("different", key, project_id), persistence_ownership)
    with pytest.raises(CaptureIdempotencyConflictError):
        _create(CaptureCreate("  note\n", key), persistence_ownership)
    with pytest.raises(CaptureProjectNotFoundError):
        _create(
            CaptureCreate("note", persistence_ownership.key("missing"), uuid.uuid4()),
            persistence_ownership,
        )


@pytest.mark.cp121_security
def test_database_constraints_and_delete_restrictions(
    persistence_ownership: _PersistenceOwnership,
    test_database_url: str,
) -> None:
    project_id = _create_project(persistence_ownership)
    created = _create(
        CaptureCreate("note", persistence_ownership.key("constraint"), project_id),
        persistence_ownership,
    )
    with get_session_factory()() as session, pytest.raises(IntegrityError):
        session.execute(
            update(CaptureItem)
            .where(CaptureItem.id == created.item.id)
            .values(state="processed")
        )
        session.commit()
    validate_test_database_url(test_database_url)
    with get_session_factory()() as session:
        with pytest.raises(IntegrityError):
            assert (
                session.scalar(text("SELECT current_database()")) == TEST_DATABASE_NAME
            )
            session.execute(delete(Project).where(Project.id == project_id))
            session.commit()
        session.rollback()

        source = Source(source_type="text", name="capture result")
        session.add(source)
        session.flush()
        persistence_ownership.source_ids.add(source.id)
        session.execute(
            update(CaptureItem)
            .where(CaptureItem.id == created.item.id)
            .values(
                state="processed",
                processed_at=datetime.now(UTC),
                resulting_source_id=source.id,
            )
        )
        session.commit()
        with pytest.raises(IntegrityError):
            assert (
                session.scalar(text("SELECT current_database()")) == TEST_DATABASE_NAME
            )
            session.execute(delete(Source).where(Source.id == source.id))
            session.commit()


def test_resulting_source_is_unique() -> None:
    with get_session_factory()() as session:
        source = Source(source_type="text", name="unique capture result")
        first = _valid_capture(content="first")
        second = _valid_capture(content="second")
        session.add_all((source, first, second))
        session.flush()
        processed_at = datetime.now(UTC)
        first.state = "processed"
        first.processed_at = processed_at
        first.resulting_source_id = source.id
        session.flush()
        second.state = "processed"
        second.processed_at = processed_at
        second.resulting_source_id = source.id
        with pytest.raises(IntegrityError):
            session.flush()


@pytest.mark.cp121_security
def test_only_key_digest_is_persisted(
    persistence_ownership: _PersistenceOwnership,
) -> None:
    raw_key = persistence_ownership.key("private")
    result = _create(CaptureCreate("private note", raw_key), persistence_ownership)
    with get_session_factory()() as session:
        row = session.get(CaptureItem, result.item.id)
        assert row is not None
        assert row.idempotency_key_hash == sha256(raw_key.encode("ascii")).hexdigest()
        assert raw_key not in {
            str(value)
            for value in (
                row.idempotency_key_hash,
                row.request_fingerprint,
                *result.item.__dict__.values(),
            )
        }


@pytest.mark.parametrize("conflicting", [False, True])
@pytest.mark.cp121_security
def test_concurrent_same_key_creation_has_one_winner(
    conflicting: bool, persistence_ownership: _PersistenceOwnership
) -> None:
    barrier = threading.Barrier(2)
    key = persistence_ownership.key("concurrent")

    def worker(index: int):
        content = "other" if conflicting and index else "same"
        request = CaptureCreate(content, key)
        with get_session_factory()() as session:
            barrier.wait(timeout=10)
            try:
                result = create_capture(session, request)
                session.commit()
                return ("ok", result.item.id, content)
            except CaptureIdempotencyConflictError:
                session.rollback()
                return ("conflict", None, content)

    with ThreadPoolExecutor(max_workers=2) as pool:
        results = list(pool.map(worker, range(2)))
    with get_session_factory()() as session:
        key_hash = sha256(key.encode("ascii")).hexdigest()
        assert (
            session.scalar(
                select(func.count())
                .select_from(CaptureItem)
                .where(CaptureItem.idempotency_key_hash == key_hash)
            )
            == 1
        )
        persisted = session.scalar(
            select(CaptureItem).where(CaptureItem.idempotency_key_hash == key_hash)
        )
        assert persisted is not None
        persistence_ownership.capture_ids.add(persisted.id)
    if conflicting:
        assert sorted(status for status, _, _ in results) == ["conflict", "ok"]
        winner = next(result for result in results if result[0] == "ok")
        assert persisted.id == winner[1]
        assert persisted.content == winner[2]
        assert persisted.request_fingerprint == request_fingerprint(winner[2], None)
    else:
        assert {identity for _, identity, _ in results}.__len__() == 1


def test_no_public_capture_route_or_source_project_column() -> None:
    from app.main import app

    assert all("capture" not in getattr(route, "path", "") for route in app.routes)
    assert "project_id" not in {column.name for column in Source.__table__.columns}
