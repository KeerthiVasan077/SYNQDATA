export type Role = "admin" | "sales" | "hr" | "finance";

export type ExecutionStatus =
  | "SUCCESS"
  | "BLOCKED_SECURITY"
  | "BLOCKED_PERMISSION"
  | "SQL_ERROR";

export type ChartType = "bar" | "line" | "pie" | "kpi" | "table";

export interface ChartConfig {
  chart_type: ChartType;
  x_axis: string | null;
  y_axis: string | null;
}

/** GET /api/schema?role={role} */
export interface SchemaResponse {
  role: Role;
  allowed_tables: string[];
  schema_text: string;
}

/** POST /api/execute Request */
export interface ExecuteRequest {
  role: Role;
  question: string;
  sql: string;
  explanation: string;
  tables_used: string[];
  columns_used: string[];
  chart_config: ChartConfig;
}

/** POST /api/execute Response */
export interface ExecuteResponse {
  status: ExecutionStatus;
  history_id: number | null;
  executed_sql: string | null;
  columns: string[];
  rows: Record<string, unknown>[];
  masked_columns: string[];
  row_count: number;
  execution_ms: number;
  error: string | null;
}

/** GET /api/glossary | POST /api/glossary | DELETE /api/glossary/{id} */
export interface GlossaryItem {
  id: number;
  term: string;
  definition: string;
  sql_rule: string;
  created_at: string;
}

export interface GlossaryCreateRequest {
  term: string;
  definition: string;
  sql_rule: string;
}

/** GET /api/history?role={role}&saved_only={bool} */
export interface HistoryItem {
  id: number;
  role: Role;
  question: string;
  sql: string;
  explanation: string;
  tables_used: string[];
  columns_used: string[];
  chart_config: ChartConfig;
  is_saved: boolean;
  share_token: string | null;
  created_at: string;
}

/** PATCH /api/history/{id} */
export interface HistoryPatchRequest {
  is_saved?: boolean;
  generate_share_token?: boolean;
}

/** GET /api/reports/{token} */
export interface ReportResponse {
  history_id: number;
  role: Role;
  question: string;
  sql: string;
  explanation: string;
  tables_used: string[];
  columns_used: string[];
  chart_config: ChartConfig;
  share_token: string;
  created_at: string;
  status: ExecutionStatus;
  executed_sql: string | null;
  columns: string[];
  rows: Record<string, unknown>[];
  masked_columns: string[];
  row_count: number;
  execution_ms: number;
  error: string | null;
}

/** GET /api/audit-logs?limit=50 */
export interface AuditLogItem {
  id: number;
  role: string;
  question: string;
  sql: string;
  status: string;
  block_reason: string | null;
  execution_ms: number;
  created_at: string;
}

/** POST /api/ask Request */
export interface AskContextTurn {
  question: string;
  sql?: string;
  explanation?: string;
}

export interface AskRequest {
  role: Role;
  question: string;
  conversation_context?: AskContextTurn[];
}

/** POST /api/ask Response */
export interface AskResponse {
  status: ExecutionStatus;
  retries_used: number;
  history_id: number | null;
  question: string;
  sql: string;
  explanation: string;
  tables_used: string[];
  columns_used: string[];
  chart_config: ChartConfig;
  columns: string[];
  rows: Record<string, unknown>[];
  masked_columns: string[];
  execution_ms: number;
  error: string | null;
}
