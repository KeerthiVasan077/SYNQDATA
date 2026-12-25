"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Code2, Lock, RefreshCw, ShieldCheck } from "lucide-react";
import { ResultVisualizer } from "@/components/ResultVisualizer";
import type { ReportResponse } from "@/lib/types";

export default function SharedReportPage() {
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
        throw new Error(data.error || "Report not found");
      }
      setReport(data as ReportResponse);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load shared report");
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  return (
    <div className="min-h-screen bg-slate-50 py-8 px-4 sm:px-6">
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Workspace
          </Link>

          <button
            type="button"
            onClick={loadReport}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh Live Data
          </button>
        </div>

        {loading && !report ? (
          <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
            Loading live report...
          </div>
        ) : error ? (
          <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-800">
            {error}
          </div>
        ) : report ? (
          <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="rounded bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold uppercase text-indigo-700 border border-indigo-200">
                    {report.role}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700 border border-emerald-200">
                    <ShieldCheck className="h-3 w-3" />
                    Live Read-Only Report · {report.execution_ms} ms
                  </span>
                </div>
                <h1 className="text-xl font-bold text-slate-900">{report.question}</h1>
                <p className="text-sm text-slate-600">{report.explanation}</p>
              </div>
            </div>

            {report.masked_columns.length > 0 && (
              <div className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-800">
                <Lock className="h-3.5 w-3.5" />
                PII columns automatically masked: {report.masked_columns.join(", ")}
              </div>
            )}

            {report.status === "SUCCESS" ? (
              <ResultVisualizer
                columns={report.columns}
                rows={report.rows}
                chartConfig={report.chart_config}
                maskedColumns={report.masked_columns}
              />
            ) : (
              <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-xs text-red-800">
                {report.error || `Report failed with status ${report.status}`}
              </div>
            )}

            <div className="border-t border-slate-100 pt-4 space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-medium text-slate-600">
                <Code2 className="h-3.5 w-3.5" />
                Executed SQL
              </div>
              <pre className="overflow-x-auto rounded-lg bg-slate-900 p-3 text-xs text-slate-100">
                {report.executed_sql || report.sql}
              </pre>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
