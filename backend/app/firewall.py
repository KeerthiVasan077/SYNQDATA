from __future__ import annotations

from dataclasses import dataclass
from typing import Optional

from app.config import RoleType, TARGET_DB_DIALECT
from app.security.permissions import check_table_permissions
from app.security.pii_masker import (
    apply_pii_masking,
    collect_pii_aliases,
    extract_masked_projection_indices,
    is_pii_column_name,
)
from app.security.sql_firewall import validate_and_rewrite_sql as _fw_validate


@dataclass
class FirewallResult:
    ok: bool
    status: str
    safe_sql: Optional[str] = None
    tables_referenced: list[str] | None = None
    masked_projection_indices: set[int] | None = None
    masked_aliases: set[str] | None = None
    error: Optional[str] = None


def validate_and_rewrite_sql(
    sql: str,
    role: RoleType,
    dialect: str = TARGET_DB_DIALECT,
) -> FirewallResult:
    fw = _fw_validate(sql, dialect=dialect)
    if not fw.ok or fw.ast is None:
        return FirewallResult(ok=False, status=fw.status, error=fw.error)

    perm = check_table_permissions(fw.ast, role)
    if not perm.ok:
        return FirewallResult(ok=False, status=perm.status, error=perm.error)

    return FirewallResult(
        ok=True,
        status="OK",
        safe_sql=fw.safe_sql,
        tables_referenced=perm.tables_referenced,
        masked_projection_indices=extract_masked_projection_indices(fw.ast, role),
        masked_aliases=collect_pii_aliases(fw.ast, role),
    )


__all__ = [
    "FirewallResult",
    "validate_and_rewrite_sql",
    "apply_pii_masking",
    "is_pii_column_name",
]
