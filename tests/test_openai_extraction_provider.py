"""Mocked-SDK coverage for the real OpenAI extraction adapter."""

from types import SimpleNamespace
from typing import Any

import httpx
import pytest
from openai import (
    APIConnectionError,
    APIResponseValidationError,
    APIStatusError,
    APITimeoutError,
)
from pydantic import ValidationError

from app.extraction.canonical import validate_result
from app.extraction.openai_provider import OpenAIExtractionProvider
from app.extraction.provider import (
    ChunkExtraction,
    ChunkSnapshot,
    ExtractionResult,
    InvalidExtractionResponseError,
    MissingStructuredOutputError,
    ProviderAmbiguousOutcomeError,
    ProviderRequestError,
    ProviderTimeoutError,
    ProviderUnavailableError,
)


class _Responses:
    def __init__(self, outcome: object) -> None:
        self.outcome = outcome

    def parse(self, **_kwargs: object) -> object:
        if isinstance(self.outcome, BaseException):
            raise self.outcome
        return self.outcome


def _provider(
    monkeypatch: pytest.MonkeyPatch, outcome: object
) -> OpenAIExtractionProvider:
    def fake_openai(**_kwargs: object) -> object:
        return SimpleNamespace(responses=_Responses(outcome))

    monkeypatch.setattr("app.extraction.openai_provider.OpenAI", fake_openai)
    return OpenAIExtractionProvider(
        api_key="test-only",
        model="test-model",
        prompt_version="test-prompt",
        timeout_seconds=1,
        max_output_tokens=100,
    )


def _extract(provider: OpenAIExtractionProvider) -> ExtractionResult:
    return provider.extract(
        "test instruction",
        [
            ChunkSnapshot(
                chunk_index=0,
                content="evidence",
                content_hash="a" * 64,
                char_start=0,
                char_end=8,
                locator=None,
            )
        ],
        1,
    )


@pytest.mark.parametrize(
    ("sdk_error", "expected"),
    [
        (
            APITimeoutError(request=httpx.Request("POST", "https://example.invalid")),
            ProviderTimeoutError,
        ),
        (
            APIConnectionError(
                request=httpx.Request("POST", "https://example.invalid")
            ),
            ProviderUnavailableError,
        ),
        (
            APIStatusError(
                "request rejected",
                response=httpx.Response(
                    400,
                    request=httpx.Request("POST", "https://example.invalid"),
                ),
                body=None,
            ),
            ProviderRequestError,
        ),
        (
            APIStatusError(
                "server outcome unavailable",
                response=httpx.Response(
                    500,
                    request=httpx.Request("POST", "https://example.invalid"),
                ),
                body=None,
            ),
            ProviderUnavailableError,
        ),
        (
            APIStatusError(
                "request timeout outcome unavailable",
                response=httpx.Response(
                    408,
                    request=httpx.Request("POST", "https://example.invalid"),
                ),
                body=None,
            ),
            ProviderUnavailableError,
        ),
        (
            APIResponseValidationError(
                response=httpx.Response(
                    200,
                    request=httpx.Request("POST", "https://example.invalid"),
                ),
                body=None,
            ),
            InvalidExtractionResponseError,
        ),
        (RuntimeError("unknown secret-shaped failure"), ProviderAmbiguousOutcomeError),
    ],
)
def test_openai_adapter_maps_sdk_transport_and_request_failures(
    monkeypatch: pytest.MonkeyPatch,
    sdk_error: Exception,
    expected: type[Exception],
) -> None:
    with pytest.raises(expected):
        _extract(_provider(monkeypatch, sdk_error))


@pytest.mark.parametrize("output", [None, SimpleNamespace(refusal="declined")])
def test_openai_adapter_rejects_absent_or_refused_structured_output(
    monkeypatch: pytest.MonkeyPatch, output: object
) -> None:
    response = SimpleNamespace(output_parsed=None, output=output)
    with pytest.raises(MissingStructuredOutputError):
        _extract(_provider(monkeypatch, response))


def test_openai_adapter_maps_schema_parse_rejection(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    try:
        ExtractionResult.model_validate({"chunks": [{"chunk_index": "bad"}]})
    except ValidationError as exc:
        validation_error: Any = exc
    with pytest.raises(InvalidExtractionResponseError):
        _extract(_provider(monkeypatch, validation_error))


def test_openai_adapter_returns_valid_parsed_schema(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    parsed = ExtractionResult(chunks=[ChunkExtraction(chunk_index=0, proposals=[])])
    assert (
        _extract(_provider(monkeypatch, SimpleNamespace(output_parsed=parsed)))
        == parsed
    )


def test_openai_adapter_output_remains_subject_to_canonical_rejection(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    parsed = ExtractionResult(chunks=[ChunkExtraction(chunk_index=7, proposals=[])])
    actual = _extract(_provider(monkeypatch, SimpleNamespace(output_parsed=parsed)))
    chunk = ChunkSnapshot(
        chunk_index=0,
        content="evidence",
        content_hash="a" * 64,
        char_start=0,
        char_end=8,
        locator=None,
    )
    with pytest.raises(InvalidExtractionResponseError):
        validate_result(actual, [chunk], None, 1)
