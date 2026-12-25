"use client";

import { Download, Lock, Table as TableIcon } from "lucide-react";

function formatValue(val: unknown): string {
  if (val === null || val === undefined) return "—";
  if (typeof val === "number") {
    return Number.isInteger(val)
      ? val.toLocaleString()
      : val.toLocaleString(undefined, { maximumFractionDigits: 2 });
  }
  return String(val);
}

export function DataTable({
  columns,
  rows,
  maskedColumns = [],
  filename = "synqdata-results.csv",
}: {
  columns: string[];
  rows: Record<string, unknown>[];
  maskedColumns?: string[];
  filename?: string;
}) {
  const handleExportCsv = () => {
    const header = columns.map((c) => `"${c.replace(/"/g, '""')}"`).join(",");
    const body = rows
      .map((row) =>
        columns
          .map((col) => {
            const val = row[col] === null || row[col] === undefined ? "" : String(row[col]);
            return `"${val.replace(/"/g, '""')}"`;
          })
          .join(",")
      )
      .join("\n");
    const blob = new Blob([`${header}\n${body}`], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  if (rows.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-xs text-slate-500">
        Query executed successfully and returned 0 rows.
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-slate-200 bg-white overflow-hidden shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/70 px-4 py-2.5">
        <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700">
          <TableIcon className="h-3.5 w-3.5 text-slate-500" />
          <span>Data Table</span>
          <span className="rounded-full bg-slate-200/80 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
            {rows.length} {rows.length === 1 ? "row" : "rows"}
          </span>
        </div>

        <button
          type="button"
          onClick={handleExportCsv}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:border-indigo-300 hover:text-indigo-700 transition-colors cursor-pointer"
        >
          <Download className="h-3.5 w-3.5" />
          Export CSV
        </button>
      </div>

      <div className="max-h-96 overflow-auto">
        <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
          <thead className="sticky top-0 z-10 bg-slate-50">
            <tr>
              {columns.map((col) => {
                const isMasked = maskedColumns.includes(col);
                return (
                  <th
                    key={col}
                    className="whitespace-nowrap px-4 py-2.5 font-semibold text-slate-700 border-b border-slate-200"
                  >
                    <span className="inline-flex items-center gap-1.5">
                      {col}
                      {isMasked && (
                        <span className="inline-flex items-center gap-0.5 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                          <Lock className="h-2.5 w-2.5" />
                          PII
                        </span>
                      )}
                    </span>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((row, idx) => (
              <tr key={idx} className="hover:bg-indigo-50/30 transition-colors">
                {columns.map((col) => {
                  const val = row[col];
                  const isMaskedCell = val === "***MASKED***";
                  return (
                    <td
                      key={col}
                      className="whitespace-nowrap px-4 py-2 text-slate-700 tabular-nums"
                    >
                      {isMaskedCell ? (
                        <span className="inline-flex items-center gap-1 rounded border border-amber-200 bg-amber-50 px-2 py-0.5 font-mono text-[11px] font-semibold text-amber-800">
                          <Lock className="h-2.5 w-2.5" />
                          ***MASKED***
                        </span>
                      ) : (
                        formatValue(val)
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
