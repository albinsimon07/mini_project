"""Application settings, loaded from environment variables or a `.env` file."""

from functools import lru_cache
from typing import Literal

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    app_name: str = "DBMS Query Convertor"
    cors_origins: list[str] = ["http://localhost:5173", "http://127.0.0.1:5173"]

    # --- LLM ---
    # The Anthropic SDK reads ANTHROPIC_API_KEY itself; it is declared here only so
    # it can live in the .env file. Leave it empty until you have a key.
    anthropic_api_key: str | None = None
    llm_model: str = "claude-opus-5-5"
    llm_effort: Literal["low", "medium", "high", "xhigh", "max"] = "medium"
    llm_max_tokens: int = 16000

    # --- Query behaviour ---
    max_result_rows: int = 500          # rows returned for a SELECT
    max_affected_rows: int = 50         # a write touching more rows is rolled back
    max_clarification_rounds: int = 3   # after this, proceed with stated assumptions
    max_sql_attempts: int = 3           # generate -> validate/execute -> repair loop
    allow_writes: bool = True           # INSERT / targeted UPDATE / DELETE (always confirmed first)


@lru_cache
def get_settings() -> Settings:
    return Settings()
