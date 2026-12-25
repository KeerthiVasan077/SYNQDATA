from __future__ import annotations

from dataclasses import dataclass
from typing import Any, Optional

import sqlglot
from sqlglot import exp
from sqlglot.errors import ParseError

from app.config import (
    ALL_BUSINESS_TABLES,
    ALWAYS_MASKED_KEYWORDS,
    MASK_VALUE,
    MAX_ROW_LIMIT,
    ROLE_CONDITIONAL_MASKED_KEYWORDS,
    ROLE_TABLES,
    RoleType,
)

DISALLOWED_AST_NODES: tuple[type[exp.Expression], ...] = (
    exp.Insert,
    exp.Update,
    exp.Delete,
    exp.Drop,
    exp.Alter,
    exp.Create,
    exp.Command,
    exp.Pragma,
    exp.Into,
    exp.Lock,
    exp.Commit,
    exp.Rollback,
    exp.Transaction,
    exp.Merge,
    exp.Set,
    exp.Use,
    exp.Grant,
    exp.Revoke,
)

DISALLOWED_FUNCTIONS: set[str] = {
    "load_extension",
    "fts3_tokenizer",
    "eval",
    "writefile",
    "edit",
    "sql_execute",
    "attach",
}


@dataclass
class FirewallResult:
    ok: bool
    status: str  # "OK" | "BLOCKED_SECURITY" | "BLOCKED_PERMISSION" | "SQL_ERROR"
    safe_sql: Optional[str] = None
    tables_referenced: list[str] | None = None
    masked_projection_indices: set[int] | None = None
    masked_aliases: set[str] | None = None
    error: Optional[str] = None


def is_pii_column_name(column_name: str, role: RoleType) -> bool:
    """Return True if the column name must be masked for the given role."""
    lower = column_name.lower()
    if any(keyword in lower for keyword in ALWAYS_MASKED_KEYWORDS):
        return True
    for keyword, allowed_roles in ROLE_CONDITIONAL_MASKED_KEYWORDS.items():
        if keyword in lower and role not in allowed_roles:
            return True
    return False


def _collect_cte_names(tree: exp.Expression) -> set[str]:
    cte_names: set[str] = set()
    for cte in tree.find_all(exp.CTE):
        alias = cte.alias_or_name
        if alias:
            cte_names.add(alias.lower())
    return cte_names


def _extract_masked_projection_indices(tree: exp.Expression, role: RoleType) -> set[int]:
    """Identify outer SELECT projection indices that reference or alias a PII column."""
    masked_indices: set[int] = set()
    select_expr: Optional[exp.Select] = None
    if isinstance(tree, exp.Select):
        select_expr = tree
    elif isinstance(tree, exp.Union):
        left = tree.left
        if isinstance(left, exp.Select):
            select_expr = left

    if select_expr is None:
        return masked_indices


def _collect_pii_aliases(tree: exp.Expression, role: RoleType) -> set[str]:
    """Collect any column aliases anywhere in the query that derive from a PII column."""
    aliases: set[str] = set()
    for alias_node in tree.find_all(exp.Alias):
        alias_name = alias_node.alias
        if not alias_name:
            continue
        for col in alias_node.find_all(exp.Column):
            if col.name and is_pii_column_name(col.name, role):
                aliases.add(alias_name.lower())
                break
    return aliases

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


def _collect_pii_aliases(tree: exp.Expression, role: RoleType) -> set[str]:
    """Collect any column aliases anywhere in the query that derive from a PII column."""
    aliases: set[str] = set()
    for alias_node in tree.find_all(exp.Alias):
        alias_name = alias_node.alias
        if not alias_name:
            continue
        for col in alias_node.find_all(exp.Column):
            if col.name and is_pii_column_name(col.name, role):
                aliases.add(alias_name.lower())
                break
    return aliases


def _enforce_limit(tree: exp.Expression, max_limit: int = MAX_ROW_LIMIT) -> exp.Expression:
    """Ensure the outermost query enforces at most `max_limit` rows."""
    limit_node = tree.args.get("limit")
    if limit_node is None:
        if isinstance(tree, (exp.Select, exp.Union)):
            return tree.limit(max_limit)
        return tree

    limit_expr = limit_node.expression
    if isinstance(limit_expr, exp.Literal) and limit_expr.is_int:
        try:
            requested = int(limit_expr.this)
            if 0 <= requested <= max_limit:
                return tree
        except ValueError:
            pass

    if isinstance(tree, (exp.Select, exp.Union)):
        return tree.limit(max_limit)
    return tree


