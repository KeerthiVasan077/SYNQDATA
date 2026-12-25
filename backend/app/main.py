from __future__ import annotations

from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import CORS_ORIGINS, TARGET_DB_DIALECT
from app.db.app_db import init_app_db
from app.db.seed_business import seed_business_db
from app.routers import (
    audit_router,
    execute_router,
    glossary_router,
    history_router,
    schema_router,
)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    seed_business_db(force=False)
    init_app_db()
    yield


app = FastAPI(
    title="Talk-to-Your-Database Backend",
    description="Read-only database execution, sqlglot firewall, RBAC, PII masking, and metadata service.",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(schema_router)
app.include_router(execute_router)
app.include_router(glossary_router)
app.include_router(history_router)
app.include_router(audit_router)


@app.get("/health")
def health_check() -> dict[str, str]:
    return {"status": "ok", "dialect": TARGET_DB_DIALECT}
