"use client";

import { useState } from "react";
import Link from "next/link";
import { Bookmark, ExternalLink, Play, Share2, Check, History } from "lucide-react";
import type { AskResponse, HistoryItem } from "@/lib/types";

export function HistoryPanel({
  items,
  savedOnly,
  onToggleSavedOnly,
  onRefresh,
  onLoadResult,
}: {
  items: HistoryItem[];
  savedOnly: boolean;
  onToggleSavedOnly: (val: boolean) => void;
  onRefresh: () => Promise<void>;
  onLoadResult: (res: AskResponse) => void;
}) {
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [runningId, setRunningId] = useState<number | null>(null);

  const handleToggleSave = async (item: HistoryItem) => {
    await fetch(`/api/history/${item.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ is_saved: !item.is_saved }),
    });
    await onRefresh();
  };

  const handleShare = async (item: HistoryItem) => {
    let token = item.share_token;
    if (!token) {
      const res = await fetch(`/api/history/${item.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ is_saved: true, generate_share_token: true }),
      });
      const updated = (await res.json()) as HistoryItem;
      token = updated.share_token;
      await onRefresh();
    }
    if (token) {
      const url = `${window.location.origin}/reports/${token}`;
      await navigator.clipboard?.writeText(url).catch(() => {});
      setCopiedId(item.id);
      setTimeout(() => setCopiedId(null), 2000);
    }
  };

  const handleRerun = async (item: HistoryItem) => {
    setRunningId(item.id);
    try {
      const res = await fetch(`/api/history/${item.id}/rerun`, { method: "POST" });
      const exec = await res.json();
      onLoadResult({
        status: exec.status,
        retries_used: 0,
        history_id: item.id,
        question: item.question,
        sql: exec.executed_sql || item.sql,
        explanation: item.explanation,
        tables_used: item.tables_used,
        columns_used: item.columns_used,
        chart_config: item.chart_config,
        columns: exec.columns || [],
        rows: exec.rows || [],
        masked_columns: exec.masked_columns || [],
        execution_ms: exec.execution_ms || 0,
        error: exec.error || null,
      });
    } finally {
      setRunningId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex items-center gap-2">
          <History className="h-5 w-5 text-indigo-600" />
          <div>
            <h2 className="text-base font-semibold text-slate-900">Query History & Saved Reports</h2>
            <p className="text-xs text-slate-500">
              Safely re-run previous queries through the sqlglot firewall or share live reports.
            </p>
          </div>
        </div>
        <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
          <input
            type="checkbox"
            checked={savedOnly}
            onChange={(e) => onToggleSavedOnly(e.target.checked)}
            className="h-4 w-4 rounded border-slate-300 text-indigo-600"
          />
          Saved only
        </label>
      </div>

      {items.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
          No queries recorded for this filter yet.
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((item) => (
            <div
              key={item.id}
              className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs space-y-3"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-semibold uppercase text-slate-700">
                      {item.role}
                    </span>
                    <span className="text-xs text-slate-400">#{item.id}</span>
                    <span className="text-xs text-slate-400">{item.created_at}</span>
                  </div>
                  <h3 className="text-sm font-semibold text-slate-900">{item.question}</h3>
                  {item.explanation && (
                    <p className="text-xs text-slate-600">{item.explanation}</p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleRerun(item)}
                    disabled={runningId === item.id}
                    className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
                  >
                    <Play className="h-3.5 w-3.5" />
                    {runningId === item.id ? "Running..." : "Re-run"}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleToggleSave(item)}
                    className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium cursor-pointer ${
                      item.is_saved
                        ? "border-amber-300 bg-amber-50 text-amber-800"
                        : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    <Bookmark className="h-3.5 w-3.5" />
                    {item.is_saved ? "Saved" : "Save"}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleShare(item)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    {copiedId === item.id ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Share2 className="h-3.5 w-3.5" />
                        Share
                      </>
                    )}
                  </button>
                  {item.share_token && (
                    <Link
                      href={`/reports/${item.share_token}`}
                      className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1.5 text-xs font-medium text-indigo-700 hover:bg-indigo-100"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      Open
                    </Link>
                  )}
                </div>
              </div>

              <pre className="overflow-x-auto rounded-lg bg-slate-900 px-3 py-2 text-[11px] text-slate-100">
                {item.sql}
              </pre>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
