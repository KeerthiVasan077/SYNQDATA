from __future__ import annotations

import os
from pathlib import Path
from typing import Literal

RoleType = Literal["admin", "sales", "hr", "finance"]

BACKEND_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = Path(os.getenv("TALK_TO_DB_DATA_DIR", str(BACKEND_DIR / "data")))
TARGET_DB_PATH = Path(os.getenv("TARGET_DB_PATH", str(DATA_DIR / "business.db")))
META_DB_PATH = Path(os.getenv("META_DB_PATH", str(DATA_DIR / "app_meta.db")))

# Switchable target dialect ("sqlite" by default, extensible to "postgres")
TARGET_DB_DIALECT = os.getenv("TARGET_DB_DIALECT", "sqlite").lower()
POSTGRES_DSN = os.getenv("POSTGRES_DSN", "")

ALLOWED_ROLES: tuple[RoleType, ...] = ("admin", "sales", "hr", "finance")

ROLE_TABLES: dict[str, list[str]] = {
    "sales": ["products", "customers", "orders", "order_items"],
    "hr": ["departments", "employees", "attendance"],
    "finance": ["invoices", "expenses", "monthly_targets", "orders", "departments"],
    "admin": [
        "products",
        "customers",
        "orders",
        "order_items",
        "departments",
        "employees",
        "attendance",
        "invoices",
        "expenses",
        "monthly_targets",
    ],
}

ALL_BUSINESS_TABLES: set[str] = set(ROLE_TABLES["admin"])

ALWAYS_MASKED_KEYWORDS: tuple[str, ...] = ("email", "phone", "password", "ssn")
ROLE_CONDITIONAL_MASKED_KEYWORDS: dict[str, set[str]] = {
    # salary is visible only for hr and admin
    "salary": {"hr", "admin"},
}

MASK_VALUE = "***MASKED***"
MAX_ROW_LIMIT = 100
QUERY_TIMEOUT_SECONDS = 5.0

CORS_ORIGINS = [
    origin.strip()
    for origin in os.getenv("CORS_ORIGINS", "http://localhost:3000,http://127.0.0.1:3000").split(",")
    if origin.strip()
]
