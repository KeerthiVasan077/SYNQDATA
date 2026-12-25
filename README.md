# SYNQDATA — Talk-to-Your-Database

Natural-language business analytics platform with strict service boundaries, `sqlglot` AST SQL firewall, role-based table permissions, automatic PII masking, and self-healing SQL generation via Vercel AI SDK v7+.

## Architecture

- **`backend/` (FastAPI + `sqlglot` + SQLite)**:
  - `backend/data/business.db`: Target business database opened strictly read-only (`?mode=ro`, `PRAGMA query_only = ON`).
  - `backend/data/app_meta.db`: Read-write metadata database for `business_glossary`, `query_history`, and `audit_logs`.
- **`frontend/` (Next.js App Router + TypeScript + Tailwind + Recharts + Vercel AI SDK `ai` v7+)**:
  - `/` — Role-scoped BI Workspace (`Ask Data`, `RoleSwitcher`, `ExplainCard`, `AutoChart`, `DataTable` with CSV export).
  - `/glossary` — Business Glossary CRUD table and prompt injection rules.
  - `/history` — Query History & Saved Reports (with live re-run modal) + Security Audit Log.
  - `/report/[token]` — Read-only live executive shareable report view.
  - `POST /api/ask` — Orchestrates `generateText` + `Output.object` + `zod` with a self-healing retry loop (up to 2 retries on `SQL_ERROR`) and immediate return on `BLOCKED_SECURITY` / `BLOCKED_PERMISSION`.

## Quick Start

### 1. Backend (FastAPI on `http://127.0.0.1:8000`)

```powershell
cd backend
.\.venv\Scripts\python.exe -m app.db.seed_business
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000
```

Run backend tests:

```powershell
cd backend
.\.venv\Scripts\python.exe -m pytest -v
```

### 2. Frontend (Next.js on `http://localhost:3000`)

Copy `frontend/.env.local.example` to `frontend/.env.local` and configure `FASTAPI_URL=http://127.0.0.1:8000` plus **one** LLM API key (`GOOGLE_GENERATIVE_AI_API_KEY`, `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, or `AI_GATEWAY_API_KEY`).

```powershell
cd frontend
npm run dev
```
