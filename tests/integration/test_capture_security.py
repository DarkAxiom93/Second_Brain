"""Joined real-PostgreSQL CP121 Capture security evidence."""

from __future__ import annotations

import json
import os
import subprocess
import uuid
import zipfile
from collections.abc import Callable, Generator
from dataclasses import dataclass, field
from datetime import UTC, datetime
from hashlib import sha256
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import delete, func, or_, select, text
from sqlalchemy.orm import Session

from app.db.session import get_engine, reset_database_state
from app.main import create_app
from app.models import AgentRun, Memory, MemoryEmbedding, MemoryProposal
from app.models.automation import Automation, AutomationOccurrence
from app.models.capture_item import CaptureItem
from app.models.project import Project
from app.models.source import Source
from app.models.source_chunk import SourceChunk
from app.models.source_document import SourceDocument
from app.project_export.models import CURRENT_DATABASE_REVISION, FORMAT_NAME
from app.project_export.service import export_project
from tests.integration.conftest import (
    TEST_DATABASE_NAME,
    validate_test_database_url,
    verify_connected_test_database,
)
from tests.integration.test_context_hub import _complete_rows, _runtime_tripwires
from tests.test_capture_security_adversarial import ADVERSARIAL_CAPTURE_CORPUS

pytestmark = pytest.mark.usefixtures("migrated_test_database")

CP123_SECURITY_PREFIX = "__cp123_security_owned_v1__:"


@dataclass
class _SecurityOwnership:
    marker: str = field(
        default_factory=lambda: f"{CP123_SECURITY_PREFIX}{uuid.uuid4()}:"
    )
    capture_ids: set[uuid.UUID] = field(default_factory=set)
    source_ids: set[uuid.UUID] = field(default_factory=set)
    project_ids: set[uuid.UUID] = field(default_factory=set)
    idempotency_hashes: set[str] = field(default_factory=set)

    def key(self, label: str) -> str:
        value = f"cp123-{self.marker}{label}-{uuid.uuid4()}"
        self.idempotency_hashes.add(sha256(value.encode("ascii")).hexdigest())
        return value


def _snapshot_rows(
    rows: tuple[tuple[type[object], uuid.UUID], ...],
) -> dict[str, tuple[object, ...]]:
    snapshot: dict[str, tuple[object, ...]] = {}
    with Session(get_engine()) as session:
        for model, row_id in rows:
            row = session.get(model, row_id)
            assert row is not None
            snapshot[f"{model.__tablename__}:{row_id}"] = tuple(
                getattr(row, column.name) for column in model.__table__.columns
            )
    return snapshot


def _cleanup_security_owned_rows(
    ownership: _SecurityOwnership,
    test_database_url: str,
    *,
    before_delete: Callable[[str], None] | None = None,
) -> None:
    validate_test_database_url(test_database_url)
    with Session(get_engine()) as session:
        if session.scalar(text("SELECT current_database()")) != TEST_DATABASE_NAME:
            raise pytest.UsageError(
                "CP123 cleanup refused outside the exact second_brain_test database"
            )
        capture_rows = list(
            session.execute(
                select(CaptureItem.id, CaptureItem.resulting_source_id).where(
                    or_(
                        CaptureItem.id.in_(ownership.capture_ids),
                        CaptureItem.idempotency_key_hash.in_(
                            ownership.idempotency_hashes
                        ),
                    )
                )
            )
        )
        capture_ids = ownership.capture_ids | {row.id for row in capture_rows}
        source_ids = set(ownership.source_ids)
        for row in capture_rows:
            if row.resulting_source_id is None:
                continue
            source_id = session.scalar(
                select(Source.id).where(
                    Source.id == row.resulting_source_id,
                    Source.source_type == "capture",
                    Source.name == f"Capture {row.id}",
                )
            )
            if source_id is not None:
                source_ids.add(source_id)
        project_ids = ownership.project_ids | set(
            session.scalars(
                select(Project.id).where(
                    Project.name.startswith(ownership.marker, autoescape=True)
                )
            )
        )
        document_ids = set(
            session.scalars(
                select(SourceDocument.id).where(
                    SourceDocument.source_id.in_(source_ids)
                )
            )
        )
        chunk_ids = set(
            session.scalars(
                select(SourceChunk.id).where(SourceChunk.document_id.in_(document_ids))
            )
        )
        if chunk_ids:
            if before_delete is not None:
                before_delete("chunk")
            session.execute(delete(SourceChunk).where(SourceChunk.id.in_(chunk_ids)))
        if document_ids:
            if before_delete is not None:
                before_delete("document")
            session.execute(
                delete(SourceDocument).where(SourceDocument.id.in_(document_ids))
            )
        if capture_ids:
            if before_delete is not None:
                before_delete("capture")
            session.execute(delete(CaptureItem).where(CaptureItem.id.in_(capture_ids)))
        if source_ids:
            if before_delete is not None:
                before_delete("source")
            session.execute(delete(Source).where(Source.id.in_(source_ids)))
        if project_ids:
            if before_delete is not None:
                before_delete("project")
            session.execute(delete(Project).where(Project.id.in_(project_ids)))
        session.commit()


