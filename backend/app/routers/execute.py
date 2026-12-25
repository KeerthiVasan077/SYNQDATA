from __future__ import annotations

import json
import sqlite3
import time
from typing import Optional

from fastapi import APIRouter

from app.config import QUERY_TIMEOUT_SECONDS, TARGET_DB_DIALECT
from app.db.app_db import get_meta_connection
from app.db.target_db import get_target_adapter
from app.schemas import ExecuteRequest, ExecuteResponse
from app.security.permissions import check_table_permissions
from app.security.pii_masker import (
    apply_pii_masking,
    collect_pii_aliases,
    extract_masked_projection_indices,
)
from app.security.sql_firewall import validate_and_rewrite_sql

router = APIRouter(prefix="/api", tags=["execute"])


def _record_audit_log(
    role: str,
    question: str,
    sql: str,
    status: str,
    block_reason: Optional[str],
    execution_ms: int,
) -> None:
    with get_meta_connection() as conn:
        conn.execute(
            """
            INSERT INTO audit_logs (role, question, sql, status, block_reason, execution_ms)
            VALUES (?, ?, ?, ?, ?, ?)
            """,
            (role, question, sql, status, block_reason, execution_ms),
        )


def _record_history(req: ExecuteRequest, executed_sql: str, tables_used: list[str]) -> int:
    effective_tables = req.tables_used or tables_used
    with get_meta_connection() as conn:
        cursor = conn.execute(
            """
            INSERT INTO query_history (
                role, question, sql, explanation,
                tables_used_json, columns_used_json, chart_config_json,
                is_saved, share_token
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, 0, NULL)
            """,
            (
                req.role,
                req.question,
                executed_sql,
                req.explanation,
                json.dumps(effective_tables),
                json.dumps(req.columns_used),
                json.dumps(req.chart_config.model_dump()),
            ),
        )
        return int(cursor.lastrowid)


def _execute_with_timeout(safe_sql: str) -> tuple[list[str], list[dict]]:
    """Execute read-only query with a strict 5-second SQLite progress handler timeout."""
    adapter = get_target_adapter()
    if adapter.dialect != "sqlite":
        return adapter.execute_readonly(safe_sql)

    from app.db.target_db import get_target_connection

    deadline = time.monotonic() + QUERY_TIMEOUT_SECONDS
    with get_target_connection(getattr(adapter, "db_path", None)) as conn:
        def _progress_handler() -> int:
            return 1 if time.monotonic() > deadline else 0

        conn.set_progress_handler(_progress_handler, 1000)
        try:
            cursor = conn.execute(safe_sql)
            columns = [desc[0] for desc in (cursor.description or [])]
            fetched = cursor.fetchall()
            rows = [{col: row[idx] for idx, col in enumerate(columns)} for row in fetched]
            return columns, rows
        finally:
            conn.set_progress_handler(None, 0)


def execute_safely(req: ExecuteRequest, save_history: bool = True) -> ExecuteResponse:
    """
    Pipeline:
    1. sqlglot SQL Firewall
    2. Role-based Table Permissions
    3. Read-Only Execution (5s timeout)
    4. PII Masking
    5. Always write to audit_logs; write to query_history on SUCCESS
    """
    started = time.perf_counter()

    # 1. SQL Firewall
    fw = validate_and_rewrite_sql(req.sql, dialect=TARGET_DB_DIALECT)
    if not fw.ok or fw.ast is None or fw.safe_sql is None:
        elapsed_ms = int((time.perf_counter() - started) * 1000)
        _record_audit_log(
            role=req.role,
            question=req.question,
            sql=req.sql,
            status=fw.status,
            block_reason=fw.error,
            execution_ms=elapsed_ms,
        )
        return ExecuteResponse(
            status=fw.status,  # type: ignore[arg-type]
            history_id=None,
            executed_sql=None,
            columns=[],
            rows=[],
            masked_columns=[],
            row_count=0,
            execution_ms=elapsed_ms,
            error=fw.error,
        )

    # 2. Role Table Permissions
    perm = check_table_permissions(fw.ast, req.role)
    if not perm.ok:
        elapsed_ms = int((time.perf_counter() - started) * 1000)
        _record_audit_log(
            role=req.role,
            question=req.question,
            sql=req.sql,
            status=perm.status,
            block_reason=perm.error,
            execution_ms=elapsed_ms,
        )
        return ExecuteResponse(
            status=perm.status,  # type: ignore[arg-type]
            history_id=None,
            executed_sql=None,
            columns=[],
            rows=[],
            masked_columns=[],
            row_count=0,
            execution_ms=elapsed_ms,
            error=perm.error,
        )

    safe_sql = fw.safe_sql

    # 3. Read-Only Execution (with 5s timeout)
    try:
        columns, raw_rows = _execute_with_timeout(safe_sql)
    except sqlite3.OperationalError as exc:
        elapsed_ms = int((time.perf_counter() - started) * 1000)
        err_msg = (
            "Query execution timed out after 5 seconds."
            if "interrupted" in str(exc).lower()
            else str(exc)
        )
        _record_audit_log(
            role=req.role,
            question=req.question,
            sql=safe_sql,
            status="SQL_ERROR",
            block_reason=err_msg,
            execution_ms=elapsed_ms,
        )
        return ExecuteResponse(
            status="SQL_ERROR",
            history_id=None,
            executed_sql=safe_sql,
            columns=[],
            rows=[],
            masked_columns=[],
            row_count=0,
            execution_ms=elapsed_ms,
            error=err_msg,
        )
    except Exception as exc:
        elapsed_ms = int((time.perf_counter() - started) * 1000)
        err_msg = str(exc)
        _record_audit_log(
            role=req.role,
            question=req.question,
            sql=safe_sql,
            status="SQL_ERROR",
            block_reason=err_msg,
            execution_ms=elapsed_ms,
        )
        return ExecuteResponse(
            status="SQL_ERROR",
            history_id=None,
            executed_sql=safe_sql,
            columns=[],
            rows=[],
            masked_columns=[],
            row_count=0,
            execution_ms=elapsed_ms,
            error=err_msg,
        )

    # 4. PII Masking
    masked_indices = extract_masked_projection_indices(fw.ast, req.role)
    masked_aliases = collect_pii_aliases(fw.ast, req.role)
    masked_rows, masked_columns = apply_pii_masking(
        columns=columns,
        rows=raw_rows,
        role=req.role,
        masked_projection_indices=masked_indices,
        masked_aliases=masked_aliases,
    )
    elapsed_ms = int((time.perf_counter() - started) * 1000)

    # 5. Record query_history (on SUCCESS) and audit_logs (always)
    history_id: Optional[int] = None
    if save_history:
        history_id = _record_history(req, safe_sql, perm.tables_referenced)

    _record_audit_log(
        role=req.role,
        question=req.question,
        sql=safe_sql,
        status="SUCCESS",
        block_reason=None,
        execution_ms=elapsed_ms,
    )

    return ExecuteResponse(
        status="SUCCESS",
        history_id=history_id,
        executed_sql=safe_sql,
        columns=columns,
        rows=masked_rows,
        masked_columns=masked_columns,
        row_count=len(masked_rows),
        execution_ms=elapsed_ms,
        error=None,
    )


@router.post("/execute", response_model=ExecuteResponse)
def execute_query(req: ExecuteRequest) -> ExecuteResponse:
    return execute_safely(req, save_history=True)
