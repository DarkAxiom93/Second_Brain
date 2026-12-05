"""PostgreSQL coverage for explicit proposal generation."""

import json
import re
import threading
import uuid
from collections.abc import Generator
from concurrent.futures import FIRST_COMPLETED, ThreadPoolExecutor, wait
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import delete, event, func, select, text
from sqlalchemy.exc import OperationalError
from sqlalchemy.orm import Session

from app.db.session import get_engine
from app.extraction.dependencies import get_extraction_provider
from app.extraction.provider import (
    ChunkExtraction,
    ChunkSnapshot,
    ExtractedProposal,
    ExtractionResult,
    InvalidExtractionResponseError,
    MissingStructuredOutputError,
    ProviderAmbiguousOutcomeError,
    ProviderRequestError,
    ProviderTimeoutError,
    ProviderUnavailableError,
)
from app.main import create_app
from app.models import (
    Memory,
    MemoryEmbedding,
    MemoryExtractionOperation,
    MemoryExtractionRun,
    MemoryProposal,
    Project,
    Source,
    SourceDocument,
)


class FakeProvider:
    name = "openai"
    model = "fake-model"
    prompt_version = "memory_proposals_v1"

    def __init__(self) -> None:
        self.calls = 0

    def extract(
        self,
        instructions: str,
        chunks: list[ChunkSnapshot],
        max_proposals_per_chunk: int,
    ) -> ExtractionResult:
        self.calls += 1
        results = []
        for chunk in chunks:
            evidence = "PostgreSQL"
            start = chunk.content.index(evidence)
            results.append(
                ChunkExtraction(
                    chunk_index=chunk.chunk_index,
                    proposals=[
                        ExtractedProposal(
                            title=" Database ",
                            summary=None,
                            content="The project uses PostgreSQL.",
                            memory_type="semantic",
                            importance=0.7,
                            confidence=0.9,
                            evidence_text=evidence,
                            evidence_start=start,
                            evidence_end=start + len(evidence),
                        )
                    ],
                )
            )
        return ExtractionResult(chunks=results)


_owned_source_ids: set[uuid.UUID] = set()
_owned_project_ids: set[uuid.UUID] = set()


def _frontend_legacy_generation_keys() -> set[str]:
    client_source = Path("frontend/src/api/client.ts").read_text(encoding="utf-8")
    function = client_source.split(
        "export function generateMemoryProposals", maxsplit=1
    )[1].split("\n}", maxsplit=1)[0]
    match = re.search(r"const keys = (\[[^;]+\]);", function)
    assert match is not None
    return set(json.loads(match.group(1)))


@pytest.fixture(autouse=True)
def clean_generation_sources(
    migrated_test_database: None, test_database_url: str
) -> Generator[None, None, None]:
    def clean() -> None:
        with Session(get_engine()) as session:
            assert session.scalar(text("SELECT current_database()")) == (
                "second_brain_test"
            )
            if _owned_source_ids:
                session.execute(delete(Source).where(Source.id.in_(_owned_source_ids)))
            if _owned_project_ids:
                session.execute(
                    delete(Project).where(Project.id.in_(_owned_project_ids))
                )
            session.commit()
        _owned_source_ids.clear()
        _owned_project_ids.clear()

    clean()
    yield
    clean()