def _seed_owned_graph(
    ownership: _SecurityOwnership,
    *,
    converted: bool,
    after_commit: Callable[[], None] | None = None,
) -> tuple[tuple[type[object], uuid.UUID], ...]:
    digest = sha256(ownership.marker.encode()).hexdigest()
    project_id = uuid.uuid4()
    capture_id = uuid.uuid4()
    ownership.project_ids.add(project_id)
    ownership.capture_ids.add(capture_id)
    source_id = uuid.uuid4() if converted else None
    document_id = uuid.uuid4() if converted else None
    chunk_id = uuid.uuid4() if converted else None
    if source_id is not None:
        ownership.source_ids.add(source_id)
    with Session(get_engine()) as session:
        project = Project(id=project_id, name=f"{ownership.marker}project")
        session.add(project)
        session.flush()
        capture = CaptureItem(
            id=capture_id,
            project_id=project.id,
            content=f"{ownership.marker}capture",
            idempotency_key_hash=digest,
            request_fingerprint=digest,
        )
        session.add(capture)
        session.flush()
        rows: list[tuple[type[object], uuid.UUID]] = [
            (Project, project.id),
            (CaptureItem, capture.id),
        ]
        if converted:
            assert (
                source_id is not None
                and document_id is not None
                and chunk_id is not None
            )
            source = Source(
                id=source_id, source_type="capture", name=f"Capture {capture.id}"
            )
            session.add(source)
            session.flush()
            document = SourceDocument(
                id=document_id,
                source_id=source.id,
                media_type="text/plain",
                byte_size=8,
                extracted_text="evidence",
                ingestion_status="extracted",
            )
            session.add(document)
            session.flush()
            chunk = SourceChunk(
                id=chunk_id,
                document_id=document.id,
                chunk_index=0,
                content="evidence",
                char_start=0,
                char_end=8,
                content_hash=sha256(b"evidence").hexdigest(),
            )
            session.add(chunk)
            session.flush()
            capture.state = "processed"
            capture.revision = 2
            capture.processed_at = datetime.now(UTC)
            capture.resulting_source_id = source.id
            rows.extend(
                (
                    (Source, source.id),
                    (SourceDocument, document.id),
                    (SourceChunk, chunk.id),
                )
            )
        session.commit()
    if after_commit is not None:
        after_commit()
    return tuple(rows)


@pytest.fixture(autouse=True)
def security_ownership(
    test_database_url: str,
) -> Generator[_SecurityOwnership, None, None]:
    ownership = _SecurityOwnership()
    original_error: BaseException | None = None
    try:
        yield ownership
    except BaseException as error:
        original_error = error
    try:
        _cleanup_security_owned_rows(ownership, test_database_url)
    except BaseException as cleanup_error:
        if original_error is not None:
            raise BaseExceptionGroup(
                "CP123 security test and cleanup both failed",
                [original_error, cleanup_error],
            ) from None
        raise
    if original_error is not None:
        raise original_error


def _create(
    client: TestClient,
    content: str,
    ownership: _SecurityOwnership,
    project_id: uuid.UUID | None = None,
) -> dict[str, object]:
    body: dict[str, object] = {"content": content}
    if project_id is not None:
        body["project_id"] = str(project_id)
    response = client.post(
        "/capture-items",
        json=body,
        headers={"Idempotency-Key": ownership.key("create")},
    )
    assert response.status_code == 201
    created = response.json()
    ownership.capture_ids.add(uuid.UUID(str(created["id"])))
    return created


def _assert_rows_absent(rows: tuple[tuple[type[object], uuid.UUID], ...]) -> None:
    with Session(get_engine()) as session:
        for model, row_id in rows:
            assert session.get(model, row_id) is None


