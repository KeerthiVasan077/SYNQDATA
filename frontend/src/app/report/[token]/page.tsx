"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  Database,
  Lock,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { AutoChart } from "@/components/AutoChart";
import { DataTable } from "@/components/DataTable";
import { ExplainCard } from "@/components/ExplainCard";
import type { ReportResponse } from "@/types/contracts";

export default function ExecutiveReportPage() {
  const params = useParams<{ token: string }>();
  const token = params?.token;

  const [report, setReport] = useState<ReportResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadReport = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/reports/${encodeURIComponent(token)}`);
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Shared report not found");
      }
      setReport(data as ReportResponse);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load shared report"
      );
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Executive Header */}
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-900 text-white">
              <Database className="h-4 w-4 text-indigo-400" />
            </div>
            <div>
              <p className="text-xs font-bold tracking-tight text-slate-950">
                SYNQDATA Executive Report
              </p>
              <p className="text-[11px] text-slate-500">
                Live Read-Only Snapshot
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Workspace
            </Link>
            <button
              type="button"
              onClick={loadReport}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-600 disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`}
              />
              Refresh Live
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
        {loading && !report ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center text-sm text-slate-500">
            Loading live executive report...
          </div>
        ) : error ? (
          <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-sm text-red-800">
            {error}
          </div>
        ) : report ? (
          <article className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-xs space-y-6">
            {/* Title & Badges */}
            <div className="space-y-2 border-b border-slate-100 pb-5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-md border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[10px] font-bold uppercase text-indigo-700">
                  {report.role}
                </span>
                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                  <ShieldCheck className="h-3 w-3" />
                  Live · {report.execution_ms} ms
                </span>
                <span className="text-xs text-slate-400">
                  Created {report.created_at}
                </span>
              </div>
              <h1 className="text-2xl font-bold tracking-tight text-slate-950">
                {report.question}
              </h1>
            </div>

            {report.masked_columns.length > 0 && (
              <div className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-800">
                <Lock className="h-3.5 w-3.5" />
                PII columns automatically masked:{" "}
                {report.masked_columns.join(", ")}
              </div>
            )}

            {/* Explainable SQL Card */}
            <ExplainCard
              explanation={report.explanation}
              sql={report.executed_sql || report.sql}
              tablesUsed={report.tables_used}
              columnsUsed={report.columns_used}
              maskedColumns={report.masked_columns}
              retriesUsed={0}
            />

            {/* Visualization & Data Table */}
            {report.status === "SUCCESS" ? (
              <div className="space-y-5">
                <AutoChart
                  columns={report.columns}
                  rows={report.rows}
                  chartConfig={report.chart_config}
                />
                <DataTable
                  columns={report.columns}
                  rows={report.rows}
                  maskedColumns={report.masked_columns}
                  filename={`synqdata-report-${report.history_id}.csv`}
                />
              </div>
            ) : (
              <div className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-4 text-xs text-red-900">
                <ShieldAlert className="h-4 w-4 shrink-0 text-red-700 mt-0.5" />
                <div>
                  <p className="font-bold">{report.status}</p>
                  <p className="mt-0.5">
                    {report.error || "Report failed to execute safely."}
                  </p>
                </div>
              </div>
            )}
          </article>
        ) : null}
      </main>
    </div>
  );
}
