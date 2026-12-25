from __future__ import annotations

from fastapi import APIRouter, Query

from app.db.app_db import get_meta_connection
from app.schemas import AuditLogItem

router = APIRouter(prefix="/api", tags=["audit"])


@router.get("/audit-logs", response_model=list[AuditLogItem])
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
