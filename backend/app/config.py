from __future__ import annotations

import os
from pathlib import Path
from typing import Literal

from dotenv import load_dotenv

BACKEND_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BACKEND_DIR / ".env")

RoleType = Literal["admin", "sales", "hr", "finance"]

DATA_DIR = Path(os.getenv("TALK_TO_DB_DATA_DIR", str(BACKEND_DIR / "data")))
TARGET_DB_PATH = Path(os.getenv("TARGET_DB_PATH", str(DATA_DIR / "business.db")))
META_DB_PATH = Path(os.getenv("META_DB_PATH", str(DATA_DIR / "app_meta.db")))
APP_DB_PATH = META_DB_PATH

# Switchable target dialect ("sqlite" by default, extensible to "postgres")
TARGET_DB_DIALECT = os.getenv("TARGET_DB_DIALECT", "sqlite").lower()
POSTGRES_DSN = os.getenv("POSTGRES_DSN", "")

ALLOWED_ROLES: tuple[RoleType, ...] = ("admin", "sales", "hr", "finance")

ROLE_PERMISSIONS: dict[str, list[str]] = {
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

# Alias preserved for internal modules
ROLE_TABLES: dict[str, list[str]] = ROLE_PERMISSIONS
ALL_BUSINESS_TABLES: set[str] = set(ROLE_PERMISSIONS["admin"])

PII_KEYWORDS: tuple[str, ...] = ("email", "phone", "password", "ssn", "salary")
ALWAYS_MASKED_KEYWORDS: tuple[str, ...] = ("email", "phone", "password", "ssn")
ROLE_CONDITIONAL_MASKED_KEYWORDS: dict[str, set[str]] = {
    # salary is visible only for hr and admin
    "salary": {"hr", "admin"},
}

MASK_VALUE = "***MASKED***"
DEFAULT_LIMIT = 100
MAX_ROW_LIMIT = DEFAULT_LIMIT
QUERY_TIMEOUT_SECONDS = 5.0

CORS_ORIGINS = [
    origin.strip()
    for origin in os.getenv("CORS_ORIGINS", "http://localhost:3000,http://127.0.0.1:3000").split(",")
    if origin.strip()
]
