from __future__ import annotations

from typing import Any, Optional

from sqlglot import exp

from app.config import (
    ALWAYS_MASKED_KEYWORDS,
    MASK_VALUE,
    ROLE_CONDITIONAL_MASKED_KEYWORDS,
    RoleType,
)


def is_pii_column_name(column_name: str, role: RoleType) -> bool:
    """Return True if the column name must be masked for the given role."""
    lower = column_name.lower()
    if any(keyword in lower for keyword in ALWAYS_MASKED_KEYWORDS):
        return True
    for keyword, allowed_roles in ROLE_CONDITIONAL_MASKED_KEYWORDS.items():
        if keyword in lower and role not in allowed_roles:
            return True
    return False


def extract_masked_projection_indices(stmt: exp.Expression, role: RoleType) -> set[int]:
    """Identify outer SELECT projection indices that reference or alias a PII column."""
    masked_indices: set[int] = set()
    select_expr: Optional[exp.Select] = None
    if isinstance(stmt, exp.Select):
        select_expr = stmt
    elif isinstance(stmt, exp.Union):
        left = stmt.left
        if isinstance(left, exp.Select):
            select_expr = left

    if select_expr is None:
        return masked_indices

    for idx, projection in enumerate(select_expr.expressions):
        alias_or_name = projection.alias_or_name or ""
        if alias_or_name and is_pii_column_name(alias_or_name, role):
            masked_indices.add(idx)
            continue
        for col in projection.find_all(exp.Column):
            if col.name and is_pii_column_name(col.name, role):
                masked_indices.add(idx)
                break
    return masked_indices


def collect_pii_aliases(stmt: exp.Expression, role: RoleType) -> set[str]:
    """Collect any column aliases in subqueries/CTEs that derive from a PII column."""
    aliases: set[str] = set()
    for alias_node in stmt.find_all(exp.Alias):
        alias_name = alias_node.alias
        if not alias_name:
            continue
        for col in alias_node.find_all(exp.Column):
            if col.name and is_pii_column_name(col.name, role):
                aliases.add(alias_name.lower())
                break
    return aliases


def apply_pii_masking(
    columns: list[str],
    rows: list[dict[str, Any]],
    role: RoleType,
    masked_projection_indices: Optional[set[int]] = None,
    masked_aliases: Optional[set[str]] = None,
) -> tuple[list[dict[str, Any]], list[str]]:
    """Mask any PII columns in the result rows and return (masked_rows, masked_column_names)."""
    masked_indices = set(masked_projection_indices or set())
    alias_set = set(masked_aliases or set())
    masked_cols: list[str] = []

    for idx, col in enumerate(columns):
        if idx in masked_indices or col.lower() in alias_set or is_pii_column_name(col, role):
            if col not in masked_cols:
                masked_cols.append(col)

    if not masked_cols:
        return rows, []

    masked_set = set(masked_cols)
    masked_rows: list[dict[str, Any]] = []
    for row in rows:
        new_row = dict(row)
        for col in masked_set:
            if col in new_row and new_row[col] is not None:
                new_row[col] = MASK_VALUE
        masked_rows.append(new_row)

    return masked_rows, masked_cols
