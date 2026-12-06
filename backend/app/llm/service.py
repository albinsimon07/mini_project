"""LLM access. The graph depends on the `LLMService` protocol, so tests can swap in a fake."""

from typing import Protocol, TypeVar

from google import genai
from google.genai import errors as genai_errors
from google.genai import types as genai_types
from pydantic import BaseModel

from app.core.config import Settings
from app.core.errors import LLMError, LLMNotConfiguredError
from app.llm import prompts
from app.llm.schemas import ClarityAssessment, SQLDraft

T = TypeVar("T", bound=BaseModel)

_NOT_CONFIGURED = (
    "The LLM is not configured. Set GEMINI_API_KEY in backend/.env "
    "and restart the server."
)


class LLMService(Protocol):
    def assess_clarity(
        self, *, conversation: list[dict], schema_text: str, dialect_label: str, must_decide: bool
    ) -> ClarityAssessment: ...

    def generate_sql(
        self, *, question: str, schema_text: str, dialect_label: str, previous_attempts: list[dict]
    ) -> SQLDraft: ...


class GeminiLLMService:
    """Google Gemini via the official google-genai SDK, with schema-validated structured outputs."""

    def __init__(self, settings: Settings):
        self._settings = settings
        self._client: genai.Client | None = None

    @property
    def client(self) -> genai.Client:
        if self._client is None:
            key = self._settings.gemini_api_key or None
            if not key:
                raise LLMNotConfiguredError(_NOT_CONFIGURED)
            self._client = genai.Client(api_key=key)
        return self._client

    def _call(self, *, system: str, schema: str, messages: list[dict], output: type[T]) -> T:
        # Gemini uses "model" where Anthropic/OpenAI use "assistant".
        contents = [
            genai_types.Content(
                role="model" if m["role"] == "assistant" else "user",
                parts=[genai_types.Part(text=m["content"])],
            )
            for m in messages
        ]
        try:
            response = self.client.models.generate_content(
                model=self._settings.llm_model,
                contents=contents,
                config=genai_types.GenerateContentConfig(
                    system_instruction=f"{system}\n\n{schema}",
                    max_output_tokens=self._settings.llm_max_tokens,
                    response_mime_type="application/json",
                    response_schema=output,
                ),
            )
        except genai_errors.ClientError as exc:
            # An invalid key comes back as 400 "API key not valid".
            if exc.code == 401 or "API key" in str(exc.message or ""):
                raise LLMNotConfiguredError(_NOT_CONFIGURED) from exc
            if exc.code == 403:
                raise LLMError(
                    f"The API key does not have access to model '{self._settings.llm_model}'."
                ) from exc
            if exc.code == 429:
                raise LLMError("The LLM is rate limited right now. Please try again shortly.") from exc
            raise LLMError(f"LLM request failed ({exc.code}): {exc.message}") from exc
        except genai_errors.APIError as exc:
            raise LLMError(f"LLM request failed ({exc.code}): {exc.message}") from exc
        except OSError as exc:
            raise LLMError("Could not reach the LLM API. Check your internet connection.") from exc

        candidate = response.candidates[0] if response.candidates else None
        finish = str(getattr(candidate, "finish_reason", "") or "")
        if candidate is None or "SAFETY" in finish or "PROHIBITED" in finish or "BLOCKLIST" in finish:
            raise LLMError("The model declined this request.")
        parsed = response.parsed
        if "MAX_TOKENS" in finish or parsed is None:
            raise LLMError("The model returned an incomplete answer. Please try again.")
        return parsed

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
