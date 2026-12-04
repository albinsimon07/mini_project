"""Deterministic checks on generated SQL, run before anything touches the database.

The LLM is told the rules too, but this module is what enforces them: it parses
the SQL with sqlglot (dialect-aware) and inspects the syntax tree rather than
matching keywords in the text.

Rules
-----
* exactly one statement
* allowed: SELECT (incl. UNION/CTEs), INSERT, UPDATE ... WHERE, DELETE ... WHERE
* always rejected: DROP, TRUNCATE, ALTER, CREATE, GRANT/REVOKE, MERGE, SELECT INTO,
  PRAGMA/SET/EXEC and any other statement type
* UPDATE/DELETE without a WHERE, or with a WHERE that references no column
  (e.g. ``WHERE 1=1``), would hit every row -> rejected
* functions that sleep, read/write server files or run shell commands -> rejected
* data-modifying statements hidden inside a SELECT (e.g. Postgres ``WITH x AS (DELETE ...)``)
  -> rejected
"""

from dataclasses import dataclass
from enum import Enum

import sqlglot
from sqlglot import exp
from sqlglot.errors import ParseError


class SQLKind(str, Enum):
    READ = "read"
    WRITE = "write"


@dataclass(frozen=True)
class SQLCheck:
    allowed: bool
    reason: str = ""
    kind: SQLKind | None = None
    statement: str | None = None  # SELECT / INSERT / UPDATE / DELETE
    # True when the SQL was malformed rather than forbidden, so regenerating may fix it.
    repairable: bool = False


_BLOCKED_NODES: dict[type, str] = {
    exp.Drop: "DROP",
    exp.TruncateTable: "TRUNCATE",
    exp.Alter: "ALTER",
    exp.Create: "CREATE",
    exp.Grant: "GRANT",
    exp.Revoke: "REVOKE",
    exp.Merge: "MERGE",
    exp.Command: "this command",
}

_WRITE_NODES = (exp.Insert, exp.Update, exp.Delete)

_DANGEROUS_FUNCTIONS = {
    "pg_sleep", "pg_read_file", "pg_read_binary_file", "pg_ls_dir", "pg_terminate_backend",
    "pg_cancel_backend", "lo_import", "lo_export", "dblink", "dblink_exec",
    "sleep", "benchmark", "load_file",
    "xp_cmdshell", "sp_configure", "openrowset", "opendatasource",
    "dbms_pipe", "utl_file", "utl_http",
    "load_extension", "readfile", "writefile",
}


def _function_name(node: exp.Func) -> str:
    if isinstance(node, exp.Anonymous):
        return str(node.this).lower()
    return node.sql_name().lower()


def check_sql(sql: str, dialect: str, *, allow_writes: bool = True) -> SQLCheck:
    sql = (sql or "").strip()
    if not sql:
        return SQLCheck(False, "No SQL was generated.", repairable=True)

    try:
        statements = [s for s in sqlglot.parse(sql, read=dialect) if s is not None]
    except ParseError as exc:
        return SQLCheck(False, f"The SQL could not be parsed: {str(exc).splitlines()[0]}", repairable=True)

    if len(statements) != 1:
        return SQLCheck(False, "Only a single SQL statement may be run at a time.", repairable=True)
    stmt = statements[0]

    # 1. Statement types that are never allowed, anywhere in the tree.
    for node in stmt.walk():
        for node_type, label in _BLOCKED_NODES.items():
            if isinstance(node, node_type):
                return SQLCheck(False, f"{label} statements are not allowed: they can change or destroy the database structure.")
        if isinstance(node, exp.Into):
            return SQLCheck(False, "SELECT ... INTO is not allowed because it creates tables or files.")
        if isinstance(node, exp.Func) and _function_name(node) in _DANGEROUS_FUNCTIONS:
            return SQLCheck(False, f"The function '{_function_name(node)}' is not allowed.")

    # 2. Reads.
    if isinstance(stmt, exp.Query):
        if any(isinstance(n, _WRITE_NODES) for n in stmt.walk()):
            return SQLCheck(False, "Data-modifying statements inside a query are not allowed.")
        return SQLCheck(True, kind=SQLKind.READ, statement="SELECT")

    # 3. Writes.
    if isinstance(stmt, _WRITE_NODES):
        name = type(stmt).__name__.upper()
        if not allow_writes:
            return SQLCheck(False, f"{name} statements are disabled on this server (read-only mode).")
        if isinstance(stmt, (exp.Update, exp.Delete)):
            where = stmt.args.get("where")
            if where is None:
                return SQLCheck(
                    False,
                    f"{name} without a WHERE clause would affect every row in the table. "
                    "Bulk changes are not allowed; please target specific rows.",
                )
            if not any(isinstance(n, exp.Column) for n in where.walk()):
                return SQLCheck(
                    False,
                    f"The WHERE clause of this {name} does not filter on any column, so it would "
                    "affect every row. Bulk changes are not allowed.",
                )
        return SQLCheck(True, kind=SQLKind.WRITE, statement=name)

    return SQLCheck(False, "Only SELECT, INSERT, UPDATE and DELETE statements are allowed.")