def validate_and_rewrite_sql(sql: str, role: RoleType, dialect: str = "sqlite") -> FirewallResult:
    """
    Validate SQL through the sqlglot firewall:
    1. Parse single statement.
    2. Require read-only SELECT / UNION (including CTEs).
    3. Block dangerous AST nodes, system tables, cross-DB qualifiers, and dangerous functions.
    4. Enforce role-based table allow-list.
    5. Auto-apply LIMIT 100.
    6. Detect masked projection indices.
    """
    stripped = (sql or "").strip()
    if not stripped:
        return FirewallResult(ok=False, status="SQL_ERROR", error="SQL query cannot be empty.")

    try:
        expressions = sqlglot.parse(stripped, read=dialect)
    except ParseError as exc:
        return FirewallResult(ok=False, status="SQL_ERROR", error=f"SQL syntax error: {exc}")

    valid_expressions = [expr for expr in expressions if expr is not None]
    if len(valid_expressions) != 1:
        return FirewallResult(
            ok=False,
            status="BLOCKED_SECURITY",
            error="Multiple SQL statements or empty statements are not allowed.",
        )

    tree = valid_expressions[0]

    # Top-level must be a SELECT or set operation (UNION/INTERSECT/EXCEPT)
    if not isinstance(tree, (exp.Select, exp.Union, exp.Intersect, exp.Except)):
        return FirewallResult(
            ok=False,
            status="BLOCKED_SECURITY",
            error=f"Statement type '{type(tree).__name__}' is blocked. Only read-only SELECT queries are permitted.",
        )

    # Walk full AST for disallowed nodes and functions
    for node in tree.walk():
        if isinstance(node, DISALLOWED_AST_NODES):
            return FirewallResult(
                ok=False,
                status="BLOCKED_SECURITY",
                error=f"Disallowed SQL construct '{type(node).__name__}' detected.",
            )
        if isinstance(node, exp.Anonymous):
            fn_name = (node.name or "").lower()
            if fn_name in DISALLOWED_FUNCTIONS or fn_name.startswith(("pragma_", "sqlite_")):
                return FirewallResult(
                    ok=False,
                    status="BLOCKED_SECURITY",
                    error=f"Function '{fn_name}' is blocked by security policy.",
                )
        if isinstance(node, exp.Func):
            fn_sql = node.sql_name().lower() if hasattr(node, "sql_name") else ""
            if fn_sql in DISALLOWED_FUNCTIONS or fn_sql.startswith(("pragma_", "sqlite_")):
                return FirewallResult(
                    ok=False,
                    status="BLOCKED_SECURITY",
                    error=f"Function '{fn_sql}' is blocked by security policy.",
                )

    cte_names = _collect_cte_names(tree)
    allowed_tables = set(ROLE_TABLES[role])
    referenced_tables: list[str] = []
    seen_tables: set[str] = set()

    for table_node in tree.find_all(exp.Table):
        db_qual = (table_node.db or "").lower()
        catalog_qual = (table_node.catalog or "").lower()
        table_name = (table_node.name or "").lower()

        if catalog_qual or (db_qual and db_qual != "main"):
            return FirewallResult(
                ok=False,
                status="BLOCKED_SECURITY",
                error=f"Cross-database or schema-qualified access '{table_node.sql()}' is blocked.",
            )

        if not table_name:
            continue

        if table_name.startswith("sqlite_") or table_name.startswith("pragma_"):
            return FirewallResult(
                ok=False,
                status="BLOCKED_SECURITY",
                error=f"Access to system table '{table_name}' is blocked by security policy.",
            )

        if table_name in cte_names:
            continue

        if table_name not in seen_tables:
            seen_tables.add(table_name)
            referenced_tables.append(table_name)

        if table_name in ALL_BUSINESS_TABLES and table_name not in allowed_tables:
            return FirewallResult(
                ok=False,
                status="BLOCKED_PERMISSION",
                error=(
                    f"Role '{role}' does not have permission to access table '{table_name}'. "
                    f"Allowed tables: {', '.join(ROLE_TABLES[role])}."
                ),
            )

    masked_indices = _extract_masked_projection_indices(tree, role)
    masked_aliases = _collect_pii_aliases(tree, role)
    rewritten = _enforce_limit(tree, MAX_ROW_LIMIT)
    safe_sql = rewritten.sql(dialect=dialect)

    return FirewallResult(
        ok=True,
        status="OK",
        safe_sql=safe_sql,
        tables_referenced=referenced_tables,
        masked_projection_indices=masked_indices,
        masked_aliases=masked_aliases,
    )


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
