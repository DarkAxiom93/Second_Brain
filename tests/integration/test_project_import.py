"""PostgreSQL transaction and round-trip proof for Project import."""

import json
import shutil
import uuid
import zipfile
from collections.abc import Callable, Generator
from dataclasses import dataclass, field
from datetime import UTC, datetime, timedelta
from hashlib import sha256
from pathlib import Path

import pytest
from sqlalchemy import delete, func, select, text
from sqlalchemy.orm import Session

from app.db.session import get_engine
from app.models import AgentRun, Memory, MemoryEmbedding, Project
from app.models.capture_item import CaptureItem
from app.models.source import Source
from app.project_export.models import CURRENT_DATABASE_REVISION
from app.project_export.service import DATA_FILES, export_project
from app.project_import.models import ImportConflictError
from app.project_import.service import import_project
from tests.integration.conftest import (
    TEST_DATABASE_NAME,
    validate_test_database_url,
    verify_connected_test_database,
)


@pytest.fixture
def import_tmp_path() -> Generator[Path, None, None]:
    path = Path(".tmp-tests") / f"project-import-integration-{uuid.uuid4()}"
    path.mkdir(parents=True)
    try:
        yield path
    finally:
        shutil.rmtree(path)


@dataclass
class _ImportOwnership:
    project_ids: set[uuid.UUID] = field(default_factory=set)
    capture_ids: set[uuid.UUID] = field(default_factory=set)
    source_ids: set[uuid.UUID] = field(default_factory=set)
    memory_ids: set[uuid.UUID] = field(default_factory=set)
    embedding_ids: set[uuid.UUID] = field(default_factory=set)
    agent_run_ids: set[uuid.UUID] = field(default_factory=set)


def _cleanup_import_rows(
    ownership: _ImportOwnership,
    test_database_url: str,
    *,
    before_delete: Callable[[str], None] | None = None,
) -> None:
    validate_test_database_url(test_database_url)
    with Session(get_engine()) as session:
        if session.scalar(text("SELECT current_database()")) != TEST_DATABASE_NAME:
            raise pytest.UsageError("import cleanup refused outside second_brain_test")
        if ownership.capture_ids:
            if before_delete is not None:
                before_delete("capture")
            session.execute(
                delete(CaptureItem).where(CaptureItem.id.in_(ownership.capture_ids))
            )
        if ownership.agent_run_ids:
            if before_delete is not None:
                before_delete("agent_run")
            session.execute(
                delete(AgentRun).where(AgentRun.id.in_(ownership.agent_run_ids))
            )
        if ownership.embedding_ids:
            if before_delete is not None:
                before_delete("embedding")
            session.execute(
                delete(MemoryEmbedding).where(
                    MemoryEmbedding.id.in_(ownership.embedding_ids)
                )
            )
        if ownership.memory_ids:
            if before_delete is not None:
                before_delete("memory")
            session.execute(delete(Memory).where(Memory.id.in_(ownership.memory_ids)))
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


@pytest.fixture
def clean_import_database(
    migrated_test_database: None, test_database_url: str
) -> Generator[_ImportOwnership, None, None]:
    ownership = _ImportOwnership()
    original: BaseException | None = None
    try:
        yield ownership
    except BaseException as error:
        original = error
    try:
        _cleanup_import_rows(ownership, test_database_url)
    except BaseException as cleanup_error:
        if original is not None:
            raise BaseExceptionGroup(
                "project import test and cleanup both failed",
                [original, cleanup_error],
            ) from None
        raise
    if original is not None:
        raise original


def _data_files(path: Path) -> dict[str, bytes]:
    with zipfile.ZipFile(path) as archive:
        return {name: archive.read(name) for name in DATA_FILES}


def _snapshot(
    session: Session, model: type[object], identity: uuid.UUID
) -> tuple[object, ...]:
    row = session.get(model, identity)
    assert row is not None
    return tuple(getattr(row, column.name) for column in model.__table__.columns)


