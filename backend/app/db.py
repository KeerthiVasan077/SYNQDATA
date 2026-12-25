from __future__ import annotations

import sqlite3
from abc import ABC, abstractmethod
from contextlib import contextmanager
from typing import Any, Iterator

from app.config import (
    DATA_DIR,
    META_DB_PATH,
    POSTGRES_DSN,
    QUERY_TIMEOUT_SECONDS,
    TARGET_DB_DIALECT,
    TARGET_DB_PATH,
)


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

    def __init__(self, db_path: str | None = None) -> None:
        self.db_path = db_path or str(TARGET_DB_PATH)

    def _connect_readonly(self) -> sqlite3.Connection:
        from pathlib import Path

        resolved = Path(self.db_path).resolve()
        if not resolved.exists():
            raise FileNotFoundError(f"Target database not found at {resolved}")
        uri = f"file:{resolved.as_posix()}?mode=ro"
        conn = sqlite3.connect(uri, uri=True, timeout=QUERY_TIMEOUT_SECONDS)
        conn.row_factory = sqlite3.Row
        return conn

    def get_table_ddl(self, table_names: list[str]) -> str:
        if not table_names:
            return ""
        placeholders = ",".join("?" for _ in table_names)
        query = (
            "SELECT name, sql FROM sqlite_master "
            f"WHERE type='table' AND name IN ({placeholders})"
        )
        with self._connect_readonly() as conn:
            rows = conn.execute(query, table_names).fetchall()

        ddl_by_name = {row["name"]: row["sql"] for row in rows if row["sql"]}
        ordered_ddls = [f"{ddl_by_name[name]};" for name in table_names if name in ddl_by_name]
        return "\n\n".join(ordered_ddls)

    def execute_readonly(self, sql: str) -> tuple[list[str], list[dict[str, Any]]]:
        with self._connect_readonly() as conn:
            cursor = conn.execute(sql)
            columns = [desc[0] for desc in (cursor.description or [])]
            fetched = cursor.fetchall()
            rows = [{col: row[idx] for idx, col in enumerate(columns)} for row in fetched]
            return columns, rows


class PostgresReadOnlyAdapter(TargetDatabaseAdapter):
    """PostgreSQL read-only adapter stub ready for psycopg connection when TARGET_DB_DIALECT=postgres."""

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
    if TARGET_DB_DIALECT == "postgres":
        return PostgresReadOnlyAdapter(POSTGRES_DSN)
    return SQLiteReadOnlyAdapter()


@contextmanager
def get_meta_connection() -> Iterator[sqlite3.Connection]:
    """Open app_meta.db in read-write mode (used strictly by FastAPI for metadata)."""
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(META_DB_PATH), timeout=5.0)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def init_meta_db() -> None:
    """Create metadata tables in app_meta.db and seed initial business glossary rules if empty."""
    with get_meta_connection() as conn:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS business_glossary (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                term TEXT NOT NULL UNIQUE,
                definition TEXT NOT NULL,
                sql_rule TEXT NOT NULL,
                created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
            );

            CREATE TABLE IF NOT EXISTS query_history (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                role TEXT NOT NULL,
                question TEXT NOT NULL,
                sql TEXT NOT NULL,
                explanation TEXT NOT NULL DEFAULT '',
                tables_used_json TEXT NOT NULL DEFAULT '[]',
                columns_used_json TEXT NOT NULL DEFAULT '[]',
                chart_config_json TEXT NOT NULL DEFAULT '{}',
                is_saved INTEGER NOT NULL DEFAULT 0,
                share_token TEXT UNIQUE,
                created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
            );

            CREATE TABLE IF NOT EXISTS audit_logs (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                role TEXT NOT NULL,
                question TEXT NOT NULL,
                sql TEXT NOT NULL,
                status TEXT NOT NULL,
                block_reason TEXT,
                execution_ms INTEGER NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
            );
            """
        )

        existing_count = conn.execute("SELECT COUNT(*) FROM business_glossary").fetchone()[0]
        if existing_count == 0:
            conn.executemany(
                """
                INSERT INTO business_glossary (term, definition, sql_rule)
                VALUES (?, ?, ?)
                """,
                [
                    (
                        "Successful orders",
                        "Orders that have been paid and delivered to the customer",
                        "orders.paid = 1 AND orders.status = 'delivered'",
                    ),
                    (
                        "Product revenue",
                        "Total line revenue from paid, non-cancelled orders",
                        "SUM(order_items.line_total) WHERE orders.paid = 1 AND orders.status != 'cancelled'",
                    ),
                    (
                        "Overdue invoice",
                        "Invoices with status 'overdue' or unpaid past due_date",
                        "invoices.status = 'overdue'",
                    ),
                ],
            )
