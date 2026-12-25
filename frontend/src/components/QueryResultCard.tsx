"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Bookmark,
  Check,
  Code2,
  Copy,
  ExternalLink,
  Lock,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Share2,
  AlertTriangle,
} from "lucide-react";
import { ResultVisualizer } from "./ResultVisualizer";
import type { AskResponse, HistoryItem } from "@/lib/types";

export function QueryResultCard({
  result,
  onSaved,
}: {
  result: AskResponse;
  onSaved?: () => Promise<void>;
}) {
  const [showSql, setShowSql] = useState(true);
  const [copiedSql, setCopiedSql] = useState(false);
  const [saved, setSaved] = useState(false);
  const [shareToken, setShareToken] = useState<string | null>(null);
  const [copiedShare, setCopiedShare] = useState(false);

  const copySql = async () => {
    await navigator.clipboard?.writeText(result.sql).catch(() => {});
    setCopiedSql(true);
    setTimeout(() => setCopiedSql(false), 1800);
  };

  const handleSave = async () => {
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

  const handleShare = async () => {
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
      setTimeout(() => setCopiedShare(false), 2000);
    }
  };

  const isSuccess = result.status === "SUCCESS";

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
      {/* Header & Status Pills */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <h3 className="text-base font-semibold text-slate-900">{result.question}</h3>
          <p className="text-sm text-slate-600">{result.explanation}</p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {result.status === "SUCCESS" && (
            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
              <ShieldCheck className="h-3.5 w-3.5" />
              SUCCESS · {result.execution_ms} ms
            </span>
          )}
          {result.status === "BLOCKED_SECURITY" && (
            <span className="inline-flex items-center gap-1 rounded-full border border-red-200 bg-red-50 px-2.5 py-0.5 text-xs font-semibold text-red-700">
              <ShieldAlert className="h-3.5 w-3.5" />
              BLOCKED_SECURITY
            </span>
          )}
          {result.status === "BLOCKED_PERMISSION" && (
            <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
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
          {result.retries_used > 0 && (
            <span className="inline-flex items-center gap-1 rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-xs font-medium text-indigo-700">
              <Sparkles className="h-3 w-3" />
              Self-healed ({result.retries_used} {result.retries_used === 1 ? "retry" : "retries"})
            </span>
          )}
        </div>
      </div>

      {/* Lineage & PII Masking Notice */}
      <div className="flex flex-wrap items-center gap-2 text-xs">
        {result.tables_used.length > 0 && (
          <div className="flex flex-wrap items-center gap-1">
            <span className="font-medium text-slate-500">Tables:</span>
            {result.tables_used.map((tbl) => (
              <span
                key={tbl}
                className="rounded bg-slate-100 px-2 py-0.5 font-mono text-[11px] text-slate-700"
              >
                {tbl}
              </span>
            ))}
          </div>
        )}
        {result.masked_columns.length > 0 && (
          <span className="inline-flex items-center gap-1 rounded border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800">
            <Lock className="h-3 w-3" />
            PII masked: {result.masked_columns.join(", ")}
          </span>
        )}
      </div>

      {/* Error / Block Alert */}
      {!isSuccess && result.error && (
        <div
          className={`rounded-lg border p-3.5 text-xs ${
            result.status === "BLOCKED_PERMISSION"
              ? "border-amber-200 bg-amber-50 text-amber-900"
              : "border-red-200 bg-red-50 text-red-900"
          }`}
        >
          <p className="font-semibold">
            {result.status === "BLOCKED_SECURITY"
              ? "Blocked by sqlglot Security Firewall"
              : result.status === "BLOCKED_PERMISSION"
                ? "Blocked by Role Table Permissions"
                : "SQL Execution Error"}
          </p>
          <p className="mt-1">{result.error}</p>
        </div>
      )}

      {/* Visualization & Data Table */}
      {isSuccess && (
        <ResultVisualizer
          columns={result.columns}
          rows={result.rows}
          chartConfig={result.chart_config}
          maskedColumns={result.masked_columns}
        />
      )}

      {/* Footer Actions & Inspectable SQL */}
      <div className="border-t border-slate-100 pt-3 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setShowSql((v) => !v)}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
          >
            <Code2 className="h-3.5 w-3.5" />
            {showSql ? "Hide generated SQL" : "Inspect generated SQL"}
          </button>

          {result.history_id && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleSave}
                className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium cursor-pointer ${
                  saved
                    ? "border-amber-300 bg-amber-50 text-amber-800"
                    : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                }`}
              >
                <Bookmark className="h-3.5 w-3.5" />
                {saved ? "Saved" : "Save"}
              </button>
              <button
                type="button"
                onClick={handleShare}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                {copiedShare ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                    Link copied
                  </>
                ) : (
                  <>
                    <Share2 className="h-3.5 w-3.5" />
                    Share report
                  </>
                )}
              </button>
              {shareToken && (
                <Link
                  href={`/reports/${shareToken}`}
                  className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-xs font-medium text-indigo-700 hover:bg-indigo-100"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  Open report
                </Link>
              )}
            </div>
          )}
        </div>

        {showSql && (
          <div className="relative">
            <pre className="overflow-x-auto rounded-lg bg-slate-900 p-3 pr-16 text-xs text-slate-100">
              {result.sql}
            </pre>
            <button
              type="button"
              onClick={copySql}
              className="absolute right-2 top-2 inline-flex items-center gap-1 rounded border border-slate-700 bg-slate-800 px-2 py-1 text-[11px] text-slate-200 hover:bg-slate-700 cursor-pointer"
            >
              {copiedSql ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
              {copiedSql ? "Copied" : "Copy"}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
