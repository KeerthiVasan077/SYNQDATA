"use client";

import { ShieldAlert, RefreshCw } from "lucide-react";
import type { AuditLogItem } from "@/lib/types";

const STATUS_STYLE: Record<string, string> = {
  SUCCESS: "bg-emerald-50 text-emerald-700 border-emerald-200",
  BLOCKED_SECURITY: "bg-red-50 text-red-700 border-red-200",
  BLOCKED_PERMISSION: "bg-amber-50 text-amber-800 border-amber-200",
  SQL_ERROR: "bg-rose-50 text-rose-700 border-rose-200",
};

export function AuditLogsPanel({
  logs,
  onRefresh,
}: {
  logs: AuditLogItem[];
  onRefresh: () => Promise<void>;
}) {
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex items-center gap-2">
          <ShieldAlert className="h-5 w-5 text-indigo-600" />
          <div>
            <h2 className="text-base font-semibold text-slate-900">Security & Execution Audit Logs</h2>
            <p className="text-xs text-slate-500">
              Every query execution, firewall block, and permission check recorded in app_meta.db.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onRefresh}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Refresh
        </button>
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-xs">
        <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
          <thead className="bg-slate-50">
            <tr>
              <th className="px-3.5 py-2.5 font-semibold text-slate-700">Time</th>
              <th className="px-3.5 py-2.5 font-semibold text-slate-700">Role</th>
              <th className="px-3.5 py-2.5 font-semibold text-slate-700">Status</th>
              <th className="px-3.5 py-2.5 font-semibold text-slate-700">Question / SQL</th>
              <th className="px-3.5 py-2.5 font-semibold text-slate-700">Reason</th>
              <th className="px-3.5 py-2.5 font-semibold text-slate-700">Latency</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {logs.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                  No audit events recorded yet.
                </td>
              </tr>
            ) : (
              logs.map((log) => (
                <tr key={log.id} className="hover:bg-slate-50/70 align-top">
                  <td className="whitespace-nowrap px-3.5 py-2.5 text-slate-500">
                    {log.created_at}
                  </td>
                  <td className="whitespace-nowrap px-3.5 py-2.5">
                    <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-semibold uppercase text-slate-700">
                      {log.role}
                    </span>
                  </td>
                  <td className="whitespace-nowrap px-3.5 py-2.5">
                    <span
                      className={`inline-flex rounded border px-2 py-0.5 text-[11px] font-semibold ${
                        STATUS_STYLE[log.status] || "bg-slate-100 text-slate-700 border-slate-200"
                      }`}
                    >
                      {log.status}
                    </span>
                  </td>
                  <td className="max-w-md px-3.5 py-2.5">
                    <p className="font-medium text-slate-900">{log.question}</p>
                    <code className="mt-1 block truncate text-[11px] text-slate-500" title={log.sql}>
                      {log.sql}
                    </code>
                  </td>
                  <td className="max-w-xs px-3.5 py-2.5 text-slate-600">
                    {log.block_reason || "—"}
                  </td>
                  <td className="whitespace-nowrap px-3.5 py-2.5 text-slate-500">
                    {log.execution_ms} ms
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
