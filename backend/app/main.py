from __future__ import annotations

import json
import secrets
import sqlite3
import time
from contextlib import asynccontextmanager
from typing import Optional

from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware

from app.config import CORS_ORIGINS, ROLE_TABLES, RoleType, TARGET_DB_DIALECT
from app.db import get_meta_connection, get_target_adapter, init_meta_db
from app.firewall import apply_pii_masking, validate_and_rewrite_sql
from app.schemas import (
    AuditLogItem,
    ChartConfig,
    ExecuteRequest,
    ExecuteResponse,
    GlossaryCreateRequest,
    GlossaryItem,
    HistoryItem,
    HistoryPatchRequest,
    ReportResponse,
    SchemaResponse,
)
from app.seed import seed_business_db


@asynccontextmanager
async def lifespan(_app: FastAPI):
    seed_business_db(force=False)
    init_meta_db()
    yield


app = FastAPI(
    title="Talk-to-Your-Database Backend",
    description="Read-only database execution, sqlglot firewall, RBAC, PII masking, and metadata service.",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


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


def _execute_safely(req: ExecuteRequest, save_history: bool = True) -> ExecuteResponse:
    started = time.perf_counter()
    firewall_result = validate_and_rewrite_sql(req.sql, req.role, dialect=TARGET_DB_DIALECT)

    if not firewall_result.ok or firewall_result.safe_sql is None:
        elapsed_ms = int((time.perf_counter() - started) * 1000)
        _record_audit_log(
            role=req.role,
            question=req.question,
            sql=req.sql,
            status=firewall_result.status,
            block_reason=firewall_result.error,
            execution_ms=elapsed_ms,
        )
        return ExecuteResponse(
            status=firewall_result.status,  # type: ignore[arg-type]
            history_id=None,
            executed_sql=None,
            columns=[],
            rows=[],
            masked_columns=[],
            row_count=0,
            execution_ms=elapsed_ms,
            error=firewall_result.error,
        )

    safe_sql = firewall_result.safe_sql
    adapter = get_target_adapter()

    try:
        columns, raw_rows = adapter.execute_readonly(safe_sql)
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

    masked_rows, masked_columns = apply_pii_masking(
        columns=columns,
        rows=raw_rows,
        role=req.role,
        masked_projection_indices=firewall_result.masked_projection_indices,
        masked_aliases=firewall_result.masked_aliases,
    )
    elapsed_ms = int((time.perf_counter() - started) * 1000)

    history_id: Optional[int] = None
    if save_history:
        history_id = _record_history(req, safe_sql, firewall_result.tables_referenced or [])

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


def _row_to_history_item(row: sqlite3.Row) -> HistoryItem:
    return HistoryItem(
        id=row["id"],
        role=row["role"],
        question=row["question"],
        sql=row["sql"],
        explanation=row["explanation"],
        tables_used=json.loads(row["tables_used_json"] or "[]"),
        columns_used=json.loads(row["columns_used_json"] or "[]"),
        chart_config=ChartConfig(**json.loads(row["chart_config_json"] or "{}")),
        is_saved=bool(row["is_saved"]),
        share_token=row["share_token"],
        created_at=row["created_at"],
    )


@app.get("/health")
def health_check() -> dict[str, str]:
    return {"status": "ok", "dialect": TARGET_DB_DIALECT}


@app.get("/api/schema", response_model=SchemaResponse)
def get_schema(role: RoleType = Query(...)) -> SchemaResponse:
    allowed_tables = ROLE_TABLES[role]
    adapter = get_target_adapter()
    schema_text = adapter.get_table_ddl(allowed_tables)
    return SchemaResponse(
        role=role,
        allowed_tables=allowed_tables,
        schema_text=schema_text,
    )


@app.post("/api/execute", response_model=ExecuteResponse)
def execute_query(req: ExecuteRequest) -> ExecuteResponse:
    return _execute_safely(req, save_history=True)


@app.get("/api/glossary", response_model=list[GlossaryItem])
def list_glossary() -> list[GlossaryItem]:
    with get_meta_connection() as conn:
        rows = conn.execute(
            "SELECT id, term, definition, sql_rule, created_at FROM business_glossary ORDER BY id DESC"
        ).fetchall()
    return [GlossaryItem(**dict(row)) for row in rows]


@app.post("/api/glossary", response_model=GlossaryItem, status_code=201)
def create_glossary_item(req: GlossaryCreateRequest) -> GlossaryItem:
    with get_meta_connection() as conn:
        try:
            cursor = conn.execute(
                """
                INSERT INTO business_glossary (term, definition, sql_rule)
                VALUES (?, ?, ?)
                """,
                (req.term.strip(), req.definition.strip(), req.sql_rule.strip()),
            )
        except sqlite3.IntegrityError:
            raise HTTPException(status_code=409, detail=f"Glossary term '{req.term.strip()}' already exists.")
        row = conn.execute(
            "SELECT id, term, definition, sql_rule, created_at FROM business_glossary WHERE id = ?",
            (cursor.lastrowid,),
        ).fetchone()
    return GlossaryItem(**dict(row))


@app.delete("/api/glossary/{item_id}")
def delete_glossary_item(item_id: int) -> dict[str, bool]:
    with get_meta_connection() as conn:
        cursor = conn.execute("DELETE FROM business_glossary WHERE id = ?", (item_id,))
        if cursor.rowcount == 0:
            raise HTTPException(status_code=404, detail="Glossary item not found.")
    return {"deleted": True}


@app.get("/api/history", response_model=list[HistoryItem])
def list_history(
    role: Optional[RoleType] = Query(default=None),
    saved_only: bool = Query(default=False),
) -> list[HistoryItem]:
    clauses: list[str] = []
    params: list[object] = []
    if role is not None:
        clauses.append("role = ?")
        params.append(role)
    if saved_only:
        clauses.append("is_saved = 1")

    where_sql = f"WHERE {' AND '.join(clauses)}" if clauses else ""
    with get_meta_connection() as conn:
        rows = conn.execute(
            f"""
            SELECT id, role, question, sql, explanation,
                   tables_used_json, columns_used_json, chart_config_json,
                   is_saved, share_token, created_at
            FROM query_history
            {where_sql}
            ORDER BY id DESC
            LIMIT 100
            """,
            params,
        ).fetchall()
    return [_row_to_history_item(row) for row in rows]


@app.patch("/api/history/{history_id}", response_model=HistoryItem)
def patch_history(history_id: int, req: HistoryPatchRequest) -> HistoryItem:
    with get_meta_connection() as conn:
        row = conn.execute(
            "SELECT * FROM query_history WHERE id = ?",
            (history_id,),
        ).fetchone()
        if row is None:
            raise HTTPException(status_code=404, detail="History record not found.")

        is_saved = int(req.is_saved) if req.is_saved is not None else row["is_saved"]
        share_token = row["share_token"]
        if req.generate_share_token and not share_token:
            share_token = secrets.token_urlsafe(16)

        conn.execute(
            "UPDATE query_history SET is_saved = ?, share_token = ? WHERE id = ?",
            (is_saved, share_token, history_id),
        )
        updated = conn.execute(
            "SELECT * FROM query_history WHERE id = ?",
            (history_id,),
        ).fetchone()
    return _row_to_history_item(updated)


@app.post("/api/history/{history_id}/rerun", response_model=ExecuteResponse)
def rerun_history(history_id: int) -> ExecuteResponse:
    with get_meta_connection() as conn:
        row = conn.execute(
            "SELECT * FROM query_history WHERE id = ?",
            (history_id,),
        ).fetchone()
        if row is None:
            raise HTTPException(status_code=404, detail="History record not found.")

    item = _row_to_history_item(row)
    exec_req = ExecuteRequest(
        role=item.role,
        question=item.question,
        sql=item.sql,
        explanation=item.explanation,
        tables_used=item.tables_used,
        columns_used=item.columns_used,
        chart_config=item.chart_config,
    )
    resp = _execute_safely(exec_req, save_history=False)
    resp.history_id = item.id
    return resp


@app.get("/api/reports/{token}", response_model=ReportResponse)
def get_shared_report(token: str) -> ReportResponse:
    with get_meta_connection() as conn:
        row = conn.execute(
            "SELECT * FROM query_history WHERE share_token = ?",
            (token,),
        ).fetchone()
        if row is None:
            raise HTTPException(status_code=404, detail="Shared report not found.")

    item = _row_to_history_item(row)
    exec_req = ExecuteRequest(
        role=item.role,
        question=item.question,
        sql=item.sql,
        explanation=item.explanation,
        tables_used=item.tables_used,
        columns_used=item.columns_used,
        chart_config=item.chart_config,
    )
    exec_resp = _execute_safely(exec_req, save_history=False)
    return ReportResponse(
        history_id=item.id,
        role=item.role,
        question=item.question,
        sql=item.sql,
        explanation=item.explanation,
        tables_used=item.tables_used,
        columns_used=item.columns_used,
        chart_config=item.chart_config,
        share_token=item.share_token or token,
        created_at=item.created_at,
        status=exec_resp.status,
        executed_sql=exec_resp.executed_sql,
        columns=exec_resp.columns,
        rows=exec_resp.rows,
        masked_columns=exec_resp.masked_columns,
        row_count=exec_resp.row_count,
        execution_ms=exec_resp.execution_ms,
        error=exec_resp.error,
    )


@app.get("/api/audit-logs", response_model=list[AuditLogItem])
def list_audit_logs(limit: int = Query(default=50, ge=1, le=500)) -> list[AuditLogItem]:
    with get_meta_connection() as conn:
        rows = conn.execute(
            """
            SELECT id, role, question, sql, status, block_reason, execution_ms, created_at
            FROM audit_logs
            ORDER BY id DESC
            LIMIT ?
            """,
            (limit,),
        ).fetchall()
    return [AuditLogItem(**dict(row)) for row in rows]
