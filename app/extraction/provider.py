"""Typed extraction provider contract and untrusted output models."""

from enum import StrEnum
from typing import Literal, Protocol

from pydantic import BaseModel, ConfigDict

MemoryType = Literal[
    "working",
    "episodic",
    "semantic",
    "decision",
    "procedural",
    "preference",
    "temporary",
]


class ChunkSnapshot(BaseModel):
    model_config = ConfigDict(frozen=True)
    chunk_index: int
    content: str
    content_hash: str
    char_start: int
    char_end: int
    locator: str | None


class ExtractedProposal(BaseModel):
    model_config = ConfigDict(extra="forbid")
    title: str | None
    summary: str | None
    content: str
    memory_type: MemoryType
    importance: float
    confidence: float
    evidence_text: str
    evidence_start: int
    evidence_end: int


class ChunkExtraction(BaseModel):
    model_config = ConfigDict(extra="forbid")
    chunk_index: int
    proposals: list[ExtractedProposal]


class ExtractionResult(BaseModel):
    model_config = ConfigDict(extra="forbid")
    chunks: list[ChunkExtraction]


class ExtractionProvider(Protocol):
    @property
    def name(self) -> str: ...
    @property
    def model(self) -> str: ...
    @property
    def prompt_version(self) -> str: ...
    def extract(
        self,
        instructions: str,
        chunks: list[ChunkSnapshot],
        max_proposals_per_chunk: int,
    ) -> ExtractionResult: ...


class ProviderUnavailableError(Exception):
    pass


class ProviderTimeoutError(Exception):
    pass


class ProviderRequestError(Exception):
    pass


class ProviderAmbiguousOutcomeError(Exception):
    pass


class MissingStructuredOutputError(Exception):
    pass


class InvalidExtractionResponseError(Exception):
    pass


class ExtractionErrorCode(StrEnum):
    PROVIDER_NOT_CONFIGURED = "provider_not_configured"
    PROVIDER_NOT_VERIFIED = "provider_not_verified"
    PROVIDER_TIMEOUT = "provider_timeout"
    PROVIDER_UNAVAILABLE = "provider_unavailable"
    PROVIDER_REQUEST_FAILED = "provider_request_failed"
    MISSING_STRUCTURED_OUTPUT = "missing_structured_output"
    SCHEMA_VALIDATION_REJECTED = "schema_validation_rejected"
    CANONICAL_VALIDATION_REJECTED = "canonical_validation_rejected"
    EXTRACTION_ALREADY_IN_PROGRESS = "extraction_already_in_progress"
    DATABASE_UNAVAILABLE = "database_unavailable"
    AMBIGUOUS_OUTCOME = "ambiguous_outcome"
