"""LLM access. The graph depends on the `LLMService` protocol, so tests can swap in a fake."""

from typing import Protocol, TypeVar

import anthropic
from pydantic import BaseModel

from app.core.config import Settings
from app.core.errors import LLMError, LLMNotConfiguredError
from app.llm import prompts
from app.llm.schemas import ClarityAssessment, SQLDraft

T = TypeVar("T", bound=BaseModel)

_NOT_CONFIGURED = (
    "The LLM is not configured. Set ANTHROPIC_API_KEY in backend/.env "
    "(or run `ant auth login`) and restart the server."
)


class LLMService(Protocol):
    def assess_clarity(
        self, *, conversation: list[dict], schema_text: str, dialect_label: str, must_decide: bool
    ) -> ClarityAssessment: ...

    def generate_sql(
        self, *, question: str, schema_text: str, dialect_label: str, previous_attempts: list[dict]
    ) -> SQLDraft: ...


class AnthropicLLMService:
    """Claude via the official Anthropic SDK, with schema-validated structured outputs."""

    def __init__(self, settings: Settings):
        self._settings = settings
        self._client: anthropic.Anthropic | None = None

    @property
    def client(self) -> anthropic.Anthropic:
        if self._client is None:
            # With no explicit key the SDK uses ANTHROPIC_API_KEY or an `ant auth login` profile.
            key = self._settings.anthropic_api_key or None
            self._client = anthropic.Anthropic(api_key=key) if key else anthropic.Anthropic()
        return self._client

    def _call(self, *, system: str, schema: str, messages: list[dict], output: type[T]) -> T:
        try:
            response = self.client.messages.parse(
                model=self._settings.llm_model,
                max_tokens=self._settings.llm_max_tokens,
                system=[
                    {"type": "text", "text": system},
                    # The schema is identical across a session's calls, so cache it.
                    {"type": "text", "text": schema, "cache_control": {"type": "ephemeral"}},
                ],
                messages=messages,
                output_format=output,
                output_config={"effort": self._settings.llm_effort},
            )
        except (anthropic.CredentialsError, anthropic.AuthenticationError) as exc:
            raise LLMNotConfiguredError(_NOT_CONFIGURED) from exc
        except TypeError as exc:
            # The SDK raises TypeError when it finds no credentials at all.
            if "authentication method" in str(exc):
                raise LLMNotConfiguredError(_NOT_CONFIGURED) from exc
            raise
        except anthropic.PermissionDeniedError as exc:
            raise LLMError(f"The API key does not have access to model '{self._settings.llm_model}'.") from exc
        except anthropic.RateLimitError as exc:
            raise LLMError("The LLM is rate limited right now. Please try again shortly.") from exc
        except anthropic.APIStatusError as exc:
            raise LLMError(f"LLM request failed ({exc.status_code}): {exc.message}") from exc
        except anthropic.APIConnectionError as exc:
            raise LLMError("Could not reach the LLM API. Check your internet connection.") from exc

        if response.stop_reason == "refusal":
            raise LLMError("The model declined this request.")
        if response.stop_reason == "max_tokens" or response.parsed_output is None:
            raise LLMError("The model returned an incomplete answer. Please try again.")
        return response.parsed_output

    def assess_clarity(
        self, *, conversation: list[dict], schema_text: str, dialect_label: str, must_decide: bool
    ) -> ClarityAssessment:
        messages = list(conversation)
        if must_decide:
            messages.append(
                {
                    "role": "user",
                    "content": "(System note: the clarification limit has been reached. Do not ask "
                    "more questions; choose the most reasonable interpretation and list it in assumptions.)",
                }
            )
        return self._call(
            system=prompts.CLARITY_SYSTEM,
            schema=prompts.schema_block(dialect_label, schema_text),
            messages=messages,
            output=ClarityAssessment,
        )

    def generate_sql(
        self, *, question: str, schema_text: str, dialect_label: str, previous_attempts: list[dict]
    ) -> SQLDraft:
        content = f"Dialect: {dialect_label}\nRequest: {question}"
        for i, attempt in enumerate(previous_attempts, 1):
            content += f"\n\nPrevious attempt {i}:\n{attempt['sql']}\nIt failed with: {attempt['error']}"
        return self._call(
            system=prompts.SQL_SYSTEM,
            schema=prompts.schema_block(dialect_label, schema_text),
            messages=[{"role": "user", "content": content}],
            output=SQLDraft,
        )
