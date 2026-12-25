from __future__ import annotations

import json
import sqlite3
import uuid
from typing import Optional

from fastapi import APIRouter, HTTPException, Query

from app.config import RoleType
from app.db.app_db import get_meta_connection
from app.routers.execute import execute_safely
from app.schemas import (
    ChartConfig,
    ExecuteRequest,
    ExecuteResponse,
    HistoryItem,
    HistoryPatchRequest,
    ReportResponse,
)

router = APIRouter(prefix="/api", tags=["history"])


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


@router.get("/history", response_model=list[HistoryItem])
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


@router.patch("/history/{history_id}", response_model=HistoryItem)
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
            share_token = str(uuid.uuid4())

        conn.execute(
            "UPDATE query_history SET is_saved = ?, share_token = ? WHERE id = ?",
            (is_saved, share_token, history_id),
        )
        updated = conn.execute(
            "SELECT * FROM query_history WHERE id = ?",
            (history_id,),
        ).fetchone()
    return _row_to_history_item(updated)


@router.post("/history/{history_id}/rerun", response_model=ExecuteResponse)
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
    resp = execute_safely(exec_req, save_history=False)
    resp.history_id = item.id
    return resp


@router.get("/reports/{token}", response_model=ReportResponse)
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
    exec_resp = execute_safely(exec_req, save_history=False)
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
