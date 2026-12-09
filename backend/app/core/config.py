"""Application settings, loaded from environment variables or a `.env` file."""

from functools import lru_cache
from typing import Literal

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    app_name: str = "DBMS Query Convertor"
    cors_origins: list[str] = ["http://localhost:5173", "http://127.0.0.1:5173"]

    # --- LLM ---
    # Google Gemini API keys. Get one at https://aistudio.google.com/apikey
    # Several keys can be set (GEMINI_API_KEY, GEMINI_API_KEY1..3, or a comma-separated
    # GEMINI_API_KEYS); when one is rate limited, the next one is used.
    gemini_api_key: str | None = None
    gemini_api_key1: str | None = None
    gemini_api_key2: str | None = None
    gemini_api_key3: str | None = None
    gemini_api_keys: str | None = None
    llm_key_cooldown_seconds: int = 60  # how long a rate-limited key is skipped
    llm_model: str = "gemini-3.5-flash-lite"
    llm_effort: Literal["low", "medium", "high", "xhigh", "max"] = "medium"
    llm_max_tokens: int = 16000

    # --- Query behaviour ---
    max_result_rows: int = 500          # rows returned for a SELECT
    max_affected_rows: int = 50         # a write touching more rows is rolled back
    max_clarification_rounds: int = 3   # after this, proceed with stated assumptions
    max_sql_attempts: int = 3           # generate -> validate/execute -> repair loop
    allow_writes: bool = True           # INSERT / targeted UPDATE / DELETE (always confirmed first)

    # --- Connection security ---
    # Connections (and the passwords inside them) live only in memory and are never
    # written to disk. An unused connection is dropped after this many minutes.
    connection_idle_minutes: int = 30

    @property
    def gemini_keys(self) -> list[str]:
        """All configured Gemini keys, in order, blanks and duplicates removed."""
        candidates = [
            self.gemini_api_key,
            self.gemini_api_key1,
            self.gemini_api_key2,
            self.gemini_api_key3,
            *(self.gemini_api_keys or "").split(","),
        ]
        keys: list[str] = []
        for key in candidates:
            key = (key or "").strip()
            if key and key not in keys:
                keys.append(key)
        return keys


@lru_cache
def get_settings() -> Settings:
    return Settings()