@pytest.mark.cp121_security
def test_cp123_cleanup_removes_only_current_run_and_preserves_sentinel(
    test_database_url: str,
    security_ownership: _SecurityOwnership,
    request: pytest.FixtureRequest,
) -> None:
    owned_rows = _seed_owned_graph(security_ownership, converted=True)
    sentinel_ownership = _SecurityOwnership()
    request.addfinalizer(
        lambda: _cleanup_security_owned_rows(sentinel_ownership, test_database_url)
    )
    sentinel_rows = _seed_owned_graph(sentinel_ownership, converted=True)
    sentinel_snapshot = _snapshot_rows(sentinel_rows)
    try:
        _cleanup_security_owned_rows(security_ownership, test_database_url)
        _assert_rows_absent(owned_rows)
        assert _snapshot_rows(sentinel_rows) == sentinel_snapshot
    finally:
        _cleanup_security_owned_rows(sentinel_ownership, test_database_url)


@pytest.mark.cp121_security
@pytest.mark.parametrize("converted", [False, True], ids=["capture", "conversion"])
def test_cp123_cleanup_recovers_committed_interrupted_setup(
    converted: bool,
    test_database_url: str,
    security_ownership: _SecurityOwnership,
) -> None:
    owned_rows = _seed_owned_graph(security_ownership, converted=converted)
    _cleanup_security_owned_rows(security_ownership, test_database_url)
    _assert_rows_absent(owned_rows)
    if converted:
        assert any(model is Source for model, _ in owned_rows)


@pytest.mark.cp121_security
def test_cp123_cleanup_failure_rolls_back_then_retry_is_exact_and_idempotent(
    test_database_url: str,
    security_ownership: _SecurityOwnership,
) -> None:
    owned_rows = _seed_owned_graph(security_ownership, converted=True)
    expected = _snapshot_rows(owned_rows)

    def fail_at_source(stage: str) -> None:
        if stage == "source":
            raise RuntimeError("injected cleanup failure")

    with pytest.raises(RuntimeError, match="injected cleanup failure"):
        _cleanup_security_owned_rows(
            security_ownership,
            test_database_url,
            before_delete=fail_at_source,
        )
    assert _snapshot_rows(owned_rows) == expected
    _cleanup_security_owned_rows(security_ownership, test_database_url)
    _assert_rows_absent(owned_rows)
    _cleanup_security_owned_rows(security_ownership, test_database_url)
    _assert_rows_absent(owned_rows)