def test_generation_persists_pending_provenance_and_reuses_completed_run() -> None:
    provider = FakeProvider()
    app = create_app()
    app.dependency_overrides[get_extraction_provider] = lambda: provider
    client = TestClient(app)
    with Session(get_engine()) as session:
        memory_count = session.scalar(select(func.count()).select_from(Memory))
        embedding_count = session.scalar(
            select(func.count()).select_from(MemoryEmbedding)
        )
    source = client.post(
        "/sources",
        json={"source_type": "note", "name": f"proposal-generation-{uuid.uuid4()}"},
    ).json()
    _owned_source_ids.add(uuid.UUID(source["id"]))
    ingested = client.put(
        f"/sources/{source['id']}/document/text",
        json={"text": "The project explicitly selected PostgreSQL for storage."},
    )
    assert ingested.status_code == 200
    url = f"/sources/{source['id']}/memory-proposals"
    legacy_request = {
        "project_id": None,
        "chunk_start": 0,
        "chunk_limit": 10,
        "max_proposals_per_chunk": 3,
    }
    first = client.post(url, json=legacy_request)
    assert first.status_code == 200
    assert set(first.json()) == _frontend_legacy_generation_keys()
    assert "operation_id" not in first.json() and "attempt" not in first.json()
    uuid.UUID(first.headers["X-Second-Brain-Operation-ID"])
    assert first.json()["generation_status"] == "created"
    assert first.json()["proposal_count"] == 1
    assert "evidence_text" not in first.json() and "proposals" not in first.json()
    with Session(get_engine()) as session:
        run = session.scalar(
            select(MemoryExtractionRun).where(
                MemoryExtractionRun.id == uuid.UUID(first.json()["id"])
            )
        )
        proposal = session.scalar(
            select(MemoryProposal).where(MemoryProposal.run_id == run.id)
        )  # type: ignore[union-attr]
        assert run is not None and run.run_status == "completed"
        assert proposal is not None and proposal.review_status == "pending"
        assert proposal.memory_id is None and proposal.review_note is None
        assert proposal.source_chunk_id is not None
        assert proposal.evidence_text == "PostgreSQL"
        assert session.scalar(select(func.count()).select_from(Memory)) == memory_count
        assert (
            session.scalar(select(func.count()).select_from(MemoryEmbedding))
            == embedding_count
        )
        proposal_id, completed_at = proposal.id, run.completed_at
    explicit_operation = uuid.uuid4()
    operation_aware = client.post(
        url, json={**legacy_request, "operation_id": str(explicit_operation)}
    )
    assert operation_aware.status_code == 200
    assert set(operation_aware.json()) == _frontend_legacy_generation_keys() | {
        "operation_id",
        "attempt",
    }
    assert operation_aware.json()["operation_id"] == str(explicit_operation)
    assert operation_aware.json()["attempt"] == 1
    unchanged = client.post(url, json=legacy_request)
    assert unchanged.status_code == 200
    assert unchanged.json()["generation_status"] == "unchanged"
    assert provider.calls == 1
    with Session(get_engine()) as session:
        proposal = session.scalar(
            select(MemoryProposal).where(
                MemoryProposal.run_id == uuid.UUID(first.json()["id"])
            )
        )
        run = session.get(MemoryExtractionRun, uuid.UUID(first.json()["id"]))
        assert proposal is not None and proposal.id == proposal_id
        assert run is not None and run.completed_at == completed_at


