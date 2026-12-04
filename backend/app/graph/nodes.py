"""The steps of the text-to-SQL workflow. Each method is one LangGraph node."""

from langgraph.types import interrupt

from app.core.config import Settings
from app.db.executor import ExecutionError, TooManyRowsAffectedError, run_read, run_write
from app.db.manager import ConnectionManager
from app.graph.state import QueryState
from app.llm.service import LLMService
from app.safety.input_guard import check_input
from app.safety.sql_guard import SQLKind, check_sql


class QueryNodes:
    def __init__(self, llm: LLMService, connections: ConnectionManager, settings: Settings):
        self.llm = llm
        self.connections = connections
        self.settings = settings

    # ---- 1. input guard -----------------------------------------------------

    def guard_input(self, state: QueryState) -> dict:
        check = check_input(state["question"])
        if not check.allowed:
            return {"status": "rejected", "message": check.reason}
        return {"status": "running"}

    # ---- 2. clarity engine --------------------------------------------------

    def assess_clarity(self, state: QueryState) -> dict:
        conn = self.connections.get(state["connection_id"])
        rounds = state.get("clarification_rounds", 0)
        assessment = self.llm.assess_clarity(
            conversation=state["conversation"],
            schema_text=self.connections.schema_text(conn.id),
            dialect_label=conn.dialect.label,
            must_decide=rounds >= self.settings.max_clarification_rounds,
        )

        if assessment.verdict == "harmful":
            return {"status": "rejected", "message": f"Request rejected: {assessment.reason}"}
        if assessment.verdict == "not_a_database_question":
            return {"status": "rejected", "message": assessment.reason}

        can_ask = rounds < self.settings.max_clarification_rounds
        if assessment.verdict == "needs_clarification" and assessment.questions and can_ask:
            asked = "\n".join(f"- {q}" for q in assessment.questions)
            return {
                "status": "needs_clarification",
                "pending_questions": assessment.questions,
                "clarity_reason": assessment.reason,
                "conversation": [{"role": "assistant", "content": f"{assessment.reason}\n{asked}"}],
            }

        return {
            "status": "running",
            "pending_questions": [],
            "resolved_question": assessment.resolved_question or state["question"],
            "assumptions": assessment.assumptions,
        }

    def ask_user(self, state: QueryState) -> dict:
        # Pauses the graph. The API resumes it with Command(resume=<answer text>).
        answer = interrupt(
            {
                "type": "clarification",
                "reason": state.get("clarity_reason", ""),
                "questions": state.get("pending_questions", []),
            }
        )
        answer = str(answer).strip()
        check = check_input(answer)
        if not check.allowed:
            return {"status": "rejected", "message": check.reason}
        return {
            "status": "running",
            "conversation": [{"role": "user", "content": answer}],
            "clarification_rounds": state.get("clarification_rounds", 0) + 1,
        }

    # ---- 3. SQL generation + validation ------------------------------------

    def generate_sql(self, state: QueryState) -> dict:
        conn = self.connections.get(state["connection_id"])
        draft = self.llm.generate_sql(
            question=state["resolved_question"],
            schema_text=self.connections.schema_text(conn.id),
            dialect_label=conn.dialect.label,
            previous_attempts=state.get("failed_attempts", []),
        )
        return {
            "status": "running",
            "sql": draft.sql.strip().rstrip(";").strip(),
            "explanation": draft.explanation,
        }

    def validate_sql(self, state: QueryState) -> dict:
        conn = self.connections.get(state["connection_id"])
        check = check_sql(state["sql"], conn.dialect.sqlglot_dialect, allow_writes=self.settings.allow_writes)
        if check.allowed:
            return {"status": "running", "sql_kind": check.kind.value, "statement": check.statement}
        if check.repairable:
            return self._record_failure(state, check.reason)
        return {"status": "rejected", "message": f"The generated SQL was blocked: {check.reason}"}

    # ---- 4. confirmation for writes ----------------------------------------

    def confirm_write(self, state: QueryState) -> dict:
        approved = interrupt(
            {
                "type": "confirmation",
                "sql": state["sql"],
                "statement": state.get("statement"),
                "explanation": state.get("explanation", ""),
            }
        )
        if approved is True:
            return {"status": "running"}
        return {"status": "cancelled", "message": "The change was cancelled. Nothing was modified."}

    # ---- 5. execution -------------------------------------------------------

    def execute_sql(self, state: QueryState) -> dict:
        conn = self.connections.get(state["connection_id"])
        try:
            if state.get("sql_kind") == SQLKind.WRITE.value:
                res = run_write(conn.engine, state["sql"], self.settings.max_affected_rows)
                message = f"{state.get('statement', 'Statement')} completed: {res.affected_rows} row(s) affected."
            else:
                res = run_read(conn.engine, state["sql"], self.settings.max_result_rows)
                message = f"Returned {res.row_count} row(s)" + (
                    f" (limited to the first {self.settings.max_result_rows})." if res.truncated else "."
                )
        except TooManyRowsAffectedError as exc:
            return {"status": "rejected", "message": str(exc)}
        except ExecutionError as exc:
            return self._record_failure(state, f"Database error: {exc}")

        return {
            "status": "completed",
            "message": message,
            "result": {
                "columns": res.columns,
                "rows": res.rows,
                "row_count": res.row_count,
                "truncated": res.truncated,
                "affected_rows": res.affected_rows,
            },
        }

    # ---- helpers -------------------------------------------------------------

    def _record_failure(self, state: QueryState, error: str) -> dict:
        attempts = len(state.get("failed_attempts", [])) + 1
        update = {"failed_attempts": [{"sql": state.get("sql", ""), "error": error}]}
        if attempts >= self.settings.max_sql_attempts:
            update |= {"status": "error", "message": f"Could not produce working SQL after {attempts} attempts. Last error: {error}"}
        else:
            update |= {"status": "retry"}
        return update
