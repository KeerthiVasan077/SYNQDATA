"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  BookOpen,
  Bookmark,
  Check,
  Database,
  ExternalLink,
  History,
  Play,
  RefreshCw,
  Share2,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import { AutoChart } from "@/components/AutoChart";
import { DataTable } from "@/components/DataTable";
import { ExplainCard } from "@/components/ExplainCard";
import type {
  AuditLogItem,
  ExecuteResponse,
  HistoryItem,
} from "@/types/contracts";

type TabKey = "history" | "audit";

const STATUS_BADGE: Record<string, string> = {
  SUCCESS: "border-emerald-200 bg-emerald-50 text-emerald-700",
  BLOCKED_SECURITY: "border-red-200 bg-red-50 text-red-700",
  BLOCKED_PERMISSION: "border-amber-300 bg-amber-50 text-amber-800",
  SQL_ERROR: "border-slate-300 bg-slate-100 text-slate-700",
};

export default function HistoryAndAuditPage() {
  const [tab, setTab] = useState<TabKey>("history");
  const [savedOnly, setSavedOnly] = useState(false);

  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [runningId, setRunningId] = useState<number | null>(null);
  const [drawerItem, setDrawerItem] = useState<HistoryItem | null>(null);
  const [drawerResult, setDrawerResult] = useState<ExecuteResponse | null>(null);

  const loadHistory = useCallback(async (onlySaved: boolean) => {
    const res = await fetch(`/api/history?saved_only=${onlySaved}`);
    if (res.ok) {
      setHistory(await res.json());
    }
  }, []);

  const loadAuditLogs = useCallback(async () => {
    const res = await fetch("/api/audit-logs?limit=100");
    if (res.ok) {
      setAuditLogs(await res.json());
    }
  }, []);

  const refreshAll = useCallback(async () => {
    setLoading(true);
    try {
      await Promise.all([loadHistory(savedOnly), loadAuditLogs()]);
    } finally {
      setLoading(false);
    }
  }, [savedOnly, loadHistory, loadAuditLogs]);

  useEffect(() => {
    refreshAll();
  }, [refreshAll]);

  const handleToggleSave = async (item: HistoryItem) => {
    await fetch(`/api/history/${item.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ is_saved: !item.is_saved }),
    });
    await loadHistory(savedOnly);
  };

  const handleShare = async (item: HistoryItem) => {
    let token = item.share_token;
    if (!token) {
      const res = await fetch(`/api/history/${item.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ is_saved: true, generate_share_token: true }),
      });
      if (res.ok) {
        const updated = (await res.json()) as HistoryItem;
        token = updated.share_token;
        await loadHistory(savedOnly);
      }
    }
    if (token) {
      const url = `${window.location.origin}/report/${token}`;
      await navigator.clipboard?.writeText(url).catch(() => {});
      setCopiedId(item.id);
      setTimeout(() => setCopiedId(null), 2000);
    }
  };

  const handleRerunLive = async (item: HistoryItem) => {
    setRunningId(item.id);
    setDrawerItem(item);
    setDrawerResult(null);
    try {
      const res = await fetch(`/api/history/${item.id}/rerun`, {
        method: "POST",
      });
      const data = (await res.json()) as ExecuteResponse;
      setDrawerResult(data);
      await loadAuditLogs();
    } finally {
      setRunningId(null);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {/* Shared Header */}
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <Link href="/" className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-900 text-white shadow-xs">
              <Database className="h-5 w-5 text-indigo-400" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-base font-bold tracking-tight text-slate-950">
                  SYNQDATA
                </span>
                <span className="hidden sm:inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold uppercase text-emerald-700">
                  <ShieldCheck className="h-3 w-3" />
                  Read-Only · sqlglot
                </span>
              </div>
              <p className="text-xs text-slate-500">History & Security Audit</p>
            </div>
          </Link>

          <nav className="flex items-center gap-1.5 text-xs font-semibold">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-lg border border-transparent px-3 py-1.5 text-slate-600 hover:bg-slate-100 hover:text-slate-900"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Ask Data
            </Link>
            <Link
              href="/glossary"
              className="inline-flex items-center gap-1.5 rounded-lg border border-transparent px-3 py-1.5 text-slate-600 hover:bg-slate-100 hover:text-slate-900"
            >
              <BookOpen className="h-3.5 w-3.5" />
              Business Glossary
            </Link>
            <Link
              href="/history"
              className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-indigo-700"
            >
              <History className="h-3.5 w-3.5" />
              History & Audit
            </Link>
          </nav>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-1">
            <h1 className="text-2xl font-bold tracking-tight text-slate-950">
              History & Security Audit
            </h1>
            <p className="text-sm text-slate-600">
              Re-run past queries safely on live data, share read-only reports,
              and review every firewall decision.
            </p>
          </div>

          <button
            type="button"
            onClick={refreshAll}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>

        {/* Two Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200">
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setTab("history")}
              className={`inline-flex items-center gap-1.5 border-b-2 px-4 py-2.5 text-xs font-semibold cursor-pointer ${
                tab === "history"
                  ? "border-indigo-600 text-indigo-700"
                  : "border-transparent text-slate-600 hover:text-slate-900"
              }`}
            >
              <History className="h-3.5 w-3.5" />
              Query History & Saved Reports ({history.length})
            </button>
            <button
              type="button"
              onClick={() => setTab("audit")}
              className={`inline-flex items-center gap-1.5 border-b-2 px-4 py-2.5 text-xs font-semibold cursor-pointer ${
                tab === "audit"
                  ? "border-indigo-600 text-indigo-700"
                  : "border-transparent text-slate-600 hover:text-slate-900"
              }`}
            >
              <ShieldAlert className="h-3.5 w-3.5" />
              Security Audit Log ({auditLogs.length})
            </button>
          </div>

          {tab === "history" && (
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 mb-2">
              <button
                type="button"
                onClick={() => setSavedOnly(false)}
                className={`rounded-md px-3 py-1 text-xs font-semibold cursor-pointer ${
                  !savedOnly
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-600"
                }`}
              >
                All
              </button>
              <button
                type="button"
                onClick={() => setSavedOnly(true)}
                className={`rounded-md px-3 py-1 text-xs font-semibold cursor-pointer ${
                  savedOnly
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-600"
                }`}
              >
                Saved Only
              </button>
            </div>
          )}
        </div>

        {/* History Tab */}
        {tab === "history" && (
          <div className="space-y-3">
            {history.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
                No {savedOnly ? "saved " : ""}queries found.
              </div>
            ) : (
              history.map((item) => (
                <div
                  key={item.id}
                  className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1 flex-1 min-w-[240px]">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-md border border-slate-200 bg-slate-100 px-2 py-0.5 text-[10px] font-bold uppercase text-slate-700">
                          {item.role}
                        </span>
                        <span className="text-xs text-slate-400">
                          #{item.id}
                        </span>
                        <span className="text-xs text-slate-400">
                          {item.created_at}
                        </span>
                      </div>
                      <h3 className="text-sm font-bold text-slate-900">
                        {item.question}
                      </h3>
                      {item.explanation && (
                        <p className="text-xs text-slate-600">
                          {item.explanation}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        disabled={runningId === item.id}
                        onClick={() => handleRerunLive(item)}
                        className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-600 disabled:opacity-50 cursor-pointer"
                      >
                        <Play className="h-3.5 w-3.5" />
                        {runningId === item.id ? "Running..." : "Re-run Live"}
                      </button>

                      <button
                        type="button"
                        onClick={() => handleToggleSave(item)}
                        className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold cursor-pointer ${
                          item.is_saved
                            ? "border-amber-300 bg-amber-50 text-amber-800"
                            : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                        }`}
                      >
                        <Bookmark className="h-3.5 w-3.5" />
                        {item.is_saved ? "Unsave" : "Save"}
                      </button>

                      <button
                        type="button"
                        onClick={() => handleShare(item)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        {copiedId === item.id ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-emerald-600" />
                            Copied
                          </>
                        ) : (
                          <>
                            <Share2 className="h-3.5 w-3.5" />
                            Share Link
                          </>
                        )}
                      </button>

                      {item.share_token && (
                        <Link
                          href={`/report/${item.share_token}`}
                          className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                          Open
                        </Link>
                      )}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {/* Audit Log Tab */}
        {tab === "audit" && (
          <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-xs">
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
                <thead className="bg-slate-50">
                  <tr>
                    <th className="px-4 py-3 font-semibold text-slate-700">
                      Timestamp
                    </th>
                    <th className="px-4 py-3 font-semibold text-slate-700">
                      Role
                    </th>
                    <th className="px-4 py-3 font-semibold text-slate-700">
                      Status
                    </th>
                    <th className="px-4 py-3 font-semibold text-slate-700">
                      Question & SQL
                    </th>
                    <th className="px-4 py-3 font-semibold text-slate-700">
                      Block Reason
                    </th>
                    <th className="px-4 py-3 font-semibold text-slate-700 text-right">
                      Time (ms)
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {auditLogs.length === 0 ? (
                    <tr>
                      <td
                        colSpan={6}
                        className="px-4 py-10 text-center text-slate-500"
                      >
                        No audit events recorded yet.
                      </td>
                    </tr>
                  ) : (
                    auditLogs.map((log) => (
                      <tr
                        key={log.id}
                        className="hover:bg-slate-50/70 align-top"
                      >
                        <td className="whitespace-nowrap px-4 py-3 text-slate-500">
                          {log.created_at}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3">
                          <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-bold uppercase text-slate-700">
                            {log.role}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3">
                          <span
                            className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                              STATUS_BADGE[log.status] ||
                              "border-slate-300 bg-slate-100 text-slate-700"
                            }`}
                          >
                            {log.status}
                          </span>
                        </td>
                        <td className="max-w-md px-4 py-3">
                          <p className="font-semibold text-slate-900">
                            {log.question}
                          </p>
                          <code
                            className="mt-1 block truncate font-mono text-[11px] text-slate-500"
                            title={log.sql}
                          >
                            {log.sql}
                          </code>
                        </td>
                        <td className="max-w-xs px-4 py-3 text-slate-600">
                          {log.block_reason || "—"}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right font-mono text-slate-600 tabular-nums">
                          {log.execution_ms} ms
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </main>

      {/* Live Re-run Drawer / Modal */}
      {drawerItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
          onClick={() => setDrawerItem(null)}
        >
          <div
            className="max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="rounded bg-indigo-50 px-2 py-0.5 text-[10px] font-bold uppercase text-indigo-700 border border-indigo-200">
                  Live Re-run · {drawerItem.role}
                </span>
                <h2 className="mt-1 text-lg font-bold text-slate-950">
                  {drawerItem.question}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setDrawerItem(null)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {!drawerResult ? (
              <div className="py-12 text-center text-sm text-slate-500">
                Executing saved SQL safely through the firewall on live data...
              </div>
            ) : (
              <div className="space-y-4">
                {drawerResult.status !== "SUCCESS" && drawerResult.error && (
                  <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-xs text-red-900">
                    <p className="font-bold">{drawerResult.status}</p>
                    <p className="mt-0.5">{drawerResult.error}</p>
                  </div>
                )}

                <ExplainCard
                  explanation={drawerItem.explanation}
                  sql={drawerResult.executed_sql || drawerItem.sql}
                  tablesUsed={drawerItem.tables_used}
                  columnsUsed={drawerItem.columns_used}
                  maskedColumns={drawerResult.masked_columns}
                  retriesUsed={0}
                />

                {drawerResult.status === "SUCCESS" && (
                  <>
                    <AutoChart
                      columns={drawerResult.columns}
                      rows={drawerResult.rows}
                      chartConfig={drawerItem.chart_config}
                    />
                    <DataTable
                      columns={drawerResult.columns}
                      rows={drawerResult.rows}
                      maskedColumns={drawerResult.masked_columns}
                    />
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
