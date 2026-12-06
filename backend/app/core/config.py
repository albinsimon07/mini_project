"""Application settings, loaded from environment variables or a `.env` file."""

from functools import lru_cache
from typing import Literal

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    app_name: str = "DBMS Query Convertor"
    cors_origins: list[str] = ["http://localhost:5173", "http://127.0.0.1:5173"]

    # --- LLM ---
    # Google Gemini API key (GEMINI_API_KEY in .env). Get one at https://aistudio.google.com/apikey
    gemini_api_key: str | None = None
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


@lru_cache
def get_settings() -> Settings:
    return Settings()
