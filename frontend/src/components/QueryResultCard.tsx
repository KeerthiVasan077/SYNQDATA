"use client";

import { useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Bookmark,
  Check,
  ExternalLink,
  Lock,
  Share2,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { AutoChart } from "./AutoChart";
import { DataTable } from "./DataTable";
import { ExplainCard } from "./ExplainCard";
import type { AskResponse, HistoryItem } from "@/types/contracts";

export function QueryResultCard({
  result,
  onSaved,
  onDrillDown,
}: {
  result: AskResponse;
  onSaved?: () => Promise<void>;
  onDrillDown?: (followUpQuestion: string) => void;
}) {
  const [saved, setSaved] = useState(false);
  const [shareToken, setShareToken] = useState<string | null>(null);
  const [copiedShare, setCopiedShare] = useState(false);

  const handleSaveReport = async () => {
    if (!result.history_id) return;
    const res = await fetch(`/api/history/${result.history_id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ is_saved: true }),
    });
    if (res.ok) {
      setSaved(true);
      await onSaved?.();
    }
  };

  const handleCopyShareLink = async () => {
    if (!result.history_id) return;
    let token = shareToken;
    if (!token) {
      const res = await fetch(`/api/history/${result.history_id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ is_saved: true, generate_share_token: true }),
      });
      if (res.ok) {
        const updated = (await res.json()) as HistoryItem;
        token = updated.share_token;
        setShareToken(token);
        setSaved(true);
        await onSaved?.();
      }
    }
    if (token) {
      const url = `${window.location.origin}/reports/${token}`;
      await navigator.clipboard?.writeText(url).catch(() => {});
      setCopiedShare(true);
      setTimeout(() => setCopiedShare(false), 2200);
    }
  };

  const isSuccess = result.status === "SUCCESS";
  const isBlockedSecurity = result.status === "BLOCKED_SECURITY";
  const isBlockedPermission = result.status === "BLOCKED_PERMISSION";

  return (
    <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
      {/* Header Row */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h3 className="text-base font-bold tracking-tight text-slate-900">
          {result.question}
        </h3>

        <div className="flex flex-wrap items-center gap-2">
          {isSuccess && (
            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
              <ShieldCheck className="h-3.5 w-3.5" />
              SUCCESS · {result.execution_ms} ms
            </span>
          )}
          {isBlockedSecurity && (
            <span className="inline-flex items-center gap-1 rounded-full border border-red-200 bg-red-50 px-2.5 py-0.5 text-xs font-semibold text-red-700">
              <ShieldAlert className="h-3.5 w-3.5" />
              BLOCKED_SECURITY
            </span>
          )}
          {isBlockedPermission && (
            <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
              <Lock className="h-3.5 w-3.5" />
              BLOCKED_PERMISSION
            </span>
          )}
          {result.status === "SQL_ERROR" && (
            <span className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2.5 py-0.5 text-xs font-semibold text-rose-700">
              <AlertTriangle className="h-3.5 w-3.5" />
              SQL_ERROR
            </span>
          )}

          {result.history_id && (
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={handleSaveReport}
                className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                  saved
                    ? "border-amber-300 bg-amber-50 text-amber-800"
                    : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                }`}
              >
                <Bookmark className="h-3.5 w-3.5" />
                {saved ? "Saved Report" : "Save Report"}
              </button>
              <button
                type="button"
                onClick={handleCopyShareLink}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
              >
                {copiedShare ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                    Link Copied
                  </>
                ) : (
                  <>
                    <Share2 className="h-3.5 w-3.5" />
                    Copy Share Link
                  </>
                )}
              </button>
              {shareToken && (
                <Link
                  href={`/reports/${shareToken}`}
                  className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  Open
                </Link>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Policy Alert Banner for BLOCKED_SECURITY / BLOCKED_PERMISSION */}
      {(isBlockedSecurity || isBlockedPermission || result.status === "SQL_ERROR") &&
        result.error && (
          <div
            role="alert"
            className={`flex items-start gap-3 rounded-xl border p-4 text-xs ${
              isBlockedPermission
                ? "border-amber-300 bg-amber-50 text-amber-950"
                : "border-red-300 bg-red-50 text-red-950"
            }`}
          >
            {isBlockedPermission ? (
              <Lock className="h-4 w-4 shrink-0 text-amber-700 mt-0.5" />
            ) : (
              <ShieldAlert className="h-4 w-4 shrink-0 text-red-700 mt-0.5" />
            )}
            <div className="space-y-0.5">
              <p className="font-bold">
                {isBlockedSecurity
                  ? "Security Firewall Policy Block"
                  : isBlockedPermission
                    ? "Role Permission Policy Block"
                    : "SQL Execution Error"}
              </p>
              <p className="leading-relaxed">{result.error}</p>
            </div>
          </div>
        )}

      {/* ExplainCard */}
      <ExplainCard
        explanation={result.explanation}
        sql={result.sql}
        tablesUsed={result.tables_used}
        columnsUsed={result.columns_used}
        maskedColumns={result.masked_columns}
        retriesUsed={result.retries_used}
        defaultSqlOpen={!isSuccess}
      />

      {/* Visualization + Data Table */}
      {isSuccess && (
        <div className="space-y-4 pt-1">
          <AutoChart
            columns={result.columns}
            rows={result.rows}
            chartConfig={result.chart_config}
            onDrillDown={onDrillDown}
          />
          <DataTable
            columns={result.columns}
            rows={result.rows}
            maskedColumns={result.masked_columns}
          />
        </div>
      )}
    </article>
  );
}
