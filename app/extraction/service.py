"""Attempt-fenced extraction and exact read-only reconciliation."""

import uuid
from dataclasses import dataclass
from datetime import UTC, datetime

from sqlalchemy import delete, func, select, text
from sqlalchemy.exc import IntegrityError, SQLAlchemyError
from sqlalchemy.orm import Session

from app.extraction.canonical import ValidatedProposal, canonical_input, validate_result
from app.extraction.provider import (
    ChunkSnapshot,
    ExtractionErrorCode,
    ExtractionProvider,
    InvalidExtractionResponseError,
    MissingStructuredOutputError,
    ProviderAmbiguousOutcomeError,
    ProviderRequestError,
    ProviderTimeoutError,
    ProviderUnavailableError,
)
from app.models import (
    MemoryExtractionOperation,
    MemoryExtractionRun,
    MemoryProposal,
    Project,
    SourceChunk,
    SourceDocument,
)
from app.repositories import sources as source_repository
from app.sources.scope import LEGACY_ONLY, AuthoritativeScope, SourceScopeMode


class ExtractionHTTPError(Exception):
    def __init__(self, status: int, detail: str, code: ExtractionErrorCode) -> None:
        self.status, self.detail, self.code = status, detail, code


@dataclass(frozen=True)
class GenerationResult:
    run: MemoryExtractionRun
    operation_id: uuid.UUID
    proposal_count: int
    generation_status: str


@dataclass(frozen=True)
class ReconciliationResult:
    operation_id: uuid.UUID
    run_id: uuid.UUID
    document_id: uuid.UUID
    project_id: uuid.UUID | None
    provider: str
    model: str
    prompt_version: str
    input_hash: str
    attempt: int
    run_status: str
    error_code: str | None
    started_at: datetime
    completed_at: datetime | None


def _scope_fields(
    scope: AuthoritativeScope | SourceScopeMode,
) -> tuple[str, uuid.UUID | None]:
    if scope is LEGACY_ONLY:
        return "legacy", None
    return ("unassigned", None) if scope is None else ("project", scope)


def _fail_run(
    session: Session, run_id: uuid.UUID, attempt: int, code: ExtractionErrorCode
) -> bool:
    try:
        run = session.scalar(
            select(MemoryExtractionRun)
            .where(MemoryExtractionRun.id == run_id)
            .with_for_update()
        )
        if run is not None and run.run_status == "pending" and run.attempt == attempt:
            run.run_status, run.error_code, run.completed_at = (
                "failed",
                code.value,
                datetime.now(UTC),
            )
            session.commit()
            return True
        else:
            session.rollback()
            return False
    except SQLAlchemyError:
        try:
            session.rollback()
        except SQLAlchemyError:
            session.close()
        return False


def _record_terminal_failure(
    session: Session, run_id: uuid.UUID, attempt: int, code: ExtractionErrorCode
) -> None:
    if not _fail_run(session, run_id, attempt, code):
        raise ExtractionHTTPError(
            503,
            "extraction outcome is ambiguous",
            ExtractionErrorCode.AMBIGUOUS_OUTCOME,
        )


def _operation(
    operation_id: uuid.UUID,
    run: MemoryExtractionRun,
    source_id: uuid.UUID,
    scope: AuthoritativeScope | SourceScopeMode,
) -> MemoryExtractionOperation:
    scope_kind, project_id = _scope_fields(scope)
    return MemoryExtractionOperation(
        id=operation_id,
        run_id=run.id,
        attempt=run.attempt,
        source_id=source_id,
        document_id=run.document_id,
        scope_kind=scope_kind,
        project_id=project_id,
        provider=run.provider,
        model=run.model,
        prompt_version=run.prompt_version,
        input_hash=run.input_hash,
    )


