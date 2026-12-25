"use client";

import { useState } from "react";
import {
  Check,
  ChevronDown,
  ChevronRight,
  Code2,
  Columns3,
  Copy,
  Lock,
  Sparkles,
  Table2,
} from "lucide-react";

export function ExplainCard({
  explanation,
  sql,
  tablesUsed,
  columnsUsed,
  maskedColumns,
  retriesUsed,
  defaultSqlOpen = false,
}: {
  explanation: string;
  sql: string;
  tablesUsed: string[];
  columnsUsed: string[];
  maskedColumns: string[];
  retriesUsed: number;
  defaultSqlOpen?: boolean;
}) {
  const [sqlOpen, setSqlOpen] = useState(defaultSqlOpen);
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    await navigator.clipboard?.writeText(sql).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="rounded-xl border border-slate-200/90 bg-slate-50/70 p-4 space-y-3">
      {/* Plain-English explanation & smart badges */}
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-1 flex-1 min-w-[240px]">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            How this answer was calculated
          </p>
          <p className="text-sm leading-relaxed text-slate-800">{explanation}</p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {maskedColumns.length > 0 && (
            <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
              <Lock className="h-3 w-3" />
              PII Auto-Masked ({maskedColumns.join(", ")})
            </span>
          )}
          {retriesUsed > 0 && (
            <span className="inline-flex items-center gap-1 rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700">
              <Sparkles className="h-3 w-3" />
              Self-Healed ({retriesUsed} {retriesUsed === 1 ? "fix" : "fixes"})
            </span>
          )}
        </div>
      </div>

      {/* Accessed tables & columns chips */}
      {(tablesUsed.length > 0 || columnsUsed.length > 0) && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pt-0.5 text-xs">
          {tablesUsed.length > 0 && (
            <div className="flex flex-wrap items-center gap-1">
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 mr-0.5">
                <Table2 className="h-3 w-3" />
                Tables:
              </span>
              {tablesUsed.map((tbl) => (
                <span
                  key={tbl}
                  className="rounded-md border border-slate-200 bg-white px-2 py-0.5 font-mono text-[11px] font-medium text-slate-700"
                >
                  {tbl}
                </span>
              ))}
            </div>
          )}

          {columnsUsed.length > 0 && (
            <div className="flex flex-wrap items-center gap-1">
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 mr-0.5">
                <Columns3 className="h-3 w-3" />
                Columns:
              </span>
              {columnsUsed.slice(0, 8).map((col) => (
                <span
                  key={col}
                  className="rounded-md border border-slate-200 bg-white px-2 py-0.5 font-mono text-[11px] text-slate-600"
                >
                  {col}
                </span>
              ))}
              {columnsUsed.length > 8 && (
                <span className="text-[11px] text-slate-400">
                  +{columnsUsed.length - 8} more
                </span>
              )}
            </div>
          )}
        </div>
      )}

      {/* Collapsible SQL code block with Copy button */}
      <div className="border-t border-slate-200/70 pt-2.5">
        <button
          type="button"
          onClick={() => setSqlOpen((prev) => !prev)}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-indigo-700 transition-colors cursor-pointer"
        >
          <Code2 className="h-3.5 w-3.5" />
          <span>{sqlOpen ? "Hide Generated SQL" : "View Generated SQL"}</span>
          {sqlOpen ? (
            <ChevronDown className="h-3.5 w-3.5" />
          ) : (
            <ChevronRight className="h-3.5 w-3.5" />
          )}
        </button>

        {sqlOpen && (
          <div className="relative mt-2">
            <pre className="overflow-x-auto rounded-lg bg-slate-950 p-3.5 pr-20 font-mono text-xs leading-relaxed text-slate-100 border border-slate-800">
              {sql}
            </pre>
            <button
              type="button"
              onClick={handleCopy}
              className="absolute right-2.5 top-2.5 inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-800/90 px-2.5 py-1 text-[11px] font-medium text-slate-200 hover:bg-slate-700 transition-colors cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="h-3 w-3 text-emerald-400" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="h-3 w-3" />
                  Copy
                </>
              )}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
