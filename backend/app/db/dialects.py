"""Which SQL databases we support, and how to tell the user when one isn't.

SQLAlchemy resolves a URL like ``postgresql+psycopg://...`` to a dialect and a
driver. We check both up front so the user gets a precise message:

* the database type itself is unknown        -> ``UnsupportedDatabaseError``
* the type is known but its driver is missing -> ``DriverNotInstalledError``
"""

import importlib.util
from dataclasses import dataclass

from sqlalchemy.engine import URL, make_url
from sqlalchemy.exc import ArgumentError, NoSuchModuleError

from app.core.errors import DriverNotInstalledError, UnsupportedDatabaseError


@dataclass(frozen=True)
class DialectInfo:
    name: str               # SQLAlchemy backend name
    label: str              # human-friendly name
    default_driver: str     # driver used when the URL names none
    driver_module: str      # python module that must be importable
    pip_package: str        # what to install if it is missing
    sqlglot_dialect: str    # dialect name used for SQL parsing/validation
    default_port: int | None = None


SUPPORTED_DIALECTS: dict[str, DialectInfo] = {
    "sqlite": DialectInfo("sqlite", "SQLite", "pysqlite", "sqlite3", "(built in)", "sqlite"),
    "postgresql": DialectInfo("postgresql", "PostgreSQL", "psycopg", "psycopg", "psycopg[binary]", "postgres", 5432),
    "mysql": DialectInfo("mysql", "MySQL", "pymysql", "pymysql", "pymysql", "mysql", 3306),
    "mariadb": DialectInfo("mariadb", "MariaDB", "pymysql", "pymysql", "pymysql", "mysql", 3306),
    "mssql": DialectInfo("mssql", "Microsoft SQL Server", "pymssql", "pymssql", "pymssql", "tsql", 1433),
    "oracle": DialectInfo("oracle", "Oracle", "oracledb", "oracledb", "oracledb", "oracle", 1521),
}

# Databases that must be given a password to connect (the UI asks for it).
PASSWORD_REQUIRED = {"mysql", "mariadb"}

# Friendly aliases people type instead of the SQLAlchemy backend name.
ALIASES = {
    "postgres": "postgresql",
    "pg": "postgresql",
    "sqlserver": "mssql",
    "sql_server": "mssql",
    "maria": "mariadb",
}

# Driver name in the URL -> module to import. Lets users pick another driver
# (e.g. ``postgresql+psycopg2``) as long as it is installed.
DRIVER_MODULES = {
    "pysqlite": "sqlite3",
    "psycopg": "psycopg",
    "psycopg2": "psycopg2",
    "asyncpg": "asyncpg",
    "pg8000": "pg8000",
    "pymysql": "pymysql",
    "mysqlconnector": "mysql.connector",
    "mysqldb": "MySQLdb",
    "mariadbconnector": "mariadb",
    "pymssql": "pymssql",
    "pyodbc": "pyodbc",
    "oracledb": "oracledb",
    "cx_oracle": "cx_Oracle",
}


def normalize_backend(name: str) -> str:
    key = name.strip().lower()
    return ALIASES.get(key, key)


def supported_list() -> str:
    return ", ".join(d.label for d in SUPPORTED_DIALECTS.values())


def resolve_url(url: str | URL) -> tuple[URL, DialectInfo]:
    """Parse and validate a database URL, filling in our default driver.

    Raises UnsupportedDatabaseError / DriverNotInstalledError with a message
    that can be shown to the user as-is.
    """
    try:
        parsed = make_url(url) if isinstance(url, str) else url
    except ArgumentError as exc:
        raise UnsupportedDatabaseError(
            "That does not look like a valid database URL. "
            "Expected something like 'postgresql://user:pass@host:5432/dbname'."
        ) from exc

    backend = normalize_backend(parsed.get_backend_name())
    info = SUPPORTED_DIALECTS.get(backend)
    if info is None:
        raise UnsupportedDatabaseError(
            f"Database type '{parsed.get_backend_name()}' is not supported. "
            f"Supported databases: {supported_list()}.",
            details={"requested": parsed.get_backend_name(), "supported": list(SUPPORTED_DIALECTS)},
        )

    driver = parsed.get_driver_name() if "+" in parsed.drivername else info.default_driver
    parsed = parsed.set(drivername=f"{info.name}+{driver}")

    module = DRIVER_MODULES.get(driver)
    if module is None:
        raise UnsupportedDatabaseError(
            f"Driver '{driver}' is not supported for {info.label}. Use '{info.default_driver}' instead.",
        )
    if importlib.util.find_spec(module.split(".")[0]) is None:
        raise DriverNotInstalledError(
            f"{info.label} is supported, but its driver '{driver}' is not installed. "
            f"Install it with: pip install {info.pip_package if driver == info.default_driver else driver}",
            details={"database": info.label, "driver": driver},
        )

    # Final check that SQLAlchemy can load the dialect itself.
    try:
        parsed.get_dialect()
    except NoSuchModuleError as exc:
        raise UnsupportedDatabaseError(f"SQLAlchemy cannot load '{parsed.drivername}': {exc}") from exc

    return parsed, info


def driver_status() -> list[dict]:
    """Report every supported database and whether its default driver is installed."""
    return [
        {
            "dialect": d.name,
            "label": d.label,
            "driver": d.default_driver,
            "installed": importlib.util.find_spec(d.driver_module.split(".")[0]) is not None,
            "install_hint": None if d.pip_package == "(built in)" else f"pip install {d.pip_package}",
            "requires_password": d.name in PASSWORD_REQUIRED,
        }
        for d in SUPPORTED_DIALECTS.values()
    ]
