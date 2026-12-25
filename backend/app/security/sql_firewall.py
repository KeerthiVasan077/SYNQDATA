from __future__ import annotations

from dataclasses import dataclass
from typing import Optional

import sqlglot
from sqlglot import exp
from sqlglot.errors import ParseError

from app.config import DEFAULT_LIMIT

_RAW_FORBIDDEN_NODE_NAMES: tuple[str, ...] = (
    "Drop",
    "Delete",
    "Update",
    "Insert",
    "Alter",
    "Create",
    "Command",
    "Pragma",
    "Attach",
    "Into",
    "Lock",
    "Commit",
    "Rollback",
    "Transaction",
    "Merge",
    "Set",
    "Use",
    "Grant",
    "Revoke",
)

FORBIDDEN_AST_NODES: tuple[type[exp.Expression], ...] = tuple(
    node_cls
    for name in _RAW_FORBIDDEN_NODE_NAMES
    if (node_cls := getattr(exp, name, None)) is not None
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
    status: str  # "OK" | "BLOCKED_SECURITY" | "SQL_ERROR"
    ast: Optional[exp.Expression] = None
    safe_sql: Optional[str] = None
    error: Optional[str] = None


def _enforce_limit(tree: exp.Expression, max_limit: int = DEFAULT_LIMIT) -> exp.Expression:
    """Attach LIMIT 100 via sqlglot AST if missing or greater than max_limit."""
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


def validate_and_rewrite_sql(sql: str, dialect: str = "sqlite") -> FirewallResult:
    """
    sqlglot AST SQL Firewall:
    - Parse with sqlglot.parse(sql, dialect="sqlite").
    - Reject empty or >1 statements (chained ';' injection).
    - Reject if root AST node is not exp.Select or exp.Union.
    - Walk full AST and reject any forbidden node, system table/function, or cross-db qualifier.
    - Auto-attach .limit(100) if no LIMIT clause is present.
    """
    stripped = (sql or "").strip()
    if not stripped:
        return FirewallResult(ok=False, status="SQL_ERROR", error="SQL query cannot be empty.")

    try:
        statements = sqlglot.parse(stripped, dialect=dialect)
    except ParseError as exc:
        return FirewallResult(ok=False, status="SQL_ERROR", error=f"SQL syntax error: {exc}")

    valid_statements = [stmt for stmt in statements if stmt is not None]
    if len(valid_statements) != 1:
        return FirewallResult(
            ok=False,
            status="BLOCKED_SECURITY",
            error="Multiple SQL statements or empty statements are not allowed.",
        )

    stmt = valid_statements[0]
    if not isinstance(stmt, (exp.Select, exp.Union)):
        return FirewallResult(
            ok=False,
            status="BLOCKED_SECURITY",
            error=f"Statement type '{type(stmt).__name__}' is blocked. Only read-only SELECT queries are permitted.",
        )

    for node in stmt.walk():
        if isinstance(node, FORBIDDEN_AST_NODES):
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

    for table_node in stmt.find_all(exp.Table):
        db_qual = (table_node.db or "").lower()
        catalog_qual = (table_node.catalog or "").lower()
        table_name = (table_node.name or "").lower()

        if catalog_qual or (db_qual and db_qual != "main"):
            return FirewallResult(
                ok=False,
                status="BLOCKED_SECURITY",
                error=f"Cross-database or schema-qualified access '{table_node.sql()}' is blocked.",
            )
        if table_name.startswith("sqlite_") or table_name.startswith("pragma_"):
            return FirewallResult(
                ok=False,
                status="BLOCKED_SECURITY",
                error=f"Access to system table '{table_name}' is blocked by security policy.",
            )

    rewritten = _enforce_limit(stmt, DEFAULT_LIMIT)
    safe_sql = rewritten.sql(dialect=dialect)

    return FirewallResult(
        ok=True,
        status="OK",
        ast=rewritten,
        safe_sql=safe_sql,
    )
