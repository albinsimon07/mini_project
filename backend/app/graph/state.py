"""State carried through the text-to-SQL graph (persisted per session by the checkpointer)."""

import operator
from typing import Annotated, Literal, TypedDict

Status = Literal[
    "running",
    "retry",
    "needs_clarification",
    "needs_confirmation",
    "completed",
    "rejected",
    "cancelled",
    "error",
]


class QueryState(TypedDict, total=False):
    connection_id: str
    question: str

    # Clarity engine: the dialogue so far ({"role": "user"|"assistant", "content": str}).
    conversation: Annotated[list[dict], operator.add]
    clarification_rounds: int
    pending_questions: list[str]
    clarity_reason: str
    resolved_question: str
    assumptions: list[str]

    # SQL generation / repair loop.
    sql: str
    explanation: str
    sql_kind: str                      # "read" | "write"
    statement: str                     # SELECT / INSERT / UPDATE / DELETE
    failed_attempts: Annotated[list[dict], operator.add]

    # Outcome.
    status: Status
    message: str
    result: dict
