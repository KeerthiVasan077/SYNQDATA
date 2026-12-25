"use client";

import { useMemo, useState } from "react";
import { Database, Lock, ChevronDown, ChevronRight, Table2 } from "lucide-react";
import type { Role, SchemaResponse } from "@/lib/types";

interface ParsedTable {
  name: string;
  columns: { name: string; type: string; isPii: boolean; piiLabel?: string }[];
}

function parseDdlTables(schemaText: string, role: Role): ParsedTable[] {
  const tables: ParsedTable[] = [];
  const regex = /CREATE TABLE\s+(\w+)\s*\(([\s\S]*?)\);/gi;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(schemaText)) !== null) {
    const tableName = match[1];
    const body = match[2];
    const lines = body
      .split("\n")
      .map((l) => l.trim().replace(/,$/, ""))
      .filter((l) => l && !l.toUpperCase().startsWith("FOREIGN KEY") && !l.toUpperCase().startsWith("PRIMARY KEY"));
    const columns = lines.map((line) => {
      const parts = line.split(/\s+/);
      const colName = parts[0] || "";
      const colType = parts[1] || "TEXT";
      const lower = colName.toLowerCase();
      const alwaysMasked = ["email", "phone", "password", "ssn"].some((k) => lower.includes(k));
      const salaryMasked = lower.includes("salary") && role !== "hr" && role !== "admin";
      const isSalary = lower.includes("salary");
      return {
        name: colName,
        type: colType,
        isPii: alwaysMasked || isSalary,
        piiLabel: alwaysMasked
          ? "Masked"
          : salaryMasked
            ? "Masked"
            : isSalary
              ? "HR/Admin Only"
              : undefined,
      };
    });
    tables.push({ name: tableName, columns });
  }
  return tables;
}

export function SchemaExplorer({
  schema,
  loading,
}: {
  schema: SchemaResponse | null;
  loading: boolean;
}) {
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const tables = useMemo(
    () => (schema ? parseDdlTables(schema.schema_text, schema.role) : []),
    [schema]
  );

  const toggle = (name: string) => {
    setExpanded((prev) => ({ ...prev, [name]: !prev[name] }));
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Database className="h-4 w-4 text-indigo-600" />
          <h2 className="text-sm font-semibold text-slate-900">Allowed Schema</h2>
        </div>
        {schema && (
          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
            {schema.allowed_tables.length} tables
          </span>
        )}
      </div>

      {loading ? (
        <div className="space-y-2">
          <div className="h-7 animate-pulse rounded-md bg-slate-100" />
          <div className="h-7 animate-pulse rounded-md bg-slate-100" />
          <div className="h-7 animate-pulse rounded-md bg-slate-100" />
        </div>
      ) : tables.length === 0 ? (
        <p className="text-xs text-slate-500">No schema available. Ensure backend is running.</p>
      ) : (
        <div className="space-y-1.5">
          {tables.map((table) => {
            const isOpen = expanded[table.name] ?? false;
            return (
              <div key={table.name} className="rounded-lg border border-slate-100 bg-slate-50/70">
                <button
                  type="button"
                  onClick={() => toggle(table.name)}
                  className="flex w-full items-center justify-between px-2.5 py-1.5 text-left text-xs font-medium text-slate-800 hover:bg-slate-100/80 rounded-lg cursor-pointer"
                >
                  <span className="flex items-center gap-1.5">
                    <Table2 className="h-3.5 w-3.5 text-slate-500" />
                    <span className="font-mono">{table.name}</span>
                  </span>
                  <span className="flex items-center gap-1 text-[11px] text-slate-400">
                    {table.columns.length}
                    {isOpen ? (
                      <ChevronDown className="h-3.5 w-3.5" />
                    ) : (
                      <ChevronRight className="h-3.5 w-3.5" />
                    )}
                  </span>
                </button>
                {isOpen && (
                  <div className="border-t border-slate-100 px-2.5 py-2 space-y-1">
                    {table.columns.map((col) => (
                      <div
                        key={col.name}
                        className="flex items-center justify-between text-[11px]"
                      >
                        <span className="font-mono text-slate-700">{col.name}</span>
                        <span className="flex items-center gap-1">
                          {col.isPii && (
                            <span
                              title={col.piiLabel}
                              className="inline-flex items-center gap-0.5 rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-700 border border-amber-200"
                            >
                              <Lock className="h-2.5 w-2.5" />
                              {col.piiLabel}
                            </span>
                          )}
                          <span className="text-slate-400">{col.type}</span>
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
