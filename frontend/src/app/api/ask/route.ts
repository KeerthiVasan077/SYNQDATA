import { generateText, Output } from "ai";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { resolveLanguageModel } from "@/lib/ai-model";
import {
  executeSqlOnBackend,
  fetchGlossary,
  fetchSchema,
} from "@/lib/backend";
import type { AskResponse, ChartConfig, Role } from "@/types/contracts";

const AskRequestSchema = z.object({
  role: z.enum(["admin", "sales", "hr", "finance"]),
  question: z.string().min(1),
  conversation_context: z
    .array(
      z.object({
        question: z.string(),
        sql: z.string().optional(),
        explanation: z.string().optional(),
      })
    )
    .optional()
    .default([]),
});

const SqlOutputSchema = z.object({
  sql: z
    .string()
    .describe("Single read-only SQLite SELECT query answering the question."),
  explanation: z
    .string()
    .describe(
      "Clear 1-sentence plain-English explanation of how tables were joined and calculated."
    ),
  tables_used: z
    .array(z.string())
    .describe("List of table names referenced in the SQL query."),
  columns_used: z
    .array(z.string())
    .describe("List of columns referenced in table.column format."),
  chart_type: z.enum(["bar", "line", "pie", "kpi", "table"]),
  x_axis: z
    .string()
    .nullable()
    .describe("Exact SELECT output column/alias for X axis or label, or null."),
  y_axis: z
    .string()
    .nullable()
    .describe("Exact SELECT output column/alias for numeric Y axis, or null."),
});

const MAX_RETRIES = 2;

function buildInstructions(
  role: Role,
  allowedTables: string[],
  schemaText: string,
  glossaryLines: string
): string {
  return `You are a senior SQL data analyst translating natural-language business questions into valid, single-statement SQLite SELECT queries.

Active User Role: ${role}
Strictly Allowed Tables (ONLY use these tables): ${allowedTables.join(", ")}

SQLite Schema:
${schemaText}

Business Glossary Rules (apply these exact SQL rules whenever relevant):
${glossaryLines || "(No custom glossary rules defined yet)"}

Rules:
1. Use valid SQLite syntax only (e.g., strftime('%Y-%m', date_col) for monthly grouping, single quotes for string literals, LIMIT/ORDER BY at the end).
2. Generate ONLY a single read-only SELECT query (WITH CTEs are allowed). Never generate INSERT, UPDATE, DELETE, DROP, ALTER, PRAGMA, ATTACH, or multiple statements separated by ';'.
3. For normal queries, use ONLY the allowed tables listed above. Do NOT invent fake columns or return dummy strings like 'Access Denied'. If the user explicitly asks for a table outside your allowed list (e.g. employees, orders, customers), still write the SELECT query referencing that exact table name so the backend RBAC firewall can enforce and audit the BLOCKED_PERMISSION response.
4. Use explicit column aliases (e.g., AS revenue, AS order_count) that match x_axis and y_axis exactly.
5. Write a clear 1-sentence plain-English explanation describing how the tables were joined and calculated.
6. Choose chart_type:
   - "kpi" for a single aggregate row
   - "line" for time-series trends
   - "bar" for ranked/category comparisons
   - "pie" for small composition breakdowns (<= 7 slices)
   - "table" for detailed multi-column listings`;
}

export async function POST(req: NextRequest) {
  let parsedBody: z.infer<typeof AskRequestSchema>;
  try {
    const raw = await req.json();
    parsedBody = AskRequestSchema.parse(raw);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Invalid request payload" },
      { status: 400 }
    );
  }

  const { role, question, conversation_context } = parsedBody;

  let model;
  try {
    model = resolveLanguageModel();
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Model configuration error" },
      { status: 500 }
    );
  }

  try {
    // Fetch role-scoped schema and business glossary in parallel from FastAPI
    const [schema, glossary] = await Promise.all([
      fetchSchema(role),
      fetchGlossary(),
    ]);

    const glossaryLines = glossary
      .map((g) => `- ${g.term}: ${g.definition} -> SQL rule: ${g.sql_rule}`)
      .join("\n");

    const instructions = buildInstructions(
      role,
      schema.allowed_tables,
      schema.schema_text,
      glossaryLines
    );

    const contextSection =
      conversation_context.length > 0
        ? `Previous conversation turns:\n${conversation_context
            .slice(-4)
            .map(
              (turn, i) =>
                `Turn ${i + 1} Q: ${turn.question}${turn.sql ? `\nSQL: ${turn.sql}` : ""}`
            )
            .join("\n\n")}\n\n`
        : "";

    let retriesUsed = 0;
    let lastPlan: z.infer<typeof SqlOutputSchema> | null = null;
    let lastErrorFeedback = "";

    // Self-healing loop: retry up to 2 times ONLY on SQL_ERROR
    for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
      const prompt: string =
        attempt === 0
          ? `${contextSection}User Question: ${question}`
          : `${contextSection}User Question: ${question}\n\nYour previous SQL attempt failed with a SQLite error. Fix the SQL and try again.\nFailed SQL:\n${lastPlan?.sql ?? ""}\nExact SQLite error:\n${lastErrorFeedback}`;

      const result = await generateText({
        model,
        output: Output.object({ schema: SqlOutputSchema }),
        instructions,
        prompt,
      });

      const output = result.output;
      lastPlan = output;

      const chartConfig: ChartConfig = {
        chart_type: output.chart_type,
        x_axis: output.x_axis,
        y_axis: output.y_axis,
      };

      const execRes = await executeSqlOnBackend({
        role,
        question,
        sql: output.sql,
        explanation: output.explanation,
        tables_used: output.tables_used,
        columns_used: output.columns_used,
        chart_config: chartConfig,
      });

      // Immediately return security or permission blocks without retrying
      if (
        execRes.status === "BLOCKED_SECURITY" ||
        execRes.status === "BLOCKED_PERMISSION"
      ) {
        const blockedPayload: AskResponse = {
          status: execRes.status,
          retries_used: retriesUsed,
          history_id: execRes.history_id,
          question,
          sql: execRes.executed_sql ?? output.sql,
          explanation: output.explanation,
          tables_used: output.tables_used,
          columns_used: output.columns_used,
          chart_config: chartConfig,
          columns: execRes.columns,
          rows: execRes.rows,
          masked_columns: execRes.masked_columns,
          execution_ms: execRes.execution_ms,
          error: execRes.error,
        };
        return NextResponse.json(blockedPayload);
      }

      if (execRes.status === "SQL_ERROR" && attempt < MAX_RETRIES) {
        retriesUsed += 1;
        lastErrorFeedback = execRes.error || "Unknown SQLite execution error";
        continue;
      }

      const responsePayload: AskResponse = {
        status: execRes.status,
        retries_used: retriesUsed,
        history_id: execRes.history_id,
        question,
        sql: execRes.executed_sql ?? output.sql,
        explanation: output.explanation,
        tables_used: output.tables_used,
        columns_used: output.columns_used,
        chart_config: chartConfig,
        columns: execRes.columns,
        rows: execRes.rows,
        masked_columns: execRes.masked_columns,
        execution_ms: execRes.execution_ms,
        error: execRes.error,
      };

      return NextResponse.json(responsePayload);
    }

    return NextResponse.json(
      { error: "Exceeded retry budget without resolving SQL error." },
      { status: 500 }
    );
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Unexpected orchestration error in /api/ask",
      },
      { status: 500 }
    );
  }
}