def generate(
    session: Session,
    *,
    operation_id: uuid.UUID,
    source_id: uuid.UUID,
    project_id: uuid.UUID | None,
    source_scope: AuthoritativeScope | SourceScopeMode = LEGACY_ONLY,
    chunk_start: int,
    chunk_limit: int,
    maximum: int,
    provider: ExtractionProvider | None,
) -> GenerationResult:
    if provider is None:
        raise ExtractionHTTPError(
            503,
            "extraction provider unavailable",
            ExtractionErrorCode.PROVIDER_NOT_CONFIGURED,
        )
    try:
        if session.get(MemoryExtractionOperation, operation_id) is not None:
            raise ExtractionHTTPError(
                409,
                "extraction operation already exists",
                ExtractionErrorCode.AMBIGUOUS_OUTCOME,
            )
        if source_repository.get_source(session, source_id, source_scope) is None:
            raise ExtractionHTTPError(
                404, "source not found", ExtractionErrorCode.AMBIGUOUS_OUTCOME
            )
        document = session.scalar(
            select(SourceDocument).where(SourceDocument.source_id == source_id)
        )
        if document is None:
            raise ExtractionHTTPError(
                404, "document not found", ExtractionErrorCode.AMBIGUOUS_OUTCOME
            )
        if project_id is not None and session.get(Project, project_id) is None:
            raise ExtractionHTTPError(
                404, "project not found", ExtractionErrorCode.AMBIGUOUS_OUTCOME
            )
        rows = session.scalars(
            select(SourceChunk)
            .where(
                SourceChunk.document_id == document.id,
                SourceChunk.chunk_index >= chunk_start,
            )
            .order_by(SourceChunk.chunk_index, SourceChunk.id)
            .limit(chunk_limit)
        ).all()
        if not rows:
            raise ExtractionHTTPError(
                422,
                "no chunks selected",
                ExtractionErrorCode.CANONICAL_VALIDATION_REJECTED,
            )
        chunks = [
            ChunkSnapshot(
                chunk_index=r.chunk_index,
                content=r.content,
                content_hash=r.content_hash,
                char_start=r.char_start,
                char_end=r.char_end,
                locator=r.locator,
            )
            for r in rows
        ]
        try:
            _, input_hash, chunks = canonical_input(
                provider=provider.name,
                model=provider.model,
                prompt_version=provider.prompt_version,
                project_id=project_id,
                max_proposals_per_chunk=maximum,
                chunks=chunks,
            )
        except ValueError:
            raise ExtractionHTTPError(
                422,
                "extraction input too large",
                ExtractionErrorCode.CANONICAL_VALIDATION_REJECTED,
            ) from None
        identity = (
            MemoryExtractionRun.document_id == document.id,
            MemoryExtractionRun.provider == provider.name,
            MemoryExtractionRun.model == provider.model,
            MemoryExtractionRun.prompt_version == provider.prompt_version,
            MemoryExtractionRun.input_hash == input_hash,
        )
        run = session.scalar(
            select(MemoryExtractionRun).where(*identity).with_for_update()
        )
        if run and run.run_status == "completed":
            session.add(_operation(operation_id, run, source_id, source_scope))
            count = (
                session.scalar(
                    select(func.count())
                    .select_from(MemoryProposal)
                    .where(MemoryProposal.run_id == run.id)
                )
                or 0
            )
            session.commit()
            session.refresh(run)
            return GenerationResult(run, operation_id, count, "unchanged")
        if run and run.run_status == "pending":
            session.add(_operation(operation_id, run, source_id, source_scope))
            session.commit()
            raise ExtractionHTTPError(
                409,
                "extraction already in progress",
                ExtractionErrorCode.EXTRACTION_ALREADY_IN_PROGRESS,
            )
        status = "retried" if run else "created"
        now = datetime.now(UTC)
        if run:
            run.attempt += 1
            run.run_status = "pending"
            run.error_code = None
            run.started_at = now
            run.completed_at = None
        else:
            run = MemoryExtractionRun(
                document_id=document.id,
                project_id=project_id,
                provider=provider.name,
                model=provider.model,
                prompt_version=provider.prompt_version,
                input_hash=input_hash,
                attempt=1,
                run_status="pending",
                started_at=now,
            )
            session.add(run)
            session.flush()
        session.add(_operation(operation_id, run, source_id, source_scope))
        session.commit()
        session.refresh(run)
        run_id, attempt = run.id, run.attempt
    except ExtractionHTTPError:
        raise
    except IntegrityError:
        session.rollback()
        try:
            run = session.scalar(
                select(MemoryExtractionRun).where(*identity).with_for_update()
            )
            if run is None or run.run_status != "pending":
                session.rollback()
                raise ExtractionHTTPError(
                    409,
                    "extraction outcome is ambiguous",
                    ExtractionErrorCode.AMBIGUOUS_OUTCOME,
                )
            if session.get(MemoryExtractionOperation, operation_id) is not None:
                session.rollback()
                raise ExtractionHTTPError(
                    409,
                    "extraction operation already exists",
                    ExtractionErrorCode.AMBIGUOUS_OUTCOME,
                )
            session.add(_operation(operation_id, run, source_id, source_scope))
            session.commit()
        except ExtractionHTTPError:
            raise
        except SQLAlchemyError:
            session.rollback()
            raise ExtractionHTTPError(
                503,
                "extraction outcome is ambiguous",
                ExtractionErrorCode.AMBIGUOUS_OUTCOME,
            ) from None
        raise ExtractionHTTPError(
            409,
            "extraction already in progress",
            ExtractionErrorCode.EXTRACTION_ALREADY_IN_PROGRESS,
        ) from None
    except SQLAlchemyError:
        session.rollback()
        raise ExtractionHTTPError(
            503, "database unavailable", ExtractionErrorCode.DATABASE_UNAVAILABLE
        ) from None
    try:
        result = provider.extract(
            "Produce only evidence-supported proposed Memories.", chunks, maximum
        )
    except ProviderTimeoutError:
        raise ExtractionHTTPError(
            504, "extraction provider timed out", ExtractionErrorCode.PROVIDER_TIMEOUT
        ) from None
    except ProviderUnavailableError:
        raise ExtractionHTTPError(
            503,
            "extraction provider unavailable",
            ExtractionErrorCode.PROVIDER_UNAVAILABLE,
        ) from None
    except ProviderAmbiguousOutcomeError:
        raise ExtractionHTTPError(
            503,
            "extraction outcome is ambiguous",
            ExtractionErrorCode.AMBIGUOUS_OUTCOME,
        ) from None
    except ProviderRequestError:
        _record_terminal_failure(
            session, run_id, attempt, ExtractionErrorCode.PROVIDER_REQUEST_FAILED
        )
        raise ExtractionHTTPError(
            502,
            "extraction provider failed",
            ExtractionErrorCode.PROVIDER_REQUEST_FAILED,
        ) from None
    except MissingStructuredOutputError:
        _record_terminal_failure(
            session, run_id, attempt, ExtractionErrorCode.MISSING_STRUCTURED_OUTPUT
        )
        raise ExtractionHTTPError(
            502,
            "invalid extraction response",
            ExtractionErrorCode.MISSING_STRUCTURED_OUTPUT,
        ) from None
    except InvalidExtractionResponseError:
        _record_terminal_failure(
            session, run_id, attempt, ExtractionErrorCode.SCHEMA_VALIDATION_REJECTED
        )
        raise ExtractionHTTPError(
            502,
            "invalid extraction response",
            ExtractionErrorCode.SCHEMA_VALIDATION_REJECTED,
        ) from None
    except Exception:
        raise ExtractionHTTPError(
            503,
            "extraction outcome is ambiguous",
            ExtractionErrorCode.AMBIGUOUS_OUTCOME,
        ) from None
    try:
        proposals = validate_result(result, chunks, project_id, maximum)
    except (InvalidExtractionResponseError, ValueError):
        _record_terminal_failure(
            session, run_id, attempt, ExtractionErrorCode.CANONICAL_VALIDATION_REJECTED
        )
        raise ExtractionHTTPError(
            502,
            "invalid extraction response",
            ExtractionErrorCode.CANONICAL_VALIDATION_REJECTED,
        ) from None
    try:
        locked = session.scalar(
            select(MemoryExtractionRun)
            .where(MemoryExtractionRun.id == run_id)
            .with_for_update()
        )
        if (
            locked is None
            or locked.run_status != "pending"
            or locked.attempt != attempt
        ):
            session.rollback()
            raise ExtractionHTTPError(
                409,
                "extraction outcome is ambiguous",
                ExtractionErrorCode.AMBIGUOUS_OUTCOME,
            )
        session.execute(delete(MemoryProposal).where(MemoryProposal.run_id == run_id))
        chunk_ids = {r.chunk_index: r.id for r in rows}
        for p in proposals:
            session.add(
                _proposal(run_id, project_id, chunk_ids[p.chunk.chunk_index], p)
            )
        locked.run_status, locked.error_code, locked.completed_at = (
            "completed",
            None,
            datetime.now(UTC),
        )
        session.commit()
        session.refresh(locked)
        return GenerationResult(locked, operation_id, len(proposals), status)
    except ExtractionHTTPError:
        raise
    except SQLAlchemyError:
        session.rollback()
        raise ExtractionHTTPError(
            503,
            "extraction outcome is ambiguous",
            ExtractionErrorCode.AMBIGUOUS_OUTCOME,
        ) from None