@pytest.mark.parametrize(
    ("failure", "status_code", "error_code"),
    [
        (ProviderTimeoutError, 504, "provider_timeout"),
        (ProviderUnavailableError, 503, "provider_unavailable"),
        (ProviderRequestError, 502, "provider_request_failed"),
        (MissingStructuredOutputError, 502, "missing_structured_output"),
        (InvalidExtractionResponseError, 502, "schema_validation_rejected"),
    ],
)
def test_closed_provider_failure_taxonomy(
    failure: type[Exception], status_code: int, error_code: str
) -> None:
    class FailingProvider(FakeProvider):
        def extract(
            self,
            instructions: str,
            chunks: list[ChunkSnapshot],
            max_proposals_per_chunk: int,
        ) -> ExtractionResult:
            self.calls += 1
            raise failure("secret-shaped hostile provider detail")

    provider = FailingProvider()
    app = create_app()
    app.dependency_overrides[get_extraction_provider] = lambda: provider
    client = TestClient(app)
    source = client.post(
        "/sources",
        json={"source_type": "note", "name": f"proposal-generation-{uuid.uuid4()}"},
    ).json()
    _owned_source_ids.add(uuid.UUID(source["id"]))
    assert (
        client.put(
            f"/sources/{source['id']}/document/text",
            json={"text": "PostgreSQL is selected."},
        ).status_code
        == 200
    )
    operation_id = uuid.uuid4()
    response = client.post(
        f"/sources/{source['id']}/memory-proposals",
        json={"operation_id": str(operation_id)},
    )
    assert response.status_code == status_code
    assert response.headers["X-Second-Brain-Error-Code"] == error_code
    assert "secret-shaped" not in response.text
    assert provider.calls == 1
    reconciled = client.post(
        f"/sources/{source['id']}/memory-proposal-operations/{operation_id}/reconcile",
        json={},
    )
    assert reconciled.status_code == 200
    expected_status = (
        "pending"
        if failure in (ProviderTimeoutError, ProviderUnavailableError)
        else "failed"
    )
    assert reconciled.json()["run_status"] == expected_status
    if expected_status == "pending":
        duplicate = client.post(
            f"/sources/{source['id']}/memory-proposals",
            json={"operation_id": str(uuid.uuid4())},
        )
        assert duplicate.status_code == 409
        assert duplicate.headers["X-Second-Brain-Error-Code"] == (
            "extraction_already_in_progress"
        )
        assert provider.calls == 1


@pytest.mark.parametrize(
    "failure",
    [ProviderAmbiguousOutcomeError, RuntimeError],
)
def test_unknown_provider_outcome_stays_pending_and_blocks_duplicate_work(
    failure: type[Exception],
) -> None:
    class AmbiguousProvider(FakeProvider):
        def extract(
            self,
            instructions: str,
            chunks: list[ChunkSnapshot],
            max_proposals_per_chunk: int,
        ) -> ExtractionResult:
            self.calls += 1
            raise failure("secret-shaped unknown provider outcome")

    provider = AmbiguousProvider()
    app = create_app()
    app.dependency_overrides[get_extraction_provider] = lambda: provider
    client = TestClient(app)
    source = client.post(
        "/sources",
        json={"source_type": "note", "name": f"ambiguous-{uuid.uuid4()}"},
    ).json()
    source_id = uuid.UUID(source["id"])
    _owned_source_ids.add(source_id)
    assert (
        client.put(
            f"/sources/{source_id}/document/text", json={"text": "PostgreSQL"}
        ).status_code
        == 200
    )
    operation_id = uuid.uuid4()
    response = client.post(
        f"/sources/{source_id}/memory-proposals",
        json={"operation_id": str(operation_id)},
    )
    assert response.status_code == 503
    assert response.headers["X-Second-Brain-Error-Code"] == "ambiguous_outcome"
    assert "secret-shaped" not in response.text

    reconciled = client.post(
        f"/sources/{source_id}/memory-proposal-operations/{operation_id}/reconcile",
        json={},
    )
    assert reconciled.status_code == 200
    assert reconciled.json()["run_status"] == "pending"
    assert reconciled.json()["error_code"] is None

    duplicate = client.post(
        f"/sources/{source_id}/memory-proposals",
        json={"operation_id": str(uuid.uuid4())},
    )
    assert duplicate.status_code == 409
    assert duplicate.headers["X-Second-Brain-Error-Code"] == (
        "extraction_already_in_progress"
    )
    assert provider.calls == 1


