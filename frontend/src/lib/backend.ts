import type {
  AuditLogItem,
  ChartConfig,
  ExecuteBackendResponse,
  GlossaryItem,
  HistoryItem,
  ReportResponse,
  Role,
  SchemaResponse,
} from "./types";

const BACKEND_URL =
  process.env.FASTAPI_URL || process.env.BACKEND_URL || "http://127.0.0.1:8000";

async function backendFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${BACKEND_URL}${path}`, {
    ...init,
    cache: "no-store",
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });

  if (!res.ok) {
    const bodyText = await res.text().catch(() => "");
    throw new Error(`Backend error ${res.status}: ${bodyText || res.statusText}`);
  }

  return res.json() as Promise<T>;
}

export function fetchSchema(role: Role): Promise<SchemaResponse> {
  return backendFetch<SchemaResponse>(`/api/schema?role=${encodeURIComponent(role)}`);
}

export function fetchGlossary(): Promise<GlossaryItem[]> {
  return backendFetch<GlossaryItem[]>("/api/glossary");
}

export function createGlossary(payload: {
  term: string;
  definition: string;
  sql_rule: string;
}): Promise<GlossaryItem> {
  return backendFetch<GlossaryItem>("/api/glossary", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function deleteGlossary(id: number): Promise<{ deleted: boolean }> {
  return backendFetch<{ deleted: boolean }>(`/api/glossary/${id}`, {
    method: "DELETE",
  });
}

export function executeSqlOnBackend(payload: {
  role: Role;
  question: string;
  sql: string;
  explanation: string;
  tables_used: string[];
  columns_used: string[];
  chart_config: ChartConfig;
}): Promise<ExecuteBackendResponse> {
  return backendFetch<ExecuteBackendResponse>("/api/execute", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function fetchHistory(role?: Role, savedOnly = false): Promise<HistoryItem[]> {
  const params = new URLSearchParams();
  if (role) params.set("role", role);
  params.set("saved_only", String(savedOnly));
  return backendFetch<HistoryItem[]>(`/api/history?${params.toString()}`);
}

export function patchHistory(
  id: number,
  payload: { is_saved?: boolean; generate_share_token?: boolean }
): Promise<HistoryItem> {
  return backendFetch<HistoryItem>(`/api/history/${id}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export function rerunHistory(id: number): Promise<ExecuteBackendResponse> {
  return backendFetch<ExecuteBackendResponse>(`/api/history/${id}/rerun`, {
    method: "POST",
  });
}

export function fetchSharedReport(token: string): Promise<ReportResponse> {
  return backendFetch<ReportResponse>(`/api/reports/${encodeURIComponent(token)}`);
}

export function fetchAuditLogs(limit = 50): Promise<AuditLogItem[]> {
  return backendFetch<AuditLogItem[]>(`/api/audit-logs?limit=${limit}`);
}
