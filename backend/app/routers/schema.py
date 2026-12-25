from __future__ import annotations

from fastapi import APIRouter, Query

from app.config import ROLE_PERMISSIONS, RoleType
from app.db.target_db import get_target_adapter
from app.schemas import SchemaResponse

router = APIRouter(prefix="/api", tags=["schema"])


@router.get("/schema", response_model=SchemaResponse)
def get_schema(role: RoleType = Query(...)) -> SchemaResponse:
    allowed_tables = ROLE_PERMISSIONS[role]
    adapter = get_target_adapter()
    schema_text = adapter.get_table_ddl(allowed_tables)
    return SchemaResponse(
        role=role,
        allowed_tables=allowed_tables,
        schema_text=schema_text,
    )