def test_finalization_database_fault_retains_pending_for_exact_reconciliation() -> None:
    provider = FakeProvider()
    app = create_app()
    app.dependency_overrides[get_extraction_provider] = lambda: provider
    client = TestClient(app)
    source = client.post(
        "/sources",
        json={"source_type": "note", "name": f"proposal-generation-{uuid.uuid4()}"},
    ).json()
    _owned_source_ids.add(uuid.UUID(source["id"]))
    assert (
        client.put(
            f"/sources/{source['id']}/document/text",
            json={"text": "PostgreSQL is selected."},
        ).status_code
        == 200
    )
    operation_id = uuid.uuid4()
    commits = 0

    def fail_finalization(_session: Session) -> None:
        nonlocal commits
        commits += 1
        if commits == 2:
            raise OperationalError("sanitized", {}, RuntimeError("hostile secret"))

    event.listen(Session, "before_commit", fail_finalization)
    try:
        response = client.post(
            f"/sources/{source['id']}/memory-proposals",
            json={"operation_id": str(operation_id)},
        )
    finally:
        event.remove(Session, "before_commit", fail_finalization)
    assert response.status_code == 503
    assert response.headers["X-Second-Brain-Error-Code"] == "ambiguous_outcome"
    reconciled = client.post(
        f"/sources/{source['id']}/memory-proposal-operations/{operation_id}/reconcile",
        json={},
    )
    assert reconciled.status_code == 200
    assert reconciled.json()["run_status"] == "pending"
    assert provider.calls == 1


def test_provider_process_interruption_does_not_invent_terminal_failure() -> None:
    class Interrupted(BaseException):
        pass

    class InterruptedProvider(FakeProvider):
        def extract(
            self,
            instructions: str,
            chunks: list[ChunkSnapshot],
            max_proposals_per_chunk: int,
        ) -> ExtractionResult:
            self.calls += 1
            raise Interrupted

    provider = InterruptedProvider()
    app = create_app()
    app.dependency_overrides[get_extraction_provider] = lambda: provider
    client = TestClient(app)
    source = client.post(
        "/sources",
        json={"source_type": "note", "name": f"proposal-generation-{uuid.uuid4()}"},
    ).json()
    _owned_source_ids.add(uuid.UUID(source["id"]))
    assert (
        client.put(
            f"/sources/{source['id']}/document/text",
            json={"text": "PostgreSQL is selected."},
        ).status_code
        == 200
    )
    operation_id = uuid.uuid4()
    with pytest.raises(Interrupted):
        client.post(
            f"/sources/{source['id']}/memory-proposals",
            json={"operation_id": str(operation_id)},
        )
    reconciled = client.post(
        f"/sources/{source['id']}/memory-proposal-operations/{operation_id}/reconcile",
        json={},
    )
    assert reconciled.status_code == 200
    assert reconciled.json()["run_status"] == "pending"
    assert provider.calls == 1


def test_explicit_retry_fences_stale_operation_and_attempt() -> None:
    class FirstAttemptFails(FakeProvider):
        def extract(
            self,
            instructions: str,
            chunks: list[ChunkSnapshot],
            max_proposals_per_chunk: int,
        ) -> ExtractionResult:
            self.calls += 1
            raise ProviderRequestError("content-free test failure")

    active_provider: list[FakeProvider] = [FirstAttemptFails()]
    app = create_app()
    app.dependency_overrides[get_extraction_provider] = lambda: active_provider[0]
    client = TestClient(app)
    source = client.post(
        "/sources",
        json={"source_type": "note", "name": f"proposal-generation-{uuid.uuid4()}"},
    ).json()
    source_id = uuid.UUID(source["id"])
    _owned_source_ids.add(source_id)
    assert (
        client.put(
            f"/sources/{source_id}/document/text",
            json={"text": "PostgreSQL is selected."},
        ).status_code
        == 200
    )
    first_operation, retry_operation = uuid.uuid4(), uuid.uuid4()
    endpoint = f"/sources/{source_id}/memory-proposals"
    failed = client.post(endpoint, json={"operation_id": str(first_operation)})
    assert failed.status_code == 502
    assert failed.headers["X-Second-Brain-Error-Code"] == "provider_request_failed"

    active_provider[0] = FakeProvider()
    retried = client.post(endpoint, json={"operation_id": str(retry_operation)})
    assert retried.status_code == 200
    assert retried.json()["attempt"] == 2
    run_id = uuid.UUID(retried.json()["id"])

    stale = client.post(
        f"/sources/{source_id}/memory-proposal-operations/{first_operation}/reconcile",
        json={"run_id": str(run_id)},
    )
    assert stale.status_code == 409
    assert set(stale.json()) == {"detail"}
    current = client.post(
        f"/sources/{source_id}/memory-proposal-operations/{retry_operation}/reconcile",
        json={"run_id": str(run_id)},
    )
    assert current.status_code == 200
    assert current.json()["attempt"] == 2
    assert current.json()["run_status"] == "completed"

    with Session(get_engine()) as session:
        operations = session.scalars(
            select(MemoryExtractionOperation)
            .where(MemoryExtractionOperation.id.in_((first_operation, retry_operation)))
            .order_by(MemoryExtractionOperation.attempt)
        ).all()
        assert [(row.run_id, row.attempt) for row in operations] == [
            (run_id, 1),
            (run_id, 2),
        ]


