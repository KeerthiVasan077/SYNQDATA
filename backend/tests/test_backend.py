from __future__ import annotations

import sqlite3
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app import config, db, seed
from app.main import app


@pytest.fixture()
def client(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    data_dir = tmp_path / "data"
    target_db = data_dir / "business.db"
    meta_db = data_dir / "app_meta.db"

    monkeypatch.setattr(config, "DATA_DIR", data_dir)
    monkeypatch.setattr(config, "TARGET_DB_PATH", target_db)
    monkeypatch.setattr(config, "META_DB_PATH", meta_db)

    monkeypatch.setattr(db, "DATA_DIR", data_dir)
    monkeypatch.setattr(db, "TARGET_DB_PATH", target_db)
    monkeypatch.setattr(db, "META_DB_PATH", meta_db)

    monkeypatch.setattr(seed, "DATA_DIR", data_dir)
    monkeypatch.setattr(seed, "TARGET_DB_PATH", target_db)

    seed.seed_business_db(target_db, force=True)
    db.init_meta_db()

    with TestClient(app) as test_client:
        yield test_client


def test_schema_role_isolation(client: TestClient) -> None:
    sales = client.get("/api/schema?role=sales").json()
    assert sales["allowed_tables"] == ["products", "customers", "orders", "order_items"]
    assert "CREATE TABLE products" in sales["schema_text"]
    assert "CREATE TABLE employees" not in sales["schema_text"]

    hr = client.get("/api/schema?role=hr").json()
    assert hr["allowed_tables"] == ["departments", "employees", "attendance"]
    assert "CREATE TABLE employees" in hr["schema_text"]
    assert "CREATE TABLE orders" not in hr["schema_text"]

    finance = client.get("/api/schema?role=finance").json()
    assert finance["allowed_tables"] == ["invoices", "expenses", "monthly_targets", "orders", "departments"]

    admin = client.get("/api/schema?role=admin").json()
    assert len(admin["allowed_tables"]) == 10


def test_execute_success_auto_limit_and_pii_masking(client: TestClient) -> None:
    resp = client.post(
        "/api/execute",
        json={
            "role": "sales",
            "question": "List customers with contact info",
            "sql": "SELECT id, full_name, email, phone, city FROM customers ORDER BY id",
            "explanation": "Lists customers",
            "tables_used": ["customers"],
            "columns_used": ["customers.id", "customers.full_name", "customers.email", "customers.phone", "customers.city"],
            "chart_config": {"chart_type": "table"},
        },
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["status"] == "SUCCESS"
    assert data["history_id"] is not None
    assert "LIMIT 100" in data["executed_sql"]
    assert set(data["masked_columns"]) == {"email", "phone"}
    assert data["row_count"] > 0
    assert data["rows"][0]["email"] == "***MASKED***"
    assert data["rows"][0]["phone"] == "***MASKED***"
    assert data["rows"][0]["full_name"] == "Aarav Sharma"


def test_execute_aliased_and_cte_pii_masking(client: TestClient) -> None:
    resp = client.post(
        "/api/execute",
        json={
            "role": "sales",
            "question": "Customer emails aliased",
            "sql": "WITH cte AS (SELECT full_name, email AS contact_info FROM customers) SELECT full_name, contact_info FROM cte",
            "explanation": "Tests alias masking",
            "tables_used": ["customers"],
            "columns_used": ["customers.full_name", "customers.email"],
            "chart_config": {"chart_type": "table"},
        },
    )
    data = resp.json()
    assert data["status"] == "SUCCESS"
    assert "contact_info" in data["masked_columns"]
    assert data["rows"][0]["contact_info"] == "***MASKED***"


def test_salary_visibility_by_role(client: TestClient) -> None:
    hr_resp = client.post(
        "/api/execute",
        json={
            "role": "hr",
            "question": "Employee salaries",
            "sql": "SELECT full_name, email, salary FROM employees ORDER BY salary DESC",
            "explanation": "Lists employee salaries for HR",
            "tables_used": ["employees"],
            "columns_used": ["employees.full_name", "employees.email", "employees.salary"],
            "chart_config": {"chart_type": "bar", "x_axis": "full_name", "y_axis": "salary"},
        },
    ).json()
    assert hr_resp["status"] == "SUCCESS"
    assert hr_resp["masked_columns"] == ["email"]
    assert isinstance(hr_resp["rows"][0]["salary"], (int, float))
    assert hr_resp["rows"][0]["email"] == "***MASKED***"

    sales_salary_alias = client.post(
        "/api/execute",
        json={
            "role": "sales",
            "question": "Try to expose salary alias",
            "sql": "SELECT name, unit_price AS salary FROM products",
            "explanation": "Checks salary column masking for non-HR",
            "tables_used": ["products"],
            "columns_used": ["products.name", "products.unit_price"],
            "chart_config": {"chart_type": "table"},
        },
    ).json()
    assert sales_salary_alias["status"] == "SUCCESS"
    assert sales_salary_alias["masked_columns"] == ["salary"]
    assert sales_salary_alias["rows"][0]["salary"] == "***MASKED***"


@pytest.mark.parametrize(
    "malicious_sql",
    [
        "DROP TABLE orders",
        "DELETE FROM customers WHERE id = 1",
        "UPDATE products SET unit_price = 0",
        "INSERT INTO products (id, name, category, unit_price, stock_qty) VALUES (99, 'x', 'y', 1, 1)",
        "PRAGMA table_info(employees)",
        "ATTACH DATABASE 'evil.db' AS evil",
        "SELECT * FROM products; DROP TABLE products",
        "SELECT * FROM sqlite_master",
        "SELECT * FROM pragma_table_info('employees')",
    ],
)
def test_firewall_blocks_security_threats(client: TestClient, malicious_sql: str) -> None:
    resp = client.post(
        "/api/execute",
        json={
            "role": "admin",
            "question": "Security test",
            "sql": malicious_sql,
            "explanation": "Malicious query",
            "tables_used": [],
            "columns_used": [],
            "chart_config": {"chart_type": "table"},
        },
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["status"] == "BLOCKED_SECURITY"
    assert data["history_id"] is None


def test_role_permission_blocks(client: TestClient) -> None:
    # Sales cannot read employees
    resp = client.post(
        "/api/execute",
        json={
            "role": "sales",
            "question": "Show employee salaries",
            "sql": "SELECT full_name, salary FROM employees",
            "explanation": "Unauthorized table",
            "tables_used": ["employees"],
            "columns_used": [],
            "chart_config": {"chart_type": "table"},
        },
    ).json()
    assert resp["status"] == "BLOCKED_PERMISSION"

    # CTE hiding unauthorized table must still be blocked
    cte_resp = client.post(
        "/api/execute",
        json={
            "role": "hr",
            "question": "Hidden orders access",
            "sql": "WITH o AS (SELECT * FROM orders) SELECT * FROM o",
            "explanation": "Unauthorized CTE table",
            "tables_used": ["orders"],
            "columns_used": [],
            "chart_config": {"chart_type": "table"},
        },
    ).json()
    assert cte_resp["status"] == "BLOCKED_PERMISSION"


def test_sql_error_status(client: TestClient) -> None:
    resp = client.post(
        "/api/execute",
        json={
            "role": "sales",
            "question": "Invalid column",
            "sql": "SELECT non_existent_col FROM products",
            "explanation": "Invalid column test",
            "tables_used": ["products"],
            "columns_used": [],
            "chart_config": {"chart_type": "table"},
        },
    ).json()
    assert resp["status"] == "SQL_ERROR"
    assert resp["error"] is not None


def test_glossary_history_reports_and_audit_logs(client: TestClient) -> None:
    # Glossary
    initial_glossary = client.get("/api/glossary").json()
    assert len(initial_glossary) >= 1

    created = client.post(
        "/api/glossary",
        json={
            "term": "High value order",
            "definition": "Orders above $2000",
            "sql_rule": "orders.total_amount > 2000",
        },
    )
    assert created.status_code == 201
    term_id = created.json()["id"]

    # Execute a query
    exec_resp = client.post(
        "/api/execute",
        json={
            "role": "sales",
            "question": "Top 5 products by revenue",
            "sql": "SELECT p.name, SUM(oi.line_total) AS revenue FROM products p JOIN order_items oi ON oi.product_id = p.id GROUP BY p.id, p.name ORDER BY revenue DESC LIMIT 5",
            "explanation": "Aggregates line_total per product",
            "tables_used": ["products", "order_items"],
            "columns_used": ["products.name", "order_items.line_total"],
            "chart_config": {"chart_type": "bar", "x_axis": "name", "y_axis": "revenue"},
        },
    ).json()
    assert exec_resp["status"] == "SUCCESS"
    history_id = exec_resp["history_id"]

    # History filter
    hist_all = client.get("/api/history?role=sales&saved_only=false").json()
    assert len(hist_all) == 1
    assert hist_all[0]["is_saved"] is False

    # Save and generate share token
    patched = client.patch(
        f"/api/history/{history_id}",
        json={"is_saved": True, "generate_share_token": True},
    ).json()
    assert patched["is_saved"] is True
    token = patched["share_token"]
    assert token

    hist_saved = client.get("/api/history?role=sales&saved_only=true").json()
    assert len(hist_saved) == 1

    # Rerun
    rerun = client.post(f"/api/history/{history_id}/rerun").json()
    assert rerun["status"] == "SUCCESS"
    assert rerun["row_count"] == 5

    # Shareable report
    report = client.get(f"/api/reports/{token}").json()
    assert report["status"] == "SUCCESS"
    assert report["question"] == "Top 5 products by revenue"
    assert report["row_count"] == 5

    # Audit logs
    logs = client.get("/api/audit-logs?limit=50").json()
    assert len(logs) >= 3

    # Delete glossary item
    del_resp = client.delete(f"/api/glossary/{term_id}")
    assert del_resp.status_code == 200
    assert del_resp.json()["deleted"] is True


def test_readonly_adapter_cannot_write(client: TestClient) -> None:
    adapter = db.get_target_adapter()
    with pytest.raises(sqlite3.OperationalError):
        adapter.execute_readonly("CREATE TABLE hacked (id INT)")
