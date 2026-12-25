from __future__ import annotations

from dataclasses import dataclass, field
from typing import Optional

from sqlglot import exp

from app.config import ALL_BUSINESS_TABLES, ROLE_PERMISSIONS, RoleType


@dataclass
class PermissionResult:
    ok: bool
    status: str  # "OK" | "BLOCKED_PERMISSION"
    tables_referenced: list[str] = field(default_factory=list)
    error: Optional[str] = None


def collect_cte_names(stmt: exp.Expression) -> set[str]:
    """Return lowercase CTE alias names defined in WITH clauses."""
    cte_names: set[str] = set()
    for cte in stmt.find_all(exp.CTE):
        alias = cte.alias_or_name
        if alias:
            cte_names.add(alias.lower())
    return cte_names


def check_table_permissions(stmt: exp.Expression, role: RoleType) -> PermissionResult:
    """
    Extract all real table names from the sqlglot AST (excluding CTE aliases)
    and verify every referenced table is permitted for `role`.
    """
    cte_names = collect_cte_names(stmt)
    allowed_tables = set(ROLE_PERMISSIONS[role])

    referenced_tables: list[str] = []
    seen_tables: set[str] = set()

    for table_node in stmt.find_all(exp.Table):
        table_name = (table_node.name or "").lower()
        if not table_name or table_name in cte_names:
            continue

        if table_name not in seen_tables:
            seen_tables.add(table_name)
            referenced_tables.append(table_name)

        if table_name in ALL_BUSINESS_TABLES and table_name not in allowed_tables:
            return PermissionResult(
                ok=False,
                status="BLOCKED_PERMISSION",
                tables_referenced=referenced_tables,
                error=(
                    f"Role '{role}' does not have permission to access restricted table '{table_name}'. "
                    f"Allowed tables: {', '.join(ROLE_PERMISSIONS[role])}."
                ),
            )

    return PermissionResult(
        ok=True,
        status="OK",
        tables_referenced=referenced_tables,
    )