def test_terminal_failure_persistence_fault_is_reported_as_ambiguous() -> None:
    class RequestFails(FakeProvider):
        def extract(
            self,
            instructions: str,
            chunks: list[ChunkSnapshot],
            max_proposals_per_chunk: int,
        ) -> ExtractionResult:
            self.calls += 1
            raise ProviderRequestError("hostile detail")

    provider = RequestFails()
    app = create_app()
    app.dependency_overrides[get_extraction_provider] = lambda: provider
    client = TestClient(app)
    source = client.post(
        "/sources",
        json={"source_type": "note", "name": f"failure-write-{uuid.uuid4()}"},
    ).json()
    _owned_source_ids.add(uuid.UUID(source["id"]))
    assert (
        client.put(
            f"/sources/{source['id']}/document/text", json={"text": "PostgreSQL"}
        ).status_code
        == 200
    )
    operation_id = uuid.uuid4()
    commits = 0

    def reject_failure_commit(_session: Session) -> None:
        nonlocal commits
        commits += 1
        if commits == 2:
            raise OperationalError("sanitized", {}, RuntimeError("secret"))

    event.listen(Session, "before_commit", reject_failure_commit)
    try:
        response = client.post(
            f"/sources/{source['id']}/memory-proposals",
            json={"operation_id": str(operation_id)},
        )
    finally:
        event.remove(Session, "before_commit", reject_failure_commit)
    assert response.status_code == 503
    assert response.headers["X-Second-Brain-Error-Code"] == "ambiguous_outcome"
    assert "secret" not in response.text
    reconciled = client.post(
        f"/sources/{source['id']}/memory-proposal-operations/{operation_id}/reconcile",
        json={},
    )
    assert reconciled.status_code == 200
    assert reconciled.json()["run_status"] == "pending"


def test_terminal_failure_ambiguous_commit_requires_reconciliation() -> None:
    class RequestFails(FakeProvider):
        def extract(
            self,
            instructions: str,
            chunks: list[ChunkSnapshot],
            max_proposals_per_chunk: int,
        ) -> ExtractionResult:
            self.calls += 1
            raise ProviderRequestError("hostile detail")

    provider = RequestFails()
    app = create_app()
    app.dependency_overrides[get_extraction_provider] = lambda: provider
    client = TestClient(app)
    source = client.post(
        "/sources",
        json={"source_type": "note", "name": f"ambiguous-commit-{uuid.uuid4()}"},
    ).json()
    _owned_source_ids.add(uuid.UUID(source["id"]))
    assert (
        client.put(
            f"/sources/{source['id']}/document/text", json={"text": "PostgreSQL"}
        ).status_code
        == 200
    )
    operation_id = uuid.uuid4()
    commits = 0

    def lose_commit_acknowledgement(_session: Session) -> None:
        nonlocal commits
        commits += 1
        if commits == 2:
            raise OperationalError("sanitized", {}, RuntimeError("secret"))

    event.listen(Session, "after_commit", lose_commit_acknowledgement)
    try:
        response = client.post(
            f"/sources/{source['id']}/memory-proposals",
            json={"operation_id": str(operation_id)},
        )
    finally:
        event.remove(Session, "after_commit", lose_commit_acknowledgement)
    assert response.status_code == 503
    assert response.headers["X-Second-Brain-Error-Code"] == "ambiguous_outcome"
    assert "secret" not in response.text
    reconciled = client.post(
        f"/sources/{source['id']}/memory-proposal-operations/{operation_id}/reconcile",
        json={},
    )
    assert reconciled.status_code == 200
    assert reconciled.json()["run_status"] == "failed"
    assert reconciled.json()["error_code"] == "provider_request_failed"


