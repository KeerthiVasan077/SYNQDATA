"use client";

import { useMemo, useState } from "react";
import {
  BarChart,
  Bar,
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from "recharts";
import { BarChart3, Table as TableIcon, Download, Lock } from "lucide-react";
import type { ChartConfig } from "@/lib/types";

const CHART_COLORS = [
  "#4f46e5",
  "#0ea5e9",
  "#10b981",
  "#f59e0b",
  "#ec4899",
  "#8b5cf6",
  "#14b8a6",
  "#f97316",
];

function formatValue(val: unknown): string {
  if (val === null || val === undefined) return "—";
  if (typeof val === "number") {
    return Number.isInteger(val) ? val.toLocaleString() : val.toLocaleString(undefined, { maximumFractionDigits: 2 });
  }
  return String(val);
}

function toNumeric(val: unknown): number | null {
  if (typeof val === "number" && Number.isFinite(val)) return val;
  if (typeof val === "string" && val.trim() !== "") {
    const n = Number(val);
    if (Number.isFinite(n)) return n;
  }
  return null;
}

export function ResultVisualizer({
  columns,
  rows,
  chartConfig,
  maskedColumns,
}: {
  columns: string[];
  rows: Record<string, unknown>[];
  chartConfig: ChartConfig;
  maskedColumns: string[];
}) {
  const canChart = useMemo(() => {
    if (rows.length === 0 || columns.length === 0) return false;
    if (chartConfig.chart_type === "table") return false;
    if (chartConfig.chart_type === "kpi") return true;
    const xCol = chartConfig.x_axis && columns.includes(chartConfig.x_axis) ? chartConfig.x_axis : columns[0];
    const yCol =
      chartConfig.y_axis && columns.includes(chartConfig.y_axis)
        ? chartConfig.y_axis
        : columns.find((c) => c !== xCol && toNumeric(rows[0][c]) !== null);
    return Boolean(xCol && yCol);
  }, [columns, rows, chartConfig]);

  const [viewMode, setViewMode] = useState<"chart" | "table">(canChart ? "chart" : "table");
  const effectiveView = canChart ? viewMode : "table";

  const xKey = useMemo(() => {
    if (chartConfig.x_axis && columns.includes(chartConfig.x_axis)) return chartConfig.x_axis;
    return columns[0] || "";
  }, [chartConfig.x_axis, columns]);

  const yKey = useMemo(() => {
    if (chartConfig.y_axis && columns.includes(chartConfig.y_axis)) return chartConfig.y_axis;
    return columns.find((c) => c !== xKey && rows.some((r) => toNumeric(r[c]) !== null)) || columns[1] || columns[0] || "";
  }, [chartConfig.y_axis, columns, xKey, rows]);

  const chartData = useMemo(() => {
    return rows.map((r) => ({
      ...r,
      [xKey]: String(r[xKey] ?? ""),
      [yKey]: toNumeric(r[yKey]) ?? 0,
    }));
  }, [rows, xKey, yKey]);

  const exportCsv = () => {
    const header = columns.map((c) => `"${c.replace(/"/g, '""')}"`).join(",");
    const body = rows
      .map((row) =>
        columns
          .map((c) => {
            const v = row[c] === null || row[c] === undefined ? "" : String(row[c]);
            return `"${v.replace(/"/g, '""')}"`;
          })
          .join(",")
      )
      .join("\n");
    const blob = new Blob([`${header}\n${body}`], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "query-results.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  if (rows.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-500">
        Query executed successfully and returned 0 rows.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          {canChart && (
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5">
              <button
                type="button"
                onClick={() => setViewMode("chart")}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium cursor-pointer ${
                  effectiveView === "chart"
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <BarChart3 className="h-3.5 w-3.5" />
                {chartConfig.chart_type.toUpperCase()}
              </button>
              <button
                type="button"
                onClick={() => setViewMode("table")}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium cursor-pointer ${
                  effectiveView === "table"
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <TableIcon className="h-3.5 w-3.5" />
                Table
              </button>
            </div>
          )}
          <span className="text-xs text-slate-500">
            {rows.length} {rows.length === 1 ? "row" : "rows"}
          </span>
        </div>

        <button
          type="button"
          onClick={exportCsv}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
        >
          <Download className="h-3.5 w-3.5" />
          CSV
        </button>
      </div>

      {effectiveView === "chart" && chartConfig.chart_type === "kpi" && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {columns.map((col) => (
            <div
              key={col}
              className="rounded-xl border border-indigo-100 bg-gradient-to-br from-indigo-50/70 to-white p-4"
            >
              <p className="text-xs font-medium uppercase tracking-wider text-indigo-700">
                {col.replace(/_/g, " ")}
              </p>
              <p className="mt-1.5 text-2xl font-bold text-slate-900">
                {formatValue(rows[0][col])}
              </p>
            </div>
          ))}
        </div>
      )}

      {effectiveView === "chart" && chartConfig.chart_type === "bar" && (
        <div className="h-80 w-full rounded-xl border border-slate-200 bg-white p-3">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 10, right: 20, left: 10, bottom: 30 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis
                dataKey={xKey}
                tick={{ fontSize: 11, fill: "#475569" }}
                interval={0}
                angle={chartData.length > 6 ? -20 : 0}
                textAnchor={chartData.length > 6 ? "end" : "middle"}
              />
              <YAxis tick={{ fontSize: 11, fill: "#475569" }} />
              <Tooltip />
              <Bar dataKey={yKey} fill="#4f46e5" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}

      {effectiveView === "chart" && chartConfig.chart_type === "line" && (
        <div className="h-80 w-full rounded-xl border border-slate-200 bg-white p-3">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={chartData} margin={{ top: 10, right: 20, left: 10, bottom: 20 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey={xKey} tick={{ fontSize: 11, fill: "#475569" }} />
              <YAxis tick={{ fontSize: 11, fill: "#475569" }} />
              <Tooltip />
              <Line
                type="monotone"
                dataKey={yKey}
                stroke="#4f46e5"
                strokeWidth={2.5}
                dot={{ r: 4, fill: "#4f46e5" }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}

      {effectiveView === "chart" && chartConfig.chart_type === "pie" && (
        <div className="h-80 w-full rounded-xl border border-slate-200 bg-white p-3">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={chartData}
                dataKey={yKey}
                nameKey={xKey}
                cx="50%"
                cy="50%"
                outerRadius={105}
                label={({ name }) => String(name)}
              >
                {chartData.map((_, idx) => (
                  <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                ))}
              </Pie>
              <Tooltip />
              <Legend />
            </PieChart>
          </ResponsiveContainer>
        </div>
      )}

      {effectiveView === "table" && (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
            <thead className="bg-slate-50">
              <tr>
                {columns.map((col) => {
                  const isMasked = maskedColumns.includes(col);
                  return (
                    <th
                      key={col}
                      className="whitespace-nowrap px-3.5 py-2.5 font-semibold text-slate-700"
                    >
                      <span className="inline-flex items-center gap-1">
                        {col}
                        {isMasked && (
                          <span className="inline-flex items-center gap-0.5 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium text-amber-800">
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
                <tr key={idx} className="hover:bg-slate-50/70">
                  {columns.map((col) => {
                    const val = row[col];
                    const isMaskedCell = val === "***MASKED***";
                    return (
                      <td key={col} className="whitespace-nowrap px-3.5 py-2 text-slate-700">
                        {isMaskedCell ? (
                          <span className="inline-flex items-center gap-1 rounded bg-amber-50 px-2 py-0.5 font-mono text-[11px] font-semibold text-amber-700 border border-amber-200">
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
      )}
    </div>
  );
}
