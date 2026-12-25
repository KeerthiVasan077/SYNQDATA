from __future__ import annotations

import sqlite3
from abc import ABC, abstractmethod
from contextlib import contextmanager
from pathlib import Path
from typing import Any, Iterator

from app import config


@contextmanager
def get_target_connection(db_path: Path | str | None = None) -> Iterator[sqlite3.Connection]:
    """
    Open business.db strictly in SQLite read-only URI mode (?mode=ro)
    and enforce PRAGMA query_only = ON.
    """
    resolved = Path(db_path or config.TARGET_DB_PATH).resolve()
    if not resolved.exists():
        raise FileNotFoundError(f"Target database not found at {resolved}")

    uri = f"file:{resolved.as_posix()}?mode=ro"
    conn = sqlite3.connect(uri, uri=True, timeout=config.QUERY_TIMEOUT_SECONDS)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA query_only = ON;")
    try:
        yield conn
    finally:
        conn.close()


class TargetDatabaseAdapter(ABC):
    """Abstraction layer for the target read-only business database (SQLite or PostgreSQL)."""

    dialect: str

    @abstractmethod
    def get_table_ddl(self, table_names: list[str]) -> str:
        """Return CREATE TABLE DDL text for the requested allowed tables."""

    @abstractmethod
    def execute_readonly(self, sql: str) -> tuple[list[str], list[dict[str, Any]]]:
        """Execute a validated read-only SQL query and return (columns, rows)."""


class SQLiteReadOnlyAdapter(TargetDatabaseAdapter):
    """Reads schema and executes queries against SQLite strictly in ?mode=ro URI mode."""

    dialect = "sqlite"

    def __init__(self, db_path: str | Path | None = None) -> None:
        self.db_path = db_path

    def get_table_ddl(self, table_names: list[str]) -> str:
        if not table_names:
            return ""
        placeholders = ",".join("?" for _ in table_names)
        query = (
            "SELECT name, sql FROM sqlite_master "
            f"WHERE type='table' AND name IN ({placeholders})"
        )
        with get_target_connection(self.db_path) as conn:
            rows = conn.execute(query, table_names).fetchall()

        ddl_by_name = {row["name"]: row["sql"] for row in rows if row["sql"]}
        ordered_ddls = [f"{ddl_by_name[name]};" for name in table_names if name in ddl_by_name]
        return "\n\n".join(ordered_ddls)

    def execute_readonly(self, sql: str) -> tuple[list[str], list[dict[str, Any]]]:
        with get_target_connection(self.db_path) as conn:
            cursor = conn.execute(sql)
            columns = [desc[0] for desc in (cursor.description or [])]
            fetched = cursor.fetchall()
            rows = [{col: row[idx] for idx, col in enumerate(columns)} for row in fetched]
            return columns, rows


class PostgresReadOnlyAdapter(TargetDatabaseAdapter):
    """PostgreSQL read-only adapter ready for psycopg when TARGET_DB_DIALECT=postgres."""

    dialect = "postgres"

    def __init__(self, dsn: str) -> None:
        self.dsn = dsn

    def get_table_ddl(self, table_names: list[str]) -> str:
        if not self.dsn:
            raise RuntimeError("POSTGRES_DSN is required when TARGET_DB_DIALECT=postgres")
        import psycopg  # type: ignore[import-not-found]

        with psycopg.connect(self.dsn, options="-c default_transaction_read_only=on") as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    SELECT table_name, column_name, data_type, is_nullable
                    FROM information_schema.columns
                    WHERE table_schema = 'public' AND table_name = ANY(%s)
                    ORDER BY table_name, ordinal_position
                    """,
                    (table_names,),
                )
                cols_by_table: dict[str, list[str]] = {}
                for tbl, col, dtype, nullable in cur.fetchall():
                    null_str = "" if nullable == "YES" else " NOT NULL"
                    cols_by_table.setdefault(tbl, []).append(f"  {col} {dtype}{null_str}")
        ddls = []
        for tbl in table_names:
            if tbl in cols_by_table:
                body = ",\n".join(cols_by_table[tbl])
                ddls.append(f"CREATE TABLE {tbl} (\n{body}\n);")
        return "\n\n".join(ddls)

    def execute_readonly(self, sql: str) -> tuple[list[str], list[dict[str, Any]]]:
        if not self.dsn:
            raise RuntimeError("POSTGRES_DSN is required when TARGET_DB_DIALECT=postgres")
        import psycopg  # type: ignore[import-not-found]

        with psycopg.connect(self.dsn, options="-c default_transaction_read_only=on") as conn:
            with conn.cursor() as cur:
                cur.execute(sql)
                columns = [desc.name for desc in (cur.description or [])]
                fetched = cur.fetchall()
                rows = [{col: row[idx] for idx, col in enumerate(columns)} for row in fetched]
                return columns, rows


def get_target_adapter() -> TargetDatabaseAdapter:
    """Return the configured target database adapter."""
    if config.TARGET_DB_DIALECT == "postgres":
        return PostgresReadOnlyAdapter(config.POSTGRES_DSN)
    return SQLiteReadOnlyAdapter()