def test_reconciliation_uses_one_immutable_transaction_snapshot() -> None:
    class RequestFails(FakeProvider):
        def extract(
            self,
            instructions: str,
            chunks: list[ChunkSnapshot],
            max_proposals_per_chunk: int,
        ) -> ExtractionResult:
            self.calls += 1
            raise ProviderRequestError("test failure")

    active: list[FakeProvider] = [RequestFails()]
    app = create_app()
    app.dependency_overrides[get_extraction_provider] = lambda: active[0]
    client = TestClient(app)
    source = client.post(
        "/sources",
        json={"source_type": "note", "name": f"snapshot-{uuid.uuid4()}"},
    ).json()
    source_id = uuid.UUID(source["id"])
    _owned_source_ids.add(source_id)
    assert (
        client.put(
            f"/sources/{source_id}/document/text", json={"text": "PostgreSQL"}
        ).status_code
        == 200
    )
    first_operation = uuid.uuid4()
    assert (
        client.post(
            f"/sources/{source_id}/memory-proposals",
            json={"operation_id": str(first_operation)},
        ).status_code
        == 502
    )

    snapshot_read = threading.Event()
    release_snapshot = threading.Event()

    def pause_after_join(
        _conn: object,
        _cursor: object,
        statement: str,
        _parameters: object,
        _context: object,
        _executemany: bool,
    ) -> None:
        if (
            "memory_extraction_operations" in statement
            and "JOIN memory_extraction_runs" in statement
        ):
            snapshot_read.set()
            assert release_snapshot.wait(10)

    event.listen(get_engine(), "after_cursor_execute", pause_after_join)
    try:
        with ThreadPoolExecutor(max_workers=1) as executor:
            future = executor.submit(
                client.post,
                f"/sources/{source_id}/memory-proposal-operations/"
                f"{first_operation}/reconcile",
                json={},
            )
            assert snapshot_read.wait(10)
            active[0] = FakeProvider()
            retry = client.post(
                f"/sources/{source_id}/memory-proposals",
                json={"operation_id": str(uuid.uuid4())},
            )
            assert retry.status_code == 200
            assert retry.json()["attempt"] == 2
            release_snapshot.set()
            reconciled = future.result(timeout=10)
    finally:
        release_snapshot.set()
        event.remove(get_engine(), "after_cursor_execute", pause_after_join)
    assert reconciled.status_code == 200
    assert reconciled.json()["attempt"] == 1
    assert reconciled.json()["run_status"] == "failed"


