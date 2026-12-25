from __future__ import annotations

import sqlite3

from fastapi import APIRouter, HTTPException

from app.db.app_db import get_meta_connection
from app.schemas import GlossaryCreateRequest, GlossaryItem

router = APIRouter(prefix="/api", tags=["glossary"])


@router.get("/glossary", response_model=list[GlossaryItem])
def list_glossary() -> list[GlossaryItem]:
    with get_meta_connection() as conn:
        rows = conn.execute(
            "SELECT id, term, definition, sql_rule, created_at FROM business_glossary ORDER BY id DESC"
        ).fetchall()
    return [GlossaryItem(**dict(row)) for row in rows]


@router.post("/glossary", response_model=GlossaryItem, status_code=201)
def create_glossary_item(req: GlossaryCreateRequest) -> GlossaryItem:
    with get_meta_connection() as conn:
        try:
            cursor = conn.execute(
                """
                INSERT INTO business_glossary (term, definition, sql_rule)
                VALUES (?, ?, ?)
                """,
                (req.term.strip(), req.definition.strip(), req.sql_rule.strip()),
            )
        except sqlite3.IntegrityError:
            raise HTTPException(
                status_code=409,
                detail=f"Glossary term '{req.term.strip()}' already exists.",
            )
        row = conn.execute(
            "SELECT id, term, definition, sql_rule, created_at FROM business_glossary WHERE id = ?",
            (cursor.lastrowid,),
        ).fetchone()
    return GlossaryItem(**dict(row))


@router.delete("/glossary/{item_id}")
def delete_glossary_item(item_id: int) -> dict[str, bool]:
    with get_meta_connection() as conn:
        cursor = conn.execute("DELETE FROM business_glossary WHERE id = ?", (item_id,))
        if cursor.rowcount == 0:
            raise HTTPException(status_code=404, detail="Glossary item not found.")
    return {"deleted": True}