def _seed_import_sentinel(
    ownership: _ImportOwnership,
    *,
    after_commit: Callable[[], None] | None = None,
) -> tuple[tuple[type[object], uuid.UUID], ...]:
    project_id = uuid.uuid4()
    source_id = uuid.uuid4()
    capture_id = uuid.uuid4()
    memory_id = uuid.uuid4()
    embedding_id = uuid.uuid4()
    agent_run_id = uuid.uuid4()
    ownership.project_ids.add(project_id)
    ownership.source_ids.add(source_id)
    ownership.capture_ids.add(capture_id)
    ownership.memory_ids.add(memory_id)
    ownership.embedding_ids.add(embedding_id)
    ownership.agent_run_ids.add(agent_run_id)
    with Session(get_engine()) as session:
        sentinel_project = Project(id=project_id, name=f"sentinel-{uuid.uuid4()}")
        sentinel_source = Source(
            id=source_id, source_type="capture", name="sentinel source"
        )
        digest = sha256(uuid.uuid4().bytes).hexdigest()
        sentinel_capture = CaptureItem(
            id=capture_id,
            project_id=project_id,
            content="sentinel capture",
            state="processed",
            revision=2,
            processed_at=datetime.now(UTC),
            resulting_source_id=source_id,
            idempotency_key_hash=digest,
            request_fingerprint=digest,
        )
        sentinel_memory = Memory(
            id=memory_id, project_id=project_id, content="sentinel"
        )
        sentinel_embedding = MemoryEmbedding(
            id=embedding_id,
            memory_id=memory_id,
            provider="sentinel",
            model="fake-1536",
            dimensions=1536,
            embedding=[0.5] * 1536,
            input_hash="c" * 64,
        )
        now = datetime.now(UTC)
        sentinel_run = AgentRun(
            id=agent_run_id,
            project_id=None,
            agent_kind="manual",
            agent_version="1",
            goal_summary="sentinel",
            registry_version="agent-tools-v1",
            policy_version="agent-policy-v1",
            step_budget=1,
            tool_call_budget=1,
            retry_budget=0,
            planning_deadline=now + timedelta(minutes=1),
            run_deadline=now + timedelta(minutes=2),
            correlation_id=uuid.uuid4(),
            idempotency_key_hash=sha256(uuid.uuid4().bytes).hexdigest(),
            normalized_request_fingerprint=sha256(uuid.uuid4().bytes).hexdigest(),
        )
        session.add_all((sentinel_project, sentinel_source))
        session.flush()
        session.add_all((sentinel_capture, sentinel_memory, sentinel_run))
        session.flush()
        session.add(sentinel_embedding)
        session.commit()
    if after_commit is not None:
        after_commit()
    return (
        (Project, project_id),
        (Source, source_id),
        (CaptureItem, capture_id),
        (Memory, memory_id),
        (MemoryEmbedding, embedding_id),
        (AgentRun, agent_run_id),
    )


def test_import_cleanup_is_atomic_and_preserves_unrelated_graph(
    clean_import_database: _ImportOwnership,
    test_database_url: str,
    request: pytest.FixtureRequest,
) -> None:
    sentinel = _ImportOwnership()
    request.addfinalizer(lambda: _cleanup_import_rows(sentinel, test_database_url))
    sentinel_rows = _seed_import_sentinel(sentinel)
    with Session(get_engine()) as session:
        before = tuple(
            _snapshot(session, model, identity) for model, identity in sentinel_rows
        )
        owned_project = Project(name=f"owned-{uuid.uuid4()}")
        session.add(owned_project)
        session.flush()
        clean_import_database.project_ids.add(owned_project.id)
        owned_memory = Memory(project_id=owned_project.id, content="owned")
        session.add(owned_memory)
        session.flush()
        clean_import_database.memory_ids.add(owned_memory.id)
        session.commit()
        owned_project_id = owned_project.id
        owned_memory_id = owned_memory.id

    def fail(stage: str) -> None:
        if stage == "project":
            raise RuntimeError("injected import cleanup failure")

    with pytest.raises(RuntimeError, match="injected import"):
        _cleanup_import_rows(
            clean_import_database, test_database_url, before_delete=fail
        )
    with Session(get_engine()) as session:
        assert session.get(Project, owned_project_id) is not None
        assert session.get(Memory, owned_memory_id) is not None
    _cleanup_import_rows(clean_import_database, test_database_url)
    _cleanup_import_rows(clean_import_database, test_database_url)
    with Session(get_engine()) as session:
        after = tuple(
            _snapshot(session, model, identity) for model, identity in sentinel_rows
        )
        assert after == before
    _cleanup_import_rows(sentinel, test_database_url)