@pytest.mark.parametrize(
    "mismatch",
    [
        "document",
        "source_document",
        "project",
        "provider",
        "model",
        "prompt_version",
        "input_hash",
        "attempt",
    ],
)
def test_inconsistent_operation_run_identity_is_not_projected(
    mismatch: str,
) -> None:
    provider = FakeProvider()
    provider_resolutions = 0

    def resolve_provider() -> FakeProvider:
        nonlocal provider_resolutions
        provider_resolutions += 1
        return provider

    app = create_app()
    app.dependency_overrides[get_extraction_provider] = resolve_provider
    client = TestClient(app)
    source = client.post(
        "/sources",
        json={"source_type": "note", "name": f"bad-binding-{uuid.uuid4()}"},
    ).json()
    source_id = uuid.UUID(source["id"])
    _owned_source_ids.add(source_id)
    assert (
        client.put(
            f"/sources/{source_id}/document/text", json={"text": "PostgreSQL"}
        ).status_code
        == 200
    )
    operation_id = uuid.uuid4()
    generated = client.post(
        f"/sources/{source_id}/memory-proposals",
        json={"operation_id": str(operation_id)},
    )
    assert generated.status_code == 200
    assert provider_resolutions == 1
    reconcile_url = (
        f"/sources/{source_id}/memory-proposal-operations/{operation_id}/reconcile"
    )
    positive = client.post(reconcile_url, json={})
    assert positive.status_code == 200
    assert positive.json()["run_status"] == "completed"

    other = client.post(
        "/sources",
        json={"source_type": "note", "name": f"other-binding-{uuid.uuid4()}"},
    ).json()
    other_source_id = uuid.UUID(other["id"])
    _owned_source_ids.add(other_source_id)
    assert (
        client.put(
            f"/sources/{other_source_id}/document/text",
            json={"text": "Independent test-owned document"},
        ).status_code
        == 200
    )

    run_id = uuid.UUID(generated.json()["id"])
    with Session(get_engine()) as session:
        operation = session.get(MemoryExtractionOperation, operation_id)
        run = session.get(MemoryExtractionRun, run_id)
        other_document = session.scalar(
            select(SourceDocument).where(SourceDocument.source_id == other_source_id)
        )
        assert operation is not None and run is not None and other_document is not None
        if mismatch == "document":
            operation.source_id = other_source_id
            operation.document_id = other_document.id
            reconcile_url = (
                f"/sources/{other_source_id}/memory-proposal-operations/"
                f"{operation_id}/reconcile"
            )
        elif mismatch == "source_document":
            third_source = Source(
                source_type="note", name=f"third-binding-{uuid.uuid4()}"
            )
            session.add(third_source)
            session.flush()
            _owned_source_ids.add(third_source.id)
            document = session.get(SourceDocument, operation.document_id)
            assert document is not None
            document.source_id = third_source.id
        elif mismatch == "project":
            project = Project(name=f"binding-project-{uuid.uuid4()}")
            session.add(project)
            session.flush()
            _owned_project_ids.add(project.id)
            run.project_id = project.id
        elif mismatch == "provider":
            operation.provider = "unrelated-provider"
        elif mismatch == "model":
            operation.model = "unrelated-model"
        elif mismatch == "prompt_version":
            operation.prompt_version = "unrelated-prompt"
        elif mismatch == "input_hash":
            operation.input_hash = "b" * 64
        else:
            operation.attempt += 1
        session.commit()

    def persisted_snapshot() -> tuple[object, ...]:
        with Session(get_engine()) as session:
            counts = tuple(
                session.scalar(select(func.count()).select_from(model))
                for model in (
                    Source,
                    SourceDocument,
                    Project,
                    MemoryExtractionRun,
                    MemoryExtractionOperation,
                    MemoryProposal,
                )
            )
            sources = tuple(
                session.execute(
                    select(Source.__table__)
                    .where(Source.id.in_(_owned_source_ids))
                    .order_by(Source.id)
                ).all()
            )
            documents = tuple(
                session.execute(
                    select(SourceDocument.__table__)
                    .where(SourceDocument.source_id.in_(_owned_source_ids))
                    .order_by(SourceDocument.id)
                ).all()
            )
            projects = tuple(
                session.execute(
                    select(Project.__table__)
                    .where(Project.id.in_(_owned_project_ids))
                    .order_by(Project.id)
                ).all()
            )
            runs = tuple(
                session.execute(
                    select(MemoryExtractionRun.__table__).where(
                        MemoryExtractionRun.id == run_id
                    )
                ).all()
            )
            operations = tuple(
                session.execute(
                    select(MemoryExtractionOperation.__table__).where(
                        MemoryExtractionOperation.id == operation_id
                    )
                ).all()
            )
            proposals = tuple(
                session.execute(
                    select(MemoryProposal.__table__)
                    .where(MemoryProposal.run_id == run_id)
                    .order_by(MemoryProposal.id)
                ).all()
            )
        return counts, sources, documents, projects, runs, operations, proposals

    before = persisted_snapshot()
    provider_resolutions = 0
    reconciled = client.post(reconcile_url, json={})
    assert reconciled.status_code == 409
    assert set(reconciled.json()) == {"detail"}
    assert provider_resolutions == 0
    assert provider.calls == 1
    after = persisted_snapshot()
    assert after == before