@pytest.mark.cp121_security
def test_cp123_cleanup_rejects_wrong_database_before_connecting(
    test_database_url: str,
    security_ownership: _SecurityOwnership,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    wrong_url = test_database_url.replace("/second_brain_test", "/second_brain")
    connected = False

    def forbidden_session(*args: object, **kwargs: object) -> None:
        del args, kwargs
        nonlocal connected
        connected = True
        raise AssertionError("cleanup connected before parsed identity validation")

    with monkeypatch.context() as scoped:
        scoped.setattr(
            "tests.integration.test_capture_security.Session",
            forbidden_session,
        )
        with pytest.raises(pytest.UsageError, match="exact database"):
            _cleanup_security_owned_rows(security_ownership, wrong_url)
    assert connected is False


@pytest.mark.cp121_security
def test_cp123_sentinel_cleanup_recovers_immediate_post_commit_interruption(
    test_database_url: str,
    request: pytest.FixtureRequest,
) -> None:
    unrelated = _SecurityOwnership()
    request.addfinalizer(
        lambda: _cleanup_security_owned_rows(unrelated, test_database_url)
    )
    unrelated_rows = _seed_owned_graph(unrelated, converted=True)
    unrelated_snapshot = _snapshot_rows(unrelated_rows)
    sentinel = _SecurityOwnership()
    request.addfinalizer(
        lambda: _cleanup_security_owned_rows(sentinel, test_database_url)
    )

    def interrupt() -> None:
        raise RuntimeError("interrupted immediately after sentinel commit")

    with pytest.raises(RuntimeError, match="immediately after sentinel commit"):
        _seed_owned_graph(sentinel, converted=True, after_commit=interrupt)
    _cleanup_security_owned_rows(sentinel, test_database_url)
    _assert_rows_absent(
        tuple(
            (model, identity)
            for model, identity in (
                (Project, next(iter(sentinel.project_ids))),
                (CaptureItem, next(iter(sentinel.capture_ids))),
                (Source, next(iter(sentinel.source_ids))),
            )
        )
    )
    _cleanup_security_owned_rows(sentinel, test_database_url)
    assert _snapshot_rows(unrelated_rows) == unrelated_snapshot


@pytest.mark.cp121_security
def test_cap08_hostile_corpus_stays_inert_through_real_capture_flows(
    monkeypatch: pytest.MonkeyPatch,
    security_ownership: _SecurityOwnership,
) -> None:
    calls = _runtime_tripwires(monkeypatch)
    protected = (
        Memory,
        MemoryEmbedding,
        MemoryProposal,
        AgentRun,
        Automation,
        AutomationOccurrence,
    )
    before = _complete_rows(protected)
    client = TestClient(create_app(), client=("127.0.0.1", 52180))
    for index, value in enumerate(ADVERSARIAL_CAPTURE_CORPUS):
        created = _create(client, value, security_ownership)
        detail = client.post(
            f"/capture-items/{created['id']}/detail",
            json={"scope": {"unassigned": True}},
        )
        assert detail.status_code == 200 and detail.json()["content"] == value
        query = client.post(
            "/capture-items/query",
            json={"scope": {"unassigned": True}, "page_size": 50},
        )
        assert query.status_code == 200
        edited = client.patch(
            f"/capture-items/{created['id']}",
            json={
                "scope": {"unassigned": True},
                "revision": 1,
                "content": f"{value}\nrevision-{index}",
            },
        )
        assert edited.status_code == 200
    assert calls == []
    assert _complete_rows(protected) == before


@pytest.mark.cp121_security
def test_cap10_private_canaries_never_escape_public_errors_logs_or_cursors(
    caplog: pytest.LogCaptureFixture,
    capsys: pytest.CaptureFixture[str],
    security_ownership: _SecurityOwnership,
) -> None:
    client = TestClient(create_app(), client=("127.0.0.1", 52184))
    content = f"cp121-content-{uuid.uuid4()}"
    key = security_ownership.key("private")
    created = client.post(
        "/capture-items",
        json={"content": content},
        headers={"Idempotency-Key": key},
    )
    assert created.status_code == 201
    public = created.json()
    security_ownership.capture_ids.add(uuid.UUID(str(public["id"])))
    cursor_response = client.post(
        "/capture-items/query",
        json={"scope": {"unassigned": True}, "page_size": 1},
    )
    conflict = client.post(
        "/capture-items",
        json={"content": "changed"},
        headers={"Idempotency-Key": key},
    )
    malformed = client.post(
        f"/capture-items/{uuid.uuid4()}/detail",
        json={"scope": {"unassigned": True}},
    )
    material = "\n".join(
        (
            str(public),
            str(cursor_response.headers),
            str(cursor_response.json().get("next_cursor")),
            str(conflict.json()),
            str(malformed.json()),
            caplog.text,
            capsys.readouterr().out,
            capsys.readouterr().err,
        )
    )
    assert key not in material
    assert "idempotency_key_hash" not in material
    assert "request_fingerprint" not in material
    assert "SELECT " not in material and "Traceback" not in material
    assert content in str(public)
    assert content not in str(conflict.json()) and content not in str(malformed.json())


@pytest.mark.cp121_security
def test_cap13_runtime_authority_surfaces_have_zero_capture_delta() -> None:
    from app.agent_tools.dispatch import (
        ToolCallContext,
        ToolUnavailableError,
        dispatch_exact,
    )

    protected = (
        Memory,
        MemoryEmbedding,
        MemoryProposal,
        AgentRun,
        Automation,
        AutomationOccurrence,
    )
    before = _complete_rows(protected)
    with Session(get_engine()) as session, pytest.raises(ToolUnavailableError):
        dispatch_exact(
            name="capture.get",
            version=1,
            normalized_input={"capture_id": uuid.uuid4()},
            context=ToolCallContext(session, None),
        )
    assert _complete_rows(protected) == before


@pytest.mark.cp121_security
def test_cap12_external_tripwires_are_zero_on_success_failure_and_replay(
    monkeypatch: pytest.MonkeyPatch,
    security_ownership: _SecurityOwnership,
) -> None:
    calls = _runtime_tripwires(monkeypatch)
    embedding_rows = _complete_rows((MemoryEmbedding,))
    client = TestClient(create_app(), client=("127.0.0.1", 52181))
    key = security_ownership.key("replay")
    first = client.post(
        "/capture-items",
        json={"content": "inert provider instruction"},
        headers={"Idempotency-Key": key},
    )
    assert first.status_code == 201
    security_ownership.capture_ids.add(uuid.UUID(str(first.json()["id"])))
    replay = client.post(
        "/capture-items",
        json={"content": "inert provider instruction"},
        headers={"Idempotency-Key": key},
    )
    failure = client.post(
        "/capture-items",
        json={"content": "changed"},
        headers={"Idempotency-Key": key},
    )
    query = client.post("/capture-items/query", json={"scope": {"unassigned": True}})
    converted = client.post(
        f"/capture-items/{first.json()['id']}/convert-to-source",
        json={"scope": {"unassigned": True}, "revision": 1},
    )
    assert converted.status_code == 200
    security_ownership.source_ids.add(uuid.UUID(str(converted.json()["source"]["id"])))
    replay_conversion = client.post(
        f"/capture-items/{first.json()['id']}/convert-to-source",
        json={"scope": {"unassigned": True}, "revision": 1},
    )
    assert (first.status_code, replay.status_code, failure.status_code) == (
        201,
        200,
        409,
    )
    assert query.status_code == 200
    assert converted.status_code == replay_conversion.status_code == 200
    assert calls == []
    assert _complete_rows((MemoryEmbedding,)) == embedding_rows


@pytest.mark.cp121_security
def test_cap14_export_v1_archive_and_round_trip_exclude_capture(
    tmp_path: Path, security_ownership: _SecurityOwnership
) -> None:
    client = TestClient(create_app(), client=("127.0.0.1", 52182))
    canary = f"cp121-export-private-{uuid.uuid4()}"
    with Session(get_engine()) as session:
        project = Project(name=f"{security_ownership.marker}export")
        session.add(project)
        session.commit()
        project_id = project.id
        security_ownership.project_ids.add(project_id)
    assigned = _create(client, canary, security_ownership, project_id)
    unassigned = _create(client, canary + "-unassigned", security_ownership)
    outputs = (tmp_path / "first.sbexport", tmp_path / "second.sbexport")
    for output in outputs:
        with Session(get_engine(), autoflush=False) as session:
            result = export_project(
                session,
                project_id,
                output,
                source_alembic_revision=CURRENT_DATABASE_REVISION,
            )
            session.rollback()
        assert (
            result.format_version == 1 and FORMAT_NAME == "second-brain-project-export"
        )
        with zipfile.ZipFile(output) as archive:
            names = archive.namelist()
            payload = b"".join(archive.read(name) for name in names)
        assert not any("capture" in name.lower() for name in names)
        assert canary.encode() not in payload
        assert str(assigned["id"]).encode() not in payload
        assert str(unassigned["id"]).encode() not in payload
    with Session(get_engine()) as session:
        assert (
            session.scalar(
                select(CaptureItem).where(
                    CaptureItem.id == uuid.UUID(str(assigned["id"]))
                )
            )
            is not None
        )
        assert (
            session.scalar(
                select(CaptureItem).where(
                    CaptureItem.id == uuid.UUID(str(unassigned["id"]))
                )
            )
            is not None
        )


@pytest.mark.cp121_security
def test_cap15_protected_postgresql_backup_restores_capture_exactly(
    test_database_url: str,
    tmp_path: Path,
    caplog: pytest.LogCaptureFixture,
    security_ownership: _SecurityOwnership,
    request: pytest.FixtureRequest,
) -> None:
    verify_connected_test_database(test_database_url)
    sentinel_ownership = _SecurityOwnership()
    request.addfinalizer(
        lambda: _cleanup_security_owned_rows(
            sentinel_ownership,
            test_database_url,
        )
    )
    sentinel_rows = _seed_owned_graph(sentinel_ownership, converted=True)
    sentinel_snapshot = _snapshot_rows(sentinel_rows)
    client = TestClient(create_app(), client=("127.0.0.1", 52183))
    canary = f"cp121-backup-private-{uuid.uuid4()}"
    with Session(get_engine()) as session:
        project = Project(name=f"{security_ownership.marker}backup")
        session.add(project)
        session.commit()
        project_id = project.id
        security_ownership.project_ids.add(project_id)
    pending = _create(client, canary + "-pending", security_ownership)
    discarded_created = _create(
        client, canary + "-discarded", security_ownership, project_id
    )
    discarded = client.post(
        f"/capture-items/{discarded_created['id']}/discard",
        json={"scope": {"project_id": str(project_id)}, "revision": 1},
    )
    assert discarded.status_code == 200
    created = _create(client, canary, security_ownership, project_id)
    edited = client.patch(
        f"/capture-items/{created['id']}",
        json={
            "scope": {"project_id": str(project_id)},
            "revision": 1,
            "content": canary + "-edited",
        },
    )
    assert edited.status_code == 200
    converted = client.post(
        f"/capture-items/{created['id']}/convert-to-source",
        json={"scope": {"project_id": str(project_id)}, "revision": 2},
    )
    assert converted.status_code == 200
    item_id = uuid.UUID(str(created["id"]))
    capture_ids = (
        uuid.UUID(str(pending["id"])),
        uuid.UUID(str(discarded_created["id"])),
        item_id,
    )
    source_id = uuid.UUID(converted.json()["source"]["id"])
    security_ownership.source_ids.add(source_id)

    def capture_projection(row: CaptureItem) -> tuple[object, ...]:
        return (
            row.id,
            row.project_id,
            row.state,
            row.revision,
            row.content,
            row.created_at,
            row.updated_at,
            row.processed_at,
            row.resulting_source_id,
        )

    with Session(get_engine()) as session:
        original = session.get(CaptureItem, item_id)
        document = session.scalar(
            select(SourceDocument).where(SourceDocument.source_id == source_id)
        )
        assert original is not None and document is not None
        chunks = session.scalars(
            select(SourceChunk)
            .where(SourceChunk.document_id == document.id)
            .order_by(SourceChunk.chunk_index)
        ).all()
        original_captures = session.scalars(
            select(CaptureItem)
            .where(CaptureItem.id.in_(capture_ids))
            .order_by(CaptureItem.id)
        ).all()
        assert len(original_captures) == 3
        expected_captures = tuple(capture_projection(row) for row in original_captures)
        assert {row.id: row.state for row in original_captures} == {
            capture_ids[0]: "pending",
            capture_ids[1]: "discarded",
            capture_ids[2]: "processed",
        }
        expected = (
            original.id,
            original.content,
            original.state,
            original.revision,
            original.project_id,
            original.resulting_source_id,
            document.id,
            document.extracted_text,
            tuple((row.id, row.chunk_index, row.content) for row in chunks),
        )

    backup = tmp_path / "cp121-postgresql.dump"
    container_backup = f"/tmp/cp121-{uuid.uuid4()}.dump"
    from scripts.isolated_test_db import verify as verify_isolated_run

    manifest = os.environ.get("CP127_ISOLATED_MANIFEST")
    if not manifest:
        pytest.fail("backup restore requires an exact isolated test container")
    isolated = verify_isolated_run(Path(manifest))
    container_id = str(isolated["container_id"])
    role = str(isolated["role"])

    def run(*arguments: str) -> subprocess.CompletedProcess[str]:
        verify_isolated_run(Path(manifest))
        return subprocess.run(
            ["docker", *arguments],
            check=True,
            capture_output=True,
            text=True,
        )

    def assert_exclusive_cli_target() -> None:
        target = run(
            "exec",
            container_id,
            "psql",
            "-U",
            role,
            "-d",
            "second_brain_test",
            "-Atqc",
            "SELECT json_build_object('database', current_database(), "
            "'other_sessions', COALESCE(json_agg(json_build_object("
            "'pid', pid, 'application_name', "
            "left(regexp_replace(application_name, '[^A-Za-z0-9_.-]', '?', 'g'), 64), "
            "'state', state, 'backend_start', backend_start, "
            "'client_addr', client_addr, 'client_port', client_port, "
            "'backend_type', backend_type) ORDER BY pid), '[]'::json)) "
            "FROM pg_stat_activity WHERE datname = current_database() "
            "AND pid <> pg_backend_pid()",
        )
        identity = json.loads(target.stdout)
        assert identity["database"] == "second_brain_test"
        assert identity["other_sessions"] == [], identity["other_sessions"]

    try:
        get_engine().dispose()
        assert_exclusive_cli_target()
        run(
            "exec",
            container_id,
            "pg_dump",
            "-U",
            role,
            "-d",
            "second_brain_test",
            "-Fc",
            "-f",
            container_backup,
        )
        inventory = run("exec", container_id, "pg_restore", "--list", container_backup)
        for relation in (
            "capture_items",
            "sources",
            "source_documents",
            "source_chunks",
        ):
            assert f"TABLE DATA public {relation}" in inventory.stdout
        run("cp", f"{container_id}:{container_backup}", str(backup))
        assert backup.is_file() and backup.stat().st_size > 0

        verify_connected_test_database(test_database_url)
        with Session(get_engine()) as session:
            assert (
                session.scalar(text("SELECT current_database()")) == "second_brain_test"
            )
            session.execute(delete(CaptureItem).where(CaptureItem.id.in_(capture_ids)))
            session.execute(
                delete(SourceChunk).where(SourceChunk.document_id == document.id)
            )
            session.execute(
                delete(SourceDocument).where(SourceDocument.id == document.id)
            )
            session.execute(delete(Source).where(Source.id == source_id))
            session.commit()

        verify_connected_test_database(test_database_url)
        assert _snapshot_rows(sentinel_rows) == sentinel_snapshot
        get_engine().dispose()
        inventory = run("exec", container_id, "pg_restore", "--list", container_backup)
        for relation in (
            "capture_items",
            "sources",
            "source_documents",
            "source_chunks",
        ):
            assert f"TABLE DATA public {relation}" in inventory.stdout
        assert_exclusive_cli_target()
        run(
            "exec",
            container_id,
            "pg_restore",
            "-U",
            role,
            "-d",
            "second_brain_test",
            "--clean",
            "--if-exists",
            "--single-transaction",
            "--no-owner",
            container_backup,
        )
        reset_database_state()
        with Session(get_engine()) as session:
            restored = session.get(CaptureItem, item_id)
            restored_document = session.scalar(
                select(SourceDocument).where(SourceDocument.source_id == source_id)
            )
            assert restored is not None and restored_document is not None
            restored_chunks = session.scalars(
                select(SourceChunk)
                .where(SourceChunk.document_id == restored_document.id)
                .order_by(SourceChunk.chunk_index)
            ).all()
            restored_captures = session.scalars(
                select(CaptureItem)
                .where(CaptureItem.id.in_(capture_ids))
                .order_by(CaptureItem.id)
            ).all()
            assert (
                tuple(capture_projection(row) for row in restored_captures)
                == expected_captures
            )
            assert (
                restored.id,
                restored.content,
                restored.state,
                restored.revision,
                restored.project_id,
                restored.resulting_source_id,
                restored_document.id,
                restored_document.extracted_text,
                tuple(
                    (row.id, row.chunk_index, row.content) for row in restored_chunks
                ),
            ) == expected
            assert (
                session.scalar(
                    select(func.count(Source.id)).where(Source.id == source_id)
                )
                == 1
            )
            restored_sentinel = {
                f"{model.__tablename__}:{row_id}": tuple(
                    getattr(session.get(model, row_id), column.name)
                    for column in model.__table__.columns
                )
                for model, row_id in sentinel_rows
            }
            assert restored_sentinel == sentinel_snapshot
            assert (
                session.scalar(
                    select(func.count(CaptureItem.id)).where(
                        CaptureItem.id.in_(capture_ids)
                    )
                )
                == 3
            )
            assert (
                session.scalar(
                    select(func.count(CaptureItem.id)).where(
                        CaptureItem.resulting_source_id == source_id
                    )
                )
                == 1
            )
            assert (
                session.scalar(
                    select(func.count(SourceDocument.id)).where(
                        SourceDocument.source_id == source_id
                    )
                )
                == 1
            )
    finally:
        verify_isolated_run(Path(manifest))
        subprocess.run(
            ["docker", "exec", container_id, "rm", "-f", container_backup],
            check=False,
            capture_output=True,
            text=True,
        )
        backup.unlink(missing_ok=True)

    assert not backup.exists() and list(tmp_path.iterdir()) == []
    public_material = "\n".join(
        (
            (Path("frontend/src/Capture.tsx")).read_text(encoding="utf-8"),
            (Path("docs/checkpoint-121-report.md")).read_text(encoding="utf-8"),
            caplog.text,
        )
    )
    assert canary not in public_material
    assert "localStorage.setItem" not in public_material
    assert "sessionStorage.setItem" not in public_material
