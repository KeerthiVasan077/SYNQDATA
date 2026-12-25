import { generateText, Output } from "ai";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { resolveLanguageModel } from "@/lib/ai-model";
import {
  executeSqlOnBackend,
  fetchGlossary,
  fetchSchema,
} from "@/lib/backend";
import type { AskResponse, ChartConfig, Role } from "@/lib/types";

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

const SqlPlanSchema = z.object({
  sql: z
    .string()
    .describe("Single read-only SQLite SELECT query answering the question."),
  explanation: z
    .string()
    .describe("Concise plain-English summary of what the query calculates."),
  tables_used: z
    .array(z.string())
    .describe("Tables referenced in the SQL query."),
  columns_used: z
    .array(z.string())
    .describe("Columns referenced in table.column format."),
  chart_config: z.object({
    chart_type: z.enum(["bar", "line", "pie", "kpi", "table"]),
    x_axis: z
      .string()
      .nullable()
      .describe("Exact SELECT output column/alias for X axis or category label, or null."),
    y_axis: z
      .string()
      .nullable()
      .describe("Exact SELECT output column/alias for numeric Y axis, or null."),
  }),
});

const MAX_RETRIES = 2;

function buildSystemPrompt(
  role: Role,
  allowedTables: string[],
  schemaText: string,
  glossaryLines: string
): string {
  return `You are a senior SQL data analyst translating natural-language business questions into valid, single-statement SQLite SELECT queries.

Active User Role: ${role}
Allowed Tables for this Role: ${allowedTables.join(", ")}

SQLite Schema (ONLY these tables exist for this role):
${schemaText}

Business Glossary Rules (apply whenever the user mentions these terms or concepts):
${glossaryLines || "(No custom glossary rules defined yet)"}

Strict Rules:
1. Generate ONLY a single SQLite SELECT query (WITH CTEs are allowed). Never generate INSERT, UPDATE, DELETE, DROP, ALTER, PRAGMA, ATTACH, or multiple statements.
2. Only query tables listed in Allowed Tables above. If the user asks for data that belongs to another department/table not in your schema, do NOT fabricate columns — reference the actual table name if requested so the backend RBAC policy logs and enforces the block cleanly, OR only use allowed tables.
3. Use explicit column aliases (e.g., AS revenue, AS order_count) that match chart_config.x_axis and chart_config.y_axis exactly.
4. For SQLite dates (YYYY-MM-DD), use strftime('%Y-%m', date_col) for monthly grouping.
5. Choose the best chart_config.chart_type:
   - "kpi" for a single aggregate row (e.g. total revenue, headcount)
   - "line" for time-series trends over dates or months
   - "bar" for ranked/category comparisons (e.g. top 5 products, salary by department)
   - "pie" for small composition breakdowns (<= 7 slices)
   - "table" for detailed multi-column entity listings`;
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
    const [schema, glossary] = await Promise.all([
      fetchSchema(role),
      fetchGlossary(),
    ]);

    const glossaryLines = glossary
      .map((g) => `- ${g.term}: ${g.definition} -> SQL rule: ${g.sql_rule}`)
      .join("\n");

    const systemPrompt = buildSystemPrompt(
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
    let lastPlan: z.infer<typeof SqlPlanSchema> | null = null;
    let lastErrorFeedback = "";

    for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
      const prompt: string =
        attempt === 0
          ? `${contextSection}User Question: ${question}`
          : `${contextSection}User Question: ${question}\n\nYour previous SQL attempt failed with a SQLite error. Fix the SQL query and keep the rest accurate.\nPrevious SQL:\n${lastPlan?.sql ?? ""}\nError:\n${lastErrorFeedback}`;

      const result = await generateText({
        model,
        output: Output.object({ schema: SqlPlanSchema }),
        system: systemPrompt,
        prompt,
      });

      const output = result.output;
      lastPlan = output;

      const chartConfig: ChartConfig = {
        chart_type: output.chart_config.chart_type,
        x_axis: output.chart_config.x_axis,
        y_axis: output.chart_config.y_axis,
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

      if (execRes.status === "SQL_ERROR" && attempt < MAX_RETRIES) {
        retriesUsed += 1;
        lastErrorFeedback = execRes.error || "Unknown SQL execution error";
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
