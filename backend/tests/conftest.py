import runpy
import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.core.config import Settings
from app.llm.schemas import ClarityAssessment, ResultSummary, SQLDraft
from app.main import create_app

BACKEND = Path(__file__).resolve().parent.parent


@pytest.fixture
def sample_db(tmp_path, monkeypatch) -> str:
    db = tmp_path / "shop.db"
    monkeypatch.setattr(sys, "argv", ["create_sample_db.py", str(db)])
    runpy.run_path(str(BACKEND / "scripts" / "create_sample_db.py"), run_name="__main__")
    return f"sqlite:///{db.as_posix()}"


class FakeLLM:
    """Scripted stand-in for the real LLM: returns queued answers in order."""

    def __init__(self):
        self.clarity: list[ClarityAssessment] = []
        self.sql: list[SQLDraft] = []
        self.clarity_calls: list[dict] = []
        self.sql_calls: list[dict] = []
        self.summary_calls: list[dict] = []

    def queue_clear(self, resolved: str, assumptions: list[str] | None = None):
        self.clarity.append(
            ClarityAssessment(verdict="clear", reason="ok", questions=[], assumptions=assumptions or [], resolved_question=resolved)
        )

    def queue_unclear(self, *questions: str):
        self.clarity.append(
            ClarityAssessment(verdict="needs_clarification", reason="Ambiguous.", questions=list(questions), assumptions=[], resolved_question="")
        )

    def queue_verdict(self, verdict: str, reason: str):
        self.clarity.append(ClarityAssessment(verdict=verdict, reason=reason, questions=[], assumptions=[], resolved_question=""))

    def queue_sql(self, *sqls: str):
        self.sql.extend(SQLDraft(sql=s, explanation="test") for s in sqls)

    def assess_clarity(self, **kwargs):
        self.clarity_calls.append(kwargs)
        return self.clarity.pop(0)

    def generate_sql(self, **kwargs):
        self.sql_calls.append(kwargs)
        return self.sql.pop(0)

    def summarize_result(self, **kwargs):
        self.summary_calls.append(kwargs)
        return ResultSummary(answer=f"Summary of {kwargs['result'].get('row_count', 0)} row(s).")


@pytest.fixture
def llm() -> FakeLLM:
    return FakeLLM()


@pytest.fixture
def client(llm) -> TestClient:
    settings = Settings(_env_file=None, max_affected_rows=2, max_clarification_rounds=2)
    with TestClient(create_app(settings=settings, llm=llm)) as c:
        yield c


@pytest.fixture
def connection_id(client, sample_db) -> str:
    resp = client.post("/api/connections", json={"url": sample_db, "name": "shop"})
    assert resp.status_code == 201, resp.text
    return resp.json()["id"]
