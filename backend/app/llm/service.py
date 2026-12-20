"""LLM access. The graph depends on the `LLMService` protocol, so tests can swap in a fake."""

import logging
import threading
import time
from typing import Protocol, TypeVar

from google import genai
from google.genai import errors as genai_errors
from google.genai import types as genai_types
from pydantic import BaseModel

from app.core.config import Settings
from app.core.errors import LLMError, LLMNotConfiguredError
from app.llm import prompts
from app.llm.schemas import ClarityAssessment, ResultSummary, SQLDraft

T = TypeVar("T", bound=BaseModel)

log = logging.getLogger(__name__)

_NOT_CONFIGURED = (
    "The LLM is not configured. Set GEMINI_API_KEY (or GEMINI_API_KEY1..3) in backend/.env "
    "and restart the server."
)


class LLMService(Protocol):
    def assess_clarity(
        self, *, conversation: list[dict], schema_text: str, dialect_label: str, must_decide: bool
    ) -> ClarityAssessment: ...

    def generate_sql(
        self, *, question: str, schema_text: str, dialect_label: str, previous_attempts: list[dict]
    ) -> SQLDraft: ...

    def summarize_result(self, *, question: str, sql: str, result: dict) -> ResultSummary: ...


class _KeyFailed(Exception):
    """Internal: this key could not serve the request; another key may."""

    def __init__(self, error: Exception, cooldown: bool):
        super().__init__(str(error))
        self.error = error
        self.cooldown = cooldown


class GeminiLLMService:
    """Google Gemini via the official google-genai SDK, with schema-validated structured outputs.

    Several API keys can be configured. Calls start on the current key; when a key is
    rate limited (429) it is put on cooldown and the next key is tried, so a request only
    fails when every key is exhausted.
    """

    def __init__(self, settings: Settings):
        self._settings = settings
        self._keys = settings.gemini_keys
        self._clients: dict[int, genai.Client] = {}
        self._cooldown_until: dict[int, float] = {}
        self._current = 0
        self._lock = threading.Lock()

    def _client(self, index: int) -> genai.Client:
        with self._lock:
            if index not in self._clients:
                self._clients[index] = genai.Client(api_key=self._keys[index])
            return self._clients[index]

    def _key_order(self) -> list[int]:
        """Keys to try: current one first, keys on cooldown last."""
        n = len(self._keys)
        with self._lock:
            order = [(self._current + i) % n for i in range(n)]
            now = time.monotonic()
        ready = [i for i in order if self._cooldown_until.get(i, 0) <= now]
        cooling = [i for i in order if i not in ready]
        return ready + cooling

    def _call(self, *, system: str, schema: str, messages: list[dict], output: type[T]) -> T:
        if not self._keys:
            raise LLMNotConfiguredError(_NOT_CONFIGURED)

        # Gemini uses "model" where Anthropic/OpenAI use "assistant".
        contents = [
            genai_types.Content(
                role="model" if m["role"] == "assistant" else "user",
                parts=[genai_types.Part(text=m["content"])],
            )
            for m in messages
        ]
        config = genai_types.GenerateContentConfig(
            system_instruction=f"{system}\n\n{schema}" if schema else system,
            max_output_tokens=self._settings.llm_max_tokens,
            response_mime_type="application/json",
            response_schema=output,
        )

        failures: list[Exception] = []
        for index in self._key_order():
            try:
                response = self._generate(index, contents, config)
            except _KeyFailed as failed:
                failures.append(failed.error)
                if failed.cooldown:
                    with self._lock:
                        self._cooldown_until[index] = (
                            time.monotonic() + self._settings.llm_key_cooldown_seconds
                        )
                log.warning(
                    "Gemini key #%d failed (%s); trying next key.", index + 1, failed.error
                )
                continue
            with self._lock:
                self._current = index  # stick with the key that works
            return self._parse(response)

        raise self._final_error(failures)

    def _generate(self, index: int, contents, config):
        try:
            return self._client(index).models.generate_content(
                model=self._settings.llm_model, contents=contents, config=config
            )
        except genai_errors.ClientError as exc:
            if exc.code == 429:
                raise _KeyFailed(
                    LLMError("The LLM is rate limited right now. Please try again shortly."),
                    cooldown=True,
                ) from exc
            # An invalid key comes back as 400 "API key not valid".
            if exc.code == 401 or "API key" in str(exc.message or ""):
                raise _KeyFailed(LLMNotConfiguredError(_NOT_CONFIGURED), cooldown=True) from exc
            if exc.code == 403:
                raise _KeyFailed(
                    LLMError(
                        f"The API key does not have access to model '{self._settings.llm_model}'."
                    ),
                    cooldown=True,
                ) from exc
            # Any other 4xx is a problem with the request itself; another key won't help.
            raise LLMError(f"LLM request failed ({exc.code}): {exc.message}") from exc
        except genai_errors.APIError as exc:
            # 5xx (e.g. 503 overloaded): worth retrying on the next key.
            raise _KeyFailed(
                LLMError(f"LLM request failed ({exc.code}): {exc.message}"), cooldown=False
            ) from exc
        except OSError as exc:
            raise LLMError("Could not reach the LLM API. Check your internet connection.") from exc

    @staticmethod
    def _final_error(failures: list[Exception]) -> Exception:
        """Every key failed: report the most useful reason."""
        for exc in failures:
            if isinstance(exc, LLMError) and "rate limited" in exc.message:
                return LLMError(
                    "All configured API keys are rate limited right now. Please try again shortly."
                )
        return failures[-1]

    @staticmethod
    def _parse(response):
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

    def summarize_result(self, *, question: str, sql: str, result: dict) -> ResultSummary:
        return self._call(
            system=prompts.SUMMARY_SYSTEM,
            schema="",
            messages=[{"role": "user", "content": prompts.summary_request(question, sql, result)}],
            output=ResultSummary,
        )