def test_concurrent_first_claim_binds_both_operation_identities() -> None:
    provider_entered = threading.Event()
    release_provider = threading.Event()

    class BlockingProvider(FakeProvider):
        def extract(
            self,
            instructions: str,
            chunks: list[ChunkSnapshot],
            max_proposals_per_chunk: int,
        ) -> ExtractionResult:
            provider_entered.set()
            assert release_provider.wait(10)
            return super().extract(instructions, chunks, max_proposals_per_chunk)

    provider = BlockingProvider()
    app = create_app()
    app.dependency_overrides[get_extraction_provider] = lambda: provider
    client = TestClient(app)
    source = client.post(
        "/sources",
        json={"source_type": "note", "name": f"first-claim-{uuid.uuid4()}"},
    ).json()
    source_id = uuid.UUID(source["id"])
    _owned_source_ids.add(source_id)
    assert (
        client.put(
            f"/sources/{source_id}/document/text", json={"text": "PostgreSQL"}
        ).status_code
        == 200
    )
    operations = (uuid.uuid4(), uuid.uuid4())
    first_reads = threading.Barrier(2)
    read_count = 0
    read_lock = threading.Lock()

    def align_initial_identity_reads(
        _conn: object,
        _cursor: object,
        statement: str,
        _parameters: object,
        _context: object,
        _executemany: bool,
    ) -> None:
        nonlocal read_count
        if (
            "FROM memory_extraction_runs" not in statement
            or "FOR UPDATE" not in statement
        ):
            return
        with read_lock:
            read_count += 1
            should_wait = read_count <= 2
        if should_wait:
            first_reads.wait(timeout=10)

    event.listen(get_engine(), "after_cursor_execute", align_initial_identity_reads)
    try:
        with ThreadPoolExecutor(max_workers=2) as executor:
            futures = {
                executor.submit(
                    client.post,
                    f"/sources/{source_id}/memory-proposals",
                    json={"operation_id": str(operation)},
                ): operation
                for operation in operations
            }
            assert provider_entered.wait(10)
            done, _ = wait(futures, timeout=10, return_when=FIRST_COMPLETED)
            assert len(done) == 1
            loser_future = next(iter(done))
            loser_operation = futures[loser_future]
            loser = loser_future.result()
            assert loser.status_code == 409
            assert loser.headers["X-Second-Brain-Error-Code"] == (
                "extraction_already_in_progress"
            )
            reconciled = client.post(
                f"/sources/{source_id}/memory-proposal-operations/"
                f"{loser_operation}/reconcile",
                json={},
            )
            assert reconciled.status_code == 200
            assert reconciled.json()["run_status"] == "pending"
            release_provider.set()
            winner = next(f for f in futures if f is not loser_future).result(
                timeout=10
            )
    finally:
        release_provider.set()
        event.remove(get_engine(), "after_cursor_execute", align_initial_identity_reads)
    assert winner.status_code == 200
    assert provider.calls == 1
    with Session(get_engine()) as session:
        bound = session.scalars(
            select(MemoryExtractionOperation).where(
                MemoryExtractionOperation.id.in_(operations)
            )
        ).all()
        assert len(bound) == 2
        assert len({row.run_id for row in bound}) == 1