def reconcile(
    session: Session,
    *,
    source_id: uuid.UUID,
    operation_id: uuid.UUID,
    source_scope: AuthoritativeScope | SourceScopeMode,
    expected: dict[str, object | None],
) -> ReconciliationResult:
    try:
        session.execute(
            text("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY")
        )
        if source_repository.get_source(session, source_id, source_scope) is None:
            raise ExtractionHTTPError(
                404,
                "extraction operation not found",
                ExtractionErrorCode.AMBIGUOUS_OUTCOME,
            )
        scope_kind, project_id = _scope_fields(source_scope)
        row = (
            session.execute(
                select(
                    MemoryExtractionOperation.id.label("operation_id"),
                    MemoryExtractionRun.id.label("run_id"),
                    MemoryExtractionOperation.document_id,
                    MemoryExtractionOperation.project_id,
                    MemoryExtractionOperation.provider,
                    MemoryExtractionOperation.model,
                    MemoryExtractionOperation.prompt_version,
                    MemoryExtractionOperation.input_hash,
                    MemoryExtractionOperation.attempt,
                    MemoryExtractionRun.run_status,
                    MemoryExtractionRun.error_code,
                    MemoryExtractionRun.started_at,
                    MemoryExtractionRun.completed_at,
                )
                .join(
                    MemoryExtractionRun,
                    MemoryExtractionRun.id == MemoryExtractionOperation.run_id,
                )
                .join(
                    SourceDocument,
                    SourceDocument.id == MemoryExtractionOperation.document_id,
                )
                .where(
                    MemoryExtractionOperation.id == operation_id,
                    MemoryExtractionOperation.source_id == source_id,
                    MemoryExtractionOperation.scope_kind == scope_kind,
                    MemoryExtractionOperation.project_id.is_not_distinct_from(
                        project_id
                    ),
                    SourceDocument.source_id == MemoryExtractionOperation.source_id,
                    MemoryExtractionRun.document_id
                    == MemoryExtractionOperation.document_id,
                    MemoryExtractionRun.project_id.is_not_distinct_from(
                        MemoryExtractionOperation.project_id
                    ),
                    MemoryExtractionRun.provider == MemoryExtractionOperation.provider,
                    MemoryExtractionRun.model == MemoryExtractionOperation.model,
                    MemoryExtractionRun.prompt_version
                    == MemoryExtractionOperation.prompt_version,
                    MemoryExtractionRun.input_hash
                    == MemoryExtractionOperation.input_hash,
                    MemoryExtractionRun.attempt == MemoryExtractionOperation.attempt,
                )
            )
            .mappings()
            .one_or_none()
        )
        if row is None:
            authorized_operation_exists = session.scalar(
                select(MemoryExtractionOperation.id).where(
                    MemoryExtractionOperation.id == operation_id,
                    MemoryExtractionOperation.source_id == source_id,
                    MemoryExtractionOperation.scope_kind == scope_kind,
                    MemoryExtractionOperation.project_id.is_not_distinct_from(
                        project_id
                    ),
                )
            )
            if authorized_operation_exists is not None:
                raise ExtractionHTTPError(
                    409,
                    "extraction outcome is ambiguous",
                    ExtractionErrorCode.AMBIGUOUS_OUTCOME,
                )
            raise ExtractionHTTPError(
                404,
                "extraction operation not found",
                ExtractionErrorCode.AMBIGUOUS_OUTCOME,
            )
        actual = {
            "run_id": row["run_id"],
            "document_id": row["document_id"],
            "provider": row["provider"],
            "model": row["model"],
            "prompt_version": row["prompt_version"],
            "input_hash": row["input_hash"],
        }
        if any(v is not None and actual[k] != v for k, v in expected.items()):
            raise ExtractionHTTPError(
                404,
                "extraction operation not found",
                ExtractionErrorCode.AMBIGUOUS_OUTCOME,
            )
        result = ReconciliationResult(**row)
        session.rollback()
        return result
    except ExtractionHTTPError:
        session.rollback()
        raise
    except SQLAlchemyError:
        session.rollback()
        raise ExtractionHTTPError(
            503, "database unavailable", ExtractionErrorCode.DATABASE_UNAVAILABLE
        ) from None


def _proposal(
    run_id: uuid.UUID,
    project_id: uuid.UUID | None,
    chunk_id: uuid.UUID,
    p: ValidatedProposal,
) -> MemoryProposal:
    return MemoryProposal(
        run_id=run_id,
        source_chunk_id=chunk_id,
        source_chunk_hash=p.chunk.content_hash,
        project_id=project_id,
        proposal_index=p.proposal_index,
        title=p.title,
        summary=p.summary,
        content=p.content,
        memory_type=p.memory_type,
        importance=p.importance,
        confidence=p.confidence,
        evidence_text=p.evidence_text,
        evidence_char_start=p.evidence_char_start,
        evidence_char_end=p.evidence_char_end,
        source_locator=p.chunk.locator,
        proposal_hash=p.proposal_hash,
        review_status="pending",
    )