def test_import_cleanup_rejects_wrong_database_before_connecting(
    clean_import_database: _ImportOwnership,
    test_database_url: str,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    connected = False

    def forbidden_session(*args: object, **kwargs: object) -> None:
        del args, kwargs
        nonlocal connected
        connected = True
        raise AssertionError("connected before parsed identity validation")

    monkeypatch.setattr(
        "tests.integration.test_project_import.Session", forbidden_session
    )
    with pytest.raises(pytest.UsageError, match="exact database"):
        _cleanup_import_rows(
            clean_import_database,
            test_database_url.replace("/second_brain_test", "/second_brain"),
        )
    assert connected is False


def test_import_sentinel_cleanup_recovers_immediate_post_commit_interruption(
    test_database_url: str,
    request: pytest.FixtureRequest,
) -> None:
    unrelated = _ImportOwnership()
    request.addfinalizer(lambda: _cleanup_import_rows(unrelated, test_database_url))
    unrelated_rows = _seed_import_sentinel(unrelated)
    with Session(get_engine()) as session:
        unrelated_snapshot = tuple(
            _snapshot(session, model, identity) for model, identity in unrelated_rows
        )
    sentinel = _ImportOwnership()
    request.addfinalizer(lambda: _cleanup_import_rows(sentinel, test_database_url))

    def interrupt() -> None:
        raise RuntimeError("interrupted immediately after sentinel commit")

    with pytest.raises(RuntimeError, match="immediately after sentinel commit"):
        _seed_import_sentinel(sentinel, after_commit=interrupt)
    owned_rows = (
        *((Project, identity) for identity in sentinel.project_ids),
        *((Source, identity) for identity in sentinel.source_ids),
        *((CaptureItem, identity) for identity in sentinel.capture_ids),
        *((Memory, identity) for identity in sentinel.memory_ids),
        *((MemoryEmbedding, identity) for identity in sentinel.embedding_ids),
        *((AgentRun, identity) for identity in sentinel.agent_run_ids),
    )
    _cleanup_import_rows(sentinel, test_database_url)
    _cleanup_import_rows(sentinel, test_database_url)
    with Session(get_engine()) as session:
        for model, identity in owned_rows:
            assert session.get(model, identity) is None
        assert unrelated_snapshot == tuple(
            _snapshot(session, model, identity) for model, identity in unrelated_rows
        )


@pytest.mark.parametrize(
    "source_revision",
    [
        "0009_memory_expiration",
        "0010_agent_runtime_persistence",
        CURRENT_DATABASE_REVISION,
    ],
)
@pytest.mark.cp121_security
def test_import_preserves_fields_vector_search_and_round_trip(
    clean_import_database: _ImportOwnership,
    test_database_url: str,
    import_tmp_path: Path,
    source_revision: str,
) -> None:
    verify_connected_test_database(test_database_url)
    with Session(get_engine()) as session:
        now = datetime.now(UTC)
        project = Project(name=f"restore-{uuid.uuid4()}", description="round trip")
        session.add(project)
        session.flush()
        memory = Memory(
            project_id=project.id,
            content="restored searchable phrase",
            title="Restored",
            memory_type="decision",
            importance=0.8,
            confidence=0.9,
            status="active",
        )
        session.add(memory)
        session.flush()
        embedding = MemoryEmbedding(
            memory_id=memory.id,
            provider="fake",
            model="fake-1536",
            dimensions=1536,
            embedding=[0.25] * 1536,
            input_hash="a" * 64,
        )
        agent_run = AgentRun(
            project_id=None,
            agent_kind="manual",
            agent_version="1",
            goal_summary="private runtime state",
            registry_version="agent-tools-v1",
            policy_version="agent-policy-v1",
            step_budget=1,
            tool_call_budget=1,
            retry_budget=0,
            planning_deadline=now + timedelta(minutes=1),
            run_deadline=now + timedelta(minutes=2),
            correlation_id=uuid.uuid4(),
            idempotency_key_hash=sha256(
                f"cp123-import-key-{uuid.uuid4()}".encode()
            ).hexdigest(),
            normalized_request_fingerprint=sha256(
                f"cp123-import-request-{uuid.uuid4()}".encode()
            ).hexdigest(),
        )
        session.add_all((embedding, agent_run))
        session.flush()
        clean_import_database.project_ids.add(project.id)
        clean_import_database.memory_ids.add(memory.id)
        clean_import_database.embedding_ids.add(embedding.id)
        clean_import_database.agent_run_ids.add(agent_run.id)
        session.commit()
        project_id = project.id
        memory_id = memory.id
        created_at = memory.created_at
        agent_run_id = agent_run.id
        agent_run_updated_at = agent_run.updated_at

    first = import_tmp_path / "first.sbexport"
    with Session(get_engine(), autoflush=False) as session:
        export_project(
            session,
            project_id,
            first,
            source_alembic_revision=source_revision,
        )
        session.rollback()
    before = _data_files(first)
    with zipfile.ZipFile(first) as archive:
        assert all(
            "agent" not in name and "approval" not in name
            for name in archive.namelist()
        )
        assert (
            json.loads(archive.read("manifest.json"))["source_alembic_revision"]
            == source_revision
        )
    with Session(get_engine()) as session:
        assert session.scalar(text("SELECT current_database()")) == TEST_DATABASE_NAME
        session.execute(
            delete(MemoryEmbedding).where(MemoryEmbedding.memory_id == memory_id)
        )
        session.execute(delete(Memory).where(Memory.id == memory_id))
        session.execute(delete(Project).where(Project.id == project_id))
        session.commit()

    with Session(get_engine(), autoflush=False) as session:
        result = import_project(
            session,
            first,
            execute=True,
            expected_project_id=project_id,
        )
        session.commit()
    assert result.import_status == "imported"
    with Session(get_engine()) as session:
        restored = session.get(Memory, memory_id)
        restored_embedding = session.scalar(
            select(MemoryEmbedding).where(MemoryEmbedding.memory_id == memory_id)
        )
        assert restored is not None
        assert restored.created_at == created_at
        assert restored_embedding is not None
        assert restored_embedding.provider == "fake"
        assert list(restored_embedding.embedding) == pytest.approx([0.25] * 1536)
        assert (
            session.scalar(
                select(func.count())
                .select_from(Memory)
                .where(
                    Memory.id == memory_id,
                    Memory.search_vector.op("@@")(
                        func.plainto_tsquery("simple", "searchable")
                    ),
                )
            )
            == 1
        )
        preserved_run = session.get(AgentRun, agent_run_id)
        assert preserved_run is not None
        assert preserved_run.goal_summary == "private runtime state"
        assert preserved_run.updated_at == agent_run_updated_at

    second = import_tmp_path / "second.sbexport"
    with Session(get_engine(), autoflush=False) as session:
        export_project(
            session,
            project_id,
            second,
            source_alembic_revision=source_revision,
        )
        session.rollback()
    assert _data_files(second) == before


def test_conflict_and_mid_import_failure_leave_no_partial_project(
    clean_import_database: _ImportOwnership,
    test_database_url: str,
    import_tmp_path: Path,
) -> None:
    verify_connected_test_database(test_database_url)
    project_id = uuid.uuid4()
    path = import_tmp_path / "rollback.sbexport"
    with Session(get_engine()) as session:
        project = Project(id=project_id, name=f"rollback-{uuid.uuid4()}")
        session.add(project)
        clean_import_database.project_ids.add(project_id)
        session.commit()
    with Session(get_engine(), autoflush=False) as session:
        export_project(
            session,
            project_id,
            path,
            source_alembic_revision="0009_memory_expiration",
        )
        session.rollback()
    with Session(get_engine()) as session:
        with pytest.raises(ImportConflictError):
            import_project(session, path, execute=False)
        assert session.get(Project, project_id) is not None
        assert session.scalar(text("SELECT current_database()")) == TEST_DATABASE_NAME
        session.execute(delete(Project).where(Project.id == project_id))
        session.commit()

    def fail_after_project(name: str) -> None:
        if name == "sources.jsonl":
            raise RuntimeError("controlled failure")

    with Session(get_engine(), autoflush=False) as session:
        with pytest.raises(RuntimeError, match="controlled"):
            import_project(
                session,
                path,
                execute=True,
                expected_project_id=project_id,
                before_insert=fail_after_project,
            )
        session.rollback()
    with Session(get_engine()) as session:
        assert session.get(Project, project_id) is None
