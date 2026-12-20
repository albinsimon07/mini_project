"""Runs the text-to-SQL graph for API requests and turns its state into responses.

Each question gets a session id, used as the LangGraph thread id. When the graph
pauses to ask a clarifying question or to confirm a write, the client answers
through the same session id and the graph resumes where it stopped.
"""

import uuid

from langgraph.types import Command

from app.core.errors import InvalidSessionStateError, SessionNotFoundError
from app.db.manager import ConnectionManager
from app.llm.service import LLMService
from app.schemas.query import QueryResponse, QueryResult, SummaryResponse


class QueryService:
    def __init__(self, graph, connections: ConnectionManager, llm: LLMService):
        self._graph = graph
        self._connections = connections
        self._llm = llm
        self._sessions: set[str] = set()
        self._summaries: dict[str, str] = {}

    @staticmethod
    def _config(session_id: str) -> dict:
        return {"configurable": {"thread_id": session_id}}

    # ---- public API ----------------------------------------------------------

    def ask(self, connection_id: str, question: str) -> QueryResponse:
        self._connections.get(connection_id)  # 404 early if the connection is unknown
        session_id = uuid.uuid4().hex
        self._sessions.add(session_id)
        question = question.strip()
        self._graph.invoke(
            {
                "connection_id": connection_id,
                "question": question,
                "conversation": [{"role": "user", "content": question}],
                "clarification_rounds": 0,
                "failed_attempts": [],
                "status": "running",
            },
            self._config(session_id),
        )
        return self.get(session_id)

    def clarify(self, session_id: str, answer: str) -> QueryResponse:
        self._expect_pause(session_id, "clarification")
        self._graph.invoke(Command(resume=answer), self._config(session_id))
        return self.get(session_id)

    def confirm(self, session_id: str, approve: bool) -> QueryResponse:
        self._expect_pause(session_id, "confirmation")
        self._graph.invoke(Command(resume=approve), self._config(session_id))
        return self.get(session_id)

    def get(self, session_id: str) -> QueryResponse:
        snapshot = self._snapshot(session_id)
        state = snapshot.values
        pause = self._pending_interrupt(snapshot)

        if pause and pause["type"] == "clarification":
            status, message = "needs_clarification", pause.get("reason") or "I need a bit more detail."
        elif pause and pause["type"] == "confirmation":
            status = "needs_confirmation"
            message = "This will change data in the database. Review the SQL and confirm to run it."
        else:
            status = state.get("status", "error")
            message = state.get("message", "")
            if status not in {"completed", "rejected", "cancelled", "error"}:
                status, message = "error", message or "The request did not finish."

        result = state.get("result") if status == "completed" else None
        return QueryResponse(
            session_id=session_id,
            status=status,
            message=message,
            question=state.get("question", ""),
            resolved_question=state.get("resolved_question"),
            clarification_questions=pause.get("questions", []) if pause else [],
            sql=state.get("sql") if status in {"needs_confirmation", "completed", "cancelled", "error"} else None,
            explanation=state.get("explanation"),
            assumptions=state.get("assumptions", []),
            result=QueryResult(**result) if result else None,
        )

    def summarize(self, session_id: str) -> SummaryResponse:
        """A plain-language answer for a completed query, written from its results.

        Kept separate from `ask` so the client can show the table immediately and fetch
        this alongside, instead of waiting for an extra LLM call before seeing anything.
        """
        if session_id in self._summaries:
            return SummaryResponse(session_id=session_id, summary=self._summaries[session_id])
        state = self._snapshot(session_id).values
        result = state.get("result")
        if state.get("status") != "completed" or not result:
            raise InvalidSessionStateError("Only a completed query with results can be summarized.")
        summary = self._llm.summarize_result(
            question=state.get("resolved_question") or state.get("question", ""),
            sql=state.get("sql") or "",
            result=result,
        ).answer.strip()
        self._summaries[session_id] = summary
        return SummaryResponse(session_id=session_id, summary=summary)

    # ---- helpers -------------------------------------------------------------

    def _snapshot(self, session_id: str):
        if session_id not in self._sessions:
            raise SessionNotFoundError(f"No query session with id '{session_id}'.")
        return self._graph.get_state(self._config(session_id))

    @staticmethod
    def _pending_interrupt(snapshot) -> dict | None:
        for intr in snapshot.interrupts or ():
            if isinstance(intr.value, dict):
                return intr.value
        return None

    def _expect_pause(self, session_id: str, kind: str) -> None:
        pause = self._pending_interrupt(self._snapshot(session_id))
        if not pause or pause.get("type") != kind:
            current = pause["type"] if pause else "finished"
            raise InvalidSessionStateError(
                f"This session is not waiting for a {kind} (current state: {current})."
            )
