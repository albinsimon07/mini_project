from typing import Literal

from pydantic import BaseModel, Field


class QueryRequest(BaseModel):
    connection_id: str
    question: str = Field(min_length=1, max_length=2000, examples=["Show the top 5 customers by total order value"])


class ClarifyRequest(BaseModel):
    answer: str = Field(min_length=1, max_length=2000)


class ConfirmRequest(BaseModel):
    approve: bool


class QueryResult(BaseModel):
    columns: list[str] = []
    rows: list[list] = []
    row_count: int = 0
    truncated: bool = False
    affected_rows: int | None = None


class QueryResponse(BaseModel):
    session_id: str
    status: Literal[
        "needs_clarification", "needs_confirmation", "completed", "rejected", "cancelled", "error"
    ]
    message: str = ""
    question: str
    resolved_question: str | None = None

    # needs_clarification
    clarification_questions: list[str] = []

    # needs_confirmation / completed
    sql: str | None = None
    explanation: str | None = None
    assumptions: list[str] = []

    # completed
    result: QueryResult | None = None


class SummaryResponse(BaseModel):
    session_id: str
    summary: str
