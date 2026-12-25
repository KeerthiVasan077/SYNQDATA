from __future__ import annotations

from typing import Any, Literal, Optional

from pydantic import BaseModel, Field

from app.config import RoleType

ExecutionStatus = Literal["SUCCESS", "BLOCKED_SECURITY", "BLOCKED_PERMISSION", "SQL_ERROR"]
ChartType = Literal["bar", "line", "pie", "kpi", "table"]


class ChartConfig(BaseModel):
    chart_type: ChartType = "table"
    x_axis: Optional[str] = None
    y_axis: Optional[str] = None


class SchemaResponse(BaseModel):
    role: RoleType
    allowed_tables: list[str]
    schema_text: str


class ExecuteRequest(BaseModel):
    role: RoleType
    question: str = Field(..., min_length=1)
    sql: str = Field(..., min_length=1)
    explanation: str = ""
    tables_used: list[str] = Field(default_factory=list)
    columns_used: list[str] = Field(default_factory=list)
    chart_config: ChartConfig = Field(default_factory=ChartConfig)


class ExecuteResponse(BaseModel):
    status: ExecutionStatus
    history_id: Optional[int] = None
    executed_sql: Optional[str] = None
    columns: list[str] = Field(default_factory=list)
    rows: list[dict[str, Any]] = Field(default_factory=list)
    masked_columns: list[str] = Field(default_factory=list)
    row_count: int = 0
    execution_ms: int = 0
    error: Optional[str] = None


class GlossaryCreateRequest(BaseModel):
    term: str = Field(..., min_length=1, max_length=120)
    definition: str = Field(..., min_length=1, max_length=1000)
    sql_rule: str = Field(..., min_length=1, max_length=1000)


class GlossaryItem(BaseModel):
    id: int
    term: str
    definition: str
    sql_rule: str
    created_at: str


class HistoryItem(BaseModel):
    id: int
    role: RoleType
    question: str
    sql: str
    explanation: str
    tables_used: list[str]
    columns_used: list[str]
    chart_config: ChartConfig
    is_saved: bool
    share_token: Optional[str] = None
    created_at: str


class HistoryPatchRequest(BaseModel):
    is_saved: Optional[bool] = None
    generate_share_token: Optional[bool] = None


class ReportResponse(BaseModel):
    history_id: int
    role: RoleType
    question: str
    sql: str
    explanation: str
    tables_used: list[str]
    columns_used: list[str]
    chart_config: ChartConfig
    share_token: str
    created_at: str
    status: ExecutionStatus
    executed_sql: Optional[str] = None
    columns: list[str] = Field(default_factory=list)
    rows: list[dict[str, Any]] = Field(default_factory=list)
    masked_columns: list[str] = Field(default_factory=list)
    row_count: int = 0
    execution_ms: int = 0
    error: Optional[str] = None


class AuditLogItem(BaseModel):
    id: int
    role: str
    question: str
    sql: str
    status: str
    block_reason: Optional[str] = None
    execution_ms: int
    created_at: str
