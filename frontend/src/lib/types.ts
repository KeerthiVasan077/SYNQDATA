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

export interface SchemaResponse {
  role: Role;
  allowed_tables: string[];
  schema_text: string;
}

export interface GlossaryItem {
  id: number;
  term: string;
  definition: string;
  sql_rule: string;
  created_at: string;
}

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

export interface ExecuteBackendResponse {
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
