"""Runs SQL that has already passed the safety checks in app.safety.sql_guard."""

import base64
from dataclasses import dataclass, field
from datetime import date, datetime, time, timedelta
from decimal import Decimal
from uuid import UUID

from sqlalchemy import text
from sqlalchemy.engine import Engine
from sqlalchemy.exc import SQLAlchemyError


class ExecutionError(Exception):
    """The database rejected the SQL (bad column, syntax error, ...)."""


class TooManyRowsAffectedError(Exception):
    def __init__(self, affected: int, limit: int):
        super().__init__(
            f"This statement would change {affected} rows, more than the limit of {limit}. "
            "It was rolled back and nothing was changed."
        )
        self.affected = affected
        self.limit = limit


@dataclass
class ExecutionResult:
    columns: list[str] = field(default_factory=list)
    rows: list[list] = field(default_factory=list)
    row_count: int = 0
    truncated: bool = False
    affected_rows: int | None = None


def _jsonable(value):
    if value is None or isinstance(value, (bool, int, float, str)):
        return value
    if isinstance(value, Decimal):
        return float(value)
    if isinstance(value, (datetime, date, time)):
        return value.isoformat()
    if isinstance(value, timedelta):
        return value.total_seconds()
    if isinstance(value, UUID):
        return str(value)
    if isinstance(value, (bytes, bytearray, memoryview)):
        return base64.b64encode(bytes(value)).decode("ascii")
    return str(value)


def run_read(engine: Engine, sql: str, max_rows: int) -> ExecutionResult:
    # engine.connect() without commit() always rolls back on close, so even a
    # statement that slipped past validation cannot persist anything here.
    try:
        with engine.connect() as conn:
            result = conn.execute(text(sql))
            columns = list(result.keys())
            fetched = result.fetchmany(max_rows + 1)
    except SQLAlchemyError as exc:
        raise ExecutionError(str(getattr(exc, "orig", exc) or exc)) from exc

    truncated = len(fetched) > max_rows
    rows = [[_jsonable(v) for v in row] for row in fetched[:max_rows]]
    return ExecutionResult(columns=columns, rows=rows, row_count=len(rows), truncated=truncated)


def run_write(engine: Engine, sql: str, max_affected: int) -> ExecutionResult:
    """Run one INSERT/UPDATE/DELETE in a transaction; roll back if it touches too many rows."""
    try:
        with engine.connect() as conn:
            trans = conn.begin()
            result = conn.execute(text(sql))
            affected = result.rowcount if result.rowcount is not None else -1
            if affected > max_affected:
                trans.rollback()
                raise TooManyRowsAffectedError(affected, max_affected)
            trans.commit()
    except SQLAlchemyError as exc:
        raise ExecutionError(str(getattr(exc, "orig", exc) or exc)) from exc
    return ExecutionResult(affected_rows=affected)
