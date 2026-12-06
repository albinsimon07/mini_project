"""Keeps track of the databases the user has connected, and reads their schema."""

import threading
import time
import uuid
from dataclasses import dataclass, field
from datetime import datetime, timezone

from sqlalchemy import create_engine, inspect, text
from sqlalchemy.engine import URL, Engine
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.pool import StaticPool

from app.core.errors import ConnectionNotFoundError, DatabaseConnectionError, PasswordRequiredError
from app.db.dialects import PASSWORD_REQUIRED, DialectInfo, resolve_url


@dataclass
class DatabaseConnection:
    id: str
    name: str
    url: URL
    dialect: DialectInfo
    engine: Engine
    created_at: datetime = field(default_factory=lambda: datetime.now(timezone.utc))
    last_used: float = field(default_factory=time.monotonic)
    _schema_text: str | None = None

    @property
    def safe_url(self) -> str:
        return self.url.render_as_string(hide_password=True)


def _build_engine(url: URL, dialect: DialectInfo) -> Engine:
    kwargs: dict = {"pool_pre_ping": True}
    if dialect.name == "sqlite":
        kwargs["connect_args"] = {"check_same_thread": False}
        if url.database in (None, "", ":memory:"):
            kwargs["poolclass"] = StaticPool  # one shared in-memory DB
    return create_engine(url, **kwargs)


def _friendly_connect_error(exc: Exception) -> str:
    # The DBAPI message is the useful part; SQLAlchemy wraps it with a long footer.
    orig = getattr(exc, "orig", None)
    return str(orig or exc).strip().splitlines()[0]


class ConnectionManager:
    """Connections live only in memory: passwords are never written to disk.

    A connection is dropped (engine disposed, credentials released) when the user
    disconnects, when the server stops, or after `idle_timeout` seconds unused.
    """

    def __init__(self, idle_timeout: float | None = None) -> None:
        self._connections: dict[str, DatabaseConnection] = {}
        self._lock = threading.Lock()
        self._idle_timeout = idle_timeout if idle_timeout and idle_timeout > 0 else None

    def connect(self, url: str | URL, name: str | None = None) -> DatabaseConnection:
        parsed, dialect = resolve_url(url)
        if dialect.name in PASSWORD_REQUIRED and not parsed.password:
            raise PasswordRequiredError(f"A password is required to connect to {dialect.label}.")
        engine = _build_engine(parsed, dialect)
        try:
            with engine.connect() as conn:
                conn.execute(text("SELECT 1 FROM DUAL" if dialect.name == "oracle" else "SELECT 1"))
        except SQLAlchemyError as exc:
            engine.dispose()
            raise DatabaseConnectionError(
                f"Could not connect to the {dialect.label} database: {_friendly_connect_error(exc)}"
            ) from exc

        conn_obj = DatabaseConnection(
            id=uuid.uuid4().hex[:12],
            name=name or parsed.database or dialect.label,
            url=parsed,
            dialect=dialect,
            engine=engine,
        )
        with self._lock:
            self._connections[conn_obj.id] = conn_obj
        return conn_obj

    def get(self, connection_id: str) -> DatabaseConnection:
        self.purge_idle()
        conn = self._connections.get(connection_id)
        if conn is None:
            raise ConnectionNotFoundError(
                f"No database connection with id '{connection_id}'. "
                "It may have been closed after being idle; please connect again."
            )
        conn.last_used = time.monotonic()
        return conn

    def all(self) -> list[DatabaseConnection]:
        self.purge_idle()
        return list(self._connections.values())

    def purge_idle(self) -> int:
        """Drop connections unused for longer than the idle timeout. Returns how many."""
        if self._idle_timeout is None:
            return 0
        cutoff = time.monotonic() - self._idle_timeout
        with self._lock:
            stale = [c for c in self._connections.values() if c.last_used < cutoff]
            for c in stale:
                del self._connections[c.id]
        for c in stale:
            c.engine.dispose()
        return len(stale)

    def remove(self, connection_id: str) -> None:
        with self._lock:
            conn = self._connections.pop(connection_id, None)
        if conn is None:
            raise ConnectionNotFoundError(f"No database connection with id '{connection_id}'.")
        conn.engine.dispose()

    def discard(self, connection_id: str) -> None:
        """Like remove(), but a no-op if the connection is already gone."""
        with self._lock:
            conn = self._connections.pop(connection_id, None)
        if conn is not None:
            conn.engine.dispose()

    def close_all(self) -> None:
        with self._lock:
            for conn in self._connections.values():
                conn.engine.dispose()
            self._connections.clear()

    # ---- schema -----------------------------------------------------------

    def describe_schema(self, connection_id: str, *, refresh: bool = False) -> list[dict]:
        conn = self.get(connection_id)
        try:
            insp = inspect(conn.engine)
            tables = []
            for kind, names in (("table", insp.get_table_names()), ("view", insp.get_view_names())):
                for table in sorted(names):
                    pk = set(insp.get_pk_constraint(table).get("constrained_columns") or [])
                    fks = insp.get_foreign_keys(table) if kind == "table" else []
                    tables.append(
                        {
                            "name": table,
                            "type": kind,
                            "columns": [
                                {
                                    "name": c["name"],
                                    "type": str(c["type"]),
                                    "nullable": c.get("nullable", True),
                                    "primary_key": c["name"] in pk,
                                }
                                for c in insp.get_columns(table)
                            ],
                            "foreign_keys": [
                                {
                                    "columns": fk["constrained_columns"],
                                    "references_table": fk["referred_table"],
                                    "references_columns": fk["referred_columns"],
                                }
                                for fk in fks
                            ],
                        }
                    )
        except SQLAlchemyError as exc:
            raise DatabaseConnectionError(f"Could not read the schema: {_friendly_connect_error(exc)}") from exc

        if refresh or conn._schema_text is None:
            conn._schema_text = _schema_to_text(tables)
        return tables

    def schema_text(self, connection_id: str) -> str:
        conn = self.get(connection_id)
        if conn._schema_text is None:
            self.describe_schema(connection_id)
        return conn._schema_text or ""


def _schema_to_text(tables: list[dict]) -> str:
    """Compact, LLM-friendly description of the schema."""
    if not tables:
        return "(the database has no tables)"
    lines = []
    for t in tables:
        cols = ", ".join(
            f"{c['name']} {c['type']}{' PK' if c['primary_key'] else ''}{'' if c['nullable'] else ' NOT NULL'}"
            for c in t["columns"]
        )
        lines.append(f"{t['type'].upper()} {t['name']} ({cols})")
        for fk in t["foreign_keys"]:
            lines.append(
                f"  FK {t['name']}({', '.join(fk['columns'])}) -> "
                f"{fk['references_table']}({', '.join(fk['references_columns'])})"
            )
    return "\n".join(lines)
