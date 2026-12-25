from __future__ import annotations

import sqlite3
from contextlib import contextmanager
from pathlib import Path
from typing import Iterator

from app import config

DEFAULT_GLOSSARY_RULES: list[tuple[str, str, str]] = [
    (
        "Successful orders",
        "Orders that are paid and delivered",
        "orders.paid = 1 AND orders.status = 'delivered'",
    ),
    (
        "Monthly revenue",
        "Total revenue from paid and delivered orders grouped by month",
        "SUM(orders.total_amount) WHERE orders.paid = 1 AND orders.status = 'delivered'",
    ),
    (
        "Active customers",
        "Customers with at least one order in the last 90 days",
        "orders.order_date >= date('now', '-90 days')",
    ),
]


@contextmanager
def get_meta_connection(db_path: Path | None = None) -> Iterator[sqlite3.Connection]:
    """Open app_meta.db in read-write mode (used strictly by FastAPI for metadata)."""
    target = Path(db_path) if db_path is not None else config.META_DB_PATH
    target.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(target), timeout=config.QUERY_TIMEOUT_SECONDS)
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


def init_app_db(db_path: Path | None = None) -> Path:
    """Initialize app_meta.db schema and seed the 3 default business glossary rules."""
    target = Path(db_path) if db_path is not None else config.META_DB_PATH
    with get_meta_connection(target) as conn:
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
                DEFAULT_GLOSSARY_RULES,
            )
    return target


# Backward-compatible alias
init_meta_db = init_app_db
