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
import {
  BarChart3,
  LineChart as LineChartIcon,
  PieChart as PieChartIcon,
  Table as TableIcon,
  MousePointerClick,
} from "lucide-react";
import type { ChartConfig, ChartType } from "@/types/contracts";

const CHART_COLORS = [
  "#4f46e5",
  "#0284c7",
  "#059669",
  "#d97706",
  "#db2777",
  "#7c3aed",
  "#0d9488",
  "#ea580c",
];

function formatValue(val: unknown): string {
  if (val === null || val === undefined) return "—";
  if (typeof val === "number") {
    return Number.isInteger(val)
      ? val.toLocaleString()
      : val.toLocaleString(undefined, { maximumFractionDigits: 2 });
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

type ManualMode = "bar" | "line" | "pie" | "table";

export function AutoChart({
  columns,
  rows,
  chartConfig,
  onDrillDown,
}: {
  columns: string[];
  rows: Record<string, unknown>[];
  chartConfig: ChartConfig;
  onDrillDown?: (followUpQuestion: string) => void;
}) {
  const initialMode: ManualMode | "kpi" =
    chartConfig.chart_type === "kpi"
      ? "kpi"
      : chartConfig.chart_type === "bar" ||
          chartConfig.chart_type === "line" ||
          chartConfig.chart_type === "pie"
        ? chartConfig.chart_type
        : "table";

  const [selectedMode, setSelectedMode] = useState<ManualMode | "kpi">(initialMode);

  const xKey = useMemo(() => {
    if (chartConfig.x_axis && columns.includes(chartConfig.x_axis)) {
      return chartConfig.x_axis;
    }
    return columns[0] || "";
  }, [chartConfig.x_axis, columns]);

  const yKey = useMemo(() => {
    if (chartConfig.y_axis && columns.includes(chartConfig.y_axis)) {
      return chartConfig.y_axis;
    }
    return (
      columns.find((c) => c !== xKey && rows.some((r) => toNumeric(r[c]) !== null)) ||
      columns[1] ||
      columns[0] ||
      ""
    );
  }, [chartConfig.y_axis, columns, xKey, rows]);

  const hasNumericSeries = useMemo(() => {
    if (rows.length === 0 || columns.length < 2) return false;
    return rows.some((r) => toNumeric(r[yKey]) !== null);
  }, [rows, columns.length, yKey]);

  const chartData = useMemo(
    () =>
      rows.map((r) => ({
        ...r,
        [xKey]: String(r[xKey] ?? ""),
        [yKey]: toNumeric(r[yKey]) ?? 0,
      })),
    [rows, xKey, yKey]
  );

  const handleBarClick = (entry: Record<string, unknown>) => {
    if (!onDrillDown) return;
    const label = entry?.[xKey];
    if (label !== undefined && label !== null && String(label).trim() !== "") {
      onDrillDown(`Break down ${String(label)} by month`);
    }
  };

  if (rows.length === 0) {
    return null;
  }

  const effectiveType: ChartType =
    selectedMode === "kpi"
      ? "kpi"
      : !hasNumericSeries && selectedMode !== "table"
        ? "table"
        : selectedMode;

  return (
    <div className="space-y-3">
      {/* Manual Chart-Type Toggle Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex flex-wrap items-center gap-1 rounded-lg border border-slate-200 bg-slate-100 p-0.5">
          {(
            [
              { id: "bar", label: "Bar", Icon: BarChart3 },
              { id: "line", label: "Line", Icon: LineChartIcon },
              { id: "pie", label: "Pie", Icon: PieChartIcon },
              { id: "table", label: "Table-only", Icon: TableIcon },
            ] as const
          ).map(({ id, label, Icon }) => {
            const active = selectedMode === id;
            const disabled = id !== "table" && !hasNumericSeries;
            return (
              <button
                key={id}
                type="button"
                disabled={disabled}
                onClick={() => setSelectedMode(id)}
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                  active
                    ? "bg-white text-indigo-700 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {label}
              </button>
            );
          })}
        </div>

        {onDrillDown && effectiveType === "bar" && (
          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500">
            <MousePointerClick className="h-3.5 w-3.5 text-indigo-500" />
            Click any bar to drill down by month
          </span>
        )}
      </div>

      {/* KPI Metric Cards */}
      {effectiveType === "kpi" && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {columns.map((col) => (
            <div
              key={col}
              className="rounded-xl border border-indigo-100 bg-gradient-to-br from-indigo-50 via-white to-slate-50 p-5 shadow-xs"
            >
              <p className="text-[11px] font-semibold uppercase tracking-wider text-indigo-700">
                {col.replace(/_/g, " ")}
              </p>
              <p className="mt-2 text-3xl font-bold tracking-tight text-slate-900 tabular-nums">
                {formatValue(rows[0][col])}
              </p>
            </div>
          ))}
        </div>
      )}

      {/* Bar Chart (with click-to-drill-down) */}
      {effectiveType === "bar" && (
        <div className="h-80 w-full rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={chartData}
              margin={{ top: 10, right: 20, left: 10, bottom: chartData.length > 6 ? 40 : 20 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
              <XAxis
                dataKey={xKey}
                tick={{ fontSize: 11, fill: "#475569" }}
                interval={0}
                angle={chartData.length > 6 ? -22 : 0}
                textAnchor={chartData.length > 6 ? "end" : "middle"}
                tickLine={false}
              />
              <YAxis tick={{ fontSize: 11, fill: "#475569" }} tickLine={false} axisLine={false} />
              <Tooltip
                contentStyle={{
                  borderRadius: "10px",
                  border: "1px solid #e2e8f0",
                  boxShadow: "0 4px 12px rgba(15, 23, 42, 0.08)",
                  fontSize: "12px",
                }}
              />
              <Bar
                dataKey={yKey}
                fill="#4f46e5"
                radius={[6, 6, 0, 0]}
                className={onDrillDown ? "cursor-pointer" : ""}
                onClick={(data) => handleBarClick(data as unknown as Record<string, unknown>)}
              >
                {chartData.map((_, idx) => (
                  <Cell
                    key={idx}
                    fill={CHART_COLORS[idx % Math.min(CHART_COLORS.length, 2)] === "#4f46e5" ? "#4f46e5" : "#4338ca"}
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}

      {/* Line Chart */}
      {effectiveType === "line" && (
        <div className="h-80 w-full rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={chartData} margin={{ top: 10, right: 20, left: 10, bottom: 20 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
              <XAxis dataKey={xKey} tick={{ fontSize: 11, fill: "#475569" }} tickLine={false} />
              <YAxis tick={{ fontSize: 11, fill: "#475569" }} tickLine={false} axisLine={false} />
              <Tooltip
                contentStyle={{
                  borderRadius: "10px",
                  border: "1px solid #e2e8f0",
                  boxShadow: "0 4px 12px rgba(15, 23, 42, 0.08)",
                  fontSize: "12px",
                }}
              />
              <Line
                type="monotone"
                dataKey={yKey}
                stroke="#4f46e5"
                strokeWidth={2.5}
                dot={{ r: 4, fill: "#4f46e5", strokeWidth: 2, stroke: "#ffffff" }}
                activeDot={{ r: 6 }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}

      {/* Pie Chart */}
      {effectiveType === "pie" && (
        <div className="h-80 w-full rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={chartData}
                dataKey={yKey}
                nameKey={xKey}
                cx="50%"
                cy="50%"
                innerRadius={52}
                outerRadius={105}
                paddingAngle={2}
                label={({ name }) => String(name)}
              >
                {chartData.map((_, idx) => (
                  <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                ))}
              </Pie>
              <Tooltip
                contentStyle={{
                  borderRadius: "10px",
                  border: "1px solid #e2e8f0",
                  fontSize: "12px",
                }}
              />
              <Legend wrapperStyle={{ fontSize: "12px" }} />
            </PieChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}
