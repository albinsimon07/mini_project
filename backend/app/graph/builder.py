"""Wires the nodes into a LangGraph state machine.

    START -> guard_input -> assess_clarity --(unclear)--> ask_user --(answer)--> assess_clarity
                                  |
                               (clear)
                                  v
             generate_sql -> validate_sql --(write)--> confirm_write --(approved)--> execute_sql -> END
                  ^               |                                                       |
                  |            (read) ----------------------------------------------------^
                  |               |
                  +---(repairable error / DB error, attempts left)------------------------+

Any node can end the run early by setting status to rejected / cancelled / error.
`ask_user` and `confirm_write` pause the graph with `interrupt()`; the checkpointer
keeps the state until the API resumes it.
"""

from langgraph.checkpoint.base import BaseCheckpointSaver
from langgraph.checkpoint.memory import InMemorySaver
from langgraph.graph import END, START, StateGraph

from app.core.config import Settings
from app.db.manager import ConnectionManager
from app.graph.nodes import QueryNodes
from app.graph.state import QueryState
from app.llm.service import LLMService

_TERMINAL = {"rejected", "cancelled", "error", "completed"}


def _stop_or(next_node: str):
    def route(state: QueryState) -> str:
        return END if state.get("status") in _TERMINAL else next_node

    return route


def _after_clarity(state: QueryState) -> str:
    status = state.get("status")
    if status in _TERMINAL:
        return END
    return "ask_user" if status == "needs_clarification" else "generate_sql"


def _after_validate(state: QueryState) -> str:
    status = state.get("status")
    if status in _TERMINAL:
        return END
    if status == "retry":
        return "generate_sql"
    return "confirm_write" if state.get("sql_kind") == "write" else "execute_sql"


def _after_execute(state: QueryState) -> str:
    return "generate_sql" if state.get("status") == "retry" else END


def build_graph(
    llm: LLMService,
    connections: ConnectionManager,
    settings: Settings,
    checkpointer: BaseCheckpointSaver | None = None,
):
    nodes = QueryNodes(llm, connections, settings)
    g = StateGraph(QueryState)

    g.add_node("guard_input", nodes.guard_input)
    g.add_node("assess_clarity", nodes.assess_clarity)
    g.add_node("ask_user", nodes.ask_user)
    g.add_node("generate_sql", nodes.generate_sql)
    g.add_node("validate_sql", nodes.validate_sql)
    g.add_node("confirm_write", nodes.confirm_write)
    g.add_node("execute_sql", nodes.execute_sql)

    g.add_edge(START, "guard_input")
    g.add_conditional_edges("guard_input", _stop_or("assess_clarity"), ["assess_clarity", END])
    g.add_conditional_edges("assess_clarity", _after_clarity, ["ask_user", "generate_sql", END])
    g.add_conditional_edges("ask_user", _stop_or("assess_clarity"), ["assess_clarity", END])
    g.add_edge("generate_sql", "validate_sql")
    g.add_conditional_edges("validate_sql", _after_validate, ["generate_sql", "confirm_write", "execute_sql", END])
    g.add_conditional_edges("confirm_write", _stop_or("execute_sql"), ["execute_sql", END])
    g.add_conditional_edges("execute_sql", _after_execute, ["generate_sql", END])

    return g.compile(checkpointer=checkpointer or InMemorySaver())
