# Talk-to-Your-Database

Natural-language business analytics platform with strict service boundaries, `sqlglot` SQL firewall, role-based table permissions, automatic PII masking, and self-healing SQL generation via Vercel AI SDK v7+.

## Architecture

- **`backend/` (FastAPI + `sqlglot` + SQLite)**:
  - `backend/data/business.db`: Target business database opened strictly read-only (`?mode=ro`).
  - `backend/data/app_meta.db`: Read-write metadata database for `business_glossary`, `query_history`, and `audit_logs`.
- **`frontend/` (Next.js App Router + TypeScript + Tailwind + Recharts + Vercel AI SDK `ai` v7+)**:
  - `POST /api/ask`: Orchestrates `generateText` + `Output.object` + `zod` with a self-healing retry loop (up to 2 retries on `SQL_ERROR`) and delegates all SQL validation and execution to FastAPI.
  - Never imports database drivers or accesses databases directly.

## Quick Start

### 1. Backend (FastAPI on `http://127.0.0.1:8000`)

```powershell
cd backend
.\.venv\Scripts\python.exe -m app.seed
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

Run backend tests:

```powershell
cd backend
.\.venv\Scripts\python.exe -m pytest -v
```

### 2. Frontend (Next.js on `http://127.0.0.1:3000`)

Copy `frontend/.env.example` to `frontend/.env.local` and configure **one** LLM provider key (`AI_GATEWAY_API_KEY`, `GOOGLE_GENERATIVE_AI_API_KEY`, `OPENAI_API_KEY`, or `ANTHROPIC_API_KEY`).

```powershell
cd frontend
node .\node_modules\next\dist\bin\next dev --hostname 127.0.0.1 --port 3000
```
