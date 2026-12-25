"use client";

import { useCallback, useEffect, useState } from "react";
import {
  BookOpen,
  Database,
  History,
  MessageSquarePlus,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
} from "lucide-react";
import { AuditLogsPanel } from "@/components/AuditLogsPanel";
import { GlossaryPanel } from "@/components/GlossaryPanel";
import { HistoryPanel } from "@/components/HistoryPanel";
import { QueryResultCard } from "@/components/QueryResultCard";
import { RoleSwitcher } from "@/components/RoleSwitcher";
import { SchemaExplorer } from "@/components/SchemaExplorer";
import type {
  AskContextTurn,
  AskResponse,
  AuditLogItem,
  GlossaryItem,
  HistoryItem,
  Role,
  SchemaResponse,
} from "@/lib/types";

type ActiveTab = "workspace" | "glossary" | "history" | "audit";

const STARTER_PROMPTS: Record<Role, string[]> = {
  sales: [
    "Top 5 products by revenue from successful orders",
    "Monthly sales revenue trend in 2026",
    "List customers with their city and email",
    "Show me employee salaries", // RBAC test prompt
  ],
  hr: [
    "Average salary and headcount by department",
    "Attendance breakdown across all statuses",
    "List employees hired after 2023 with their titles and salaries",
  ],
  finance: [
    "Total expenses by category",
    "Monthly expenses vs monthly targets by department",
    "Invoice status breakdown and total amounts",
  ],
  admin: [
    "Top 5 products by revenue",
    "Department expenses vs total payroll salary",
    "Monthly order revenue vs invoice totals in 2026",
  ],
};

export default function HomePage() {
  const [role, setRole] = useState<Role>("sales");
  const [activeTab, setActiveTab] = useState<ActiveTab>("workspace");

  const [schema, setSchema] = useState<SchemaResponse | null>(null);
  const [schemaLoading, setSchemaLoading] = useState(false);

  const [glossary, setGlossary] = useState<GlossaryItem[]>([]);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [savedOnly, setSavedOnly] = useState(false);
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);

  const [question, setQuestion] = useState("");
  const [asking, setAsking] = useState(false);
  const [askError, setAskError] = useState<string | null>(null);
  const [results, setResults] = useState<AskResponse[]>([]);
  const [contextTurns, setContextTurns] = useState<AskContextTurn[]>([]);

  const loadSchema = useCallback(async (targetRole: Role) => {
    setSchemaLoading(true);
    try {
      const res = await fetch(`/api/schema?role=${targetRole}`);
      if (res.ok) {
        setSchema(await res.json());
      } else {
        setSchema(null);
      }
    } catch {
      setSchema(null);
    } finally {
      setSchemaLoading(false);
    }
  }, []);

  const loadGlossary = useCallback(async () => {
    const res = await fetch("/api/glossary").catch(() => null);
    if (res && res.ok) {
      setGlossary(await res.json());
    }
  }, []);

  const loadHistory = useCallback(async (targetRole: Role, onlySaved: boolean) => {
    const res = await fetch(
      `/api/history?role=${targetRole}&saved_only=${onlySaved}`
    ).catch(() => null);
    if (res && res.ok) {
      setHistory(await res.json());
    }
  }, []);

  const loadAuditLogs = useCallback(async () => {
    const res = await fetch("/api/audit-logs?limit=50").catch(() => null);
    if (res && res.ok) {
      setAuditLogs(await res.json());
    }
  }, []);

  useEffect(() => {
    loadSchema(role);
    loadHistory(role, savedOnly);
  }, [role, savedOnly, loadSchema, loadHistory]);

  useEffect(() => {
    loadGlossary();
    loadAuditLogs();
  }, [loadGlossary, loadAuditLogs]);

  const handleRoleChange = (nextRole: Role) => {
    setRole(nextRole);
    setContextTurns([]);
    setAskError(null);
  };

  const submitQuestion = async (promptText: string) => {
    const q = promptText.trim();
    if (!q || asking) return;
    setAsking(true);
    setAskError(null);
    setActiveTab("workspace");

    try {
      const res = await fetch("/api/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          role,
          question: q,
          conversation_context: contextTurns,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Request failed");
      }
      const askResult = data as AskResponse;
      setResults((prev) => [askResult, ...prev]);
      if (askResult.status === "SUCCESS") {
        setContextTurns((prev) => [
          ...prev,
          {
            question: q,
            sql: askResult.sql,
            explanation: askResult.explanation,
          },
        ]);
      }
      setQuestion("");
      loadHistory(role, savedOnly);
      loadAuditLogs();
    } catch (err) {
      setAskError(err instanceof Error ? err.message : "Failed to execute question");
    } finally {
      setAsking(false);
    }
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    submitQuestion(question);
  };

  return (
    <div className="min-h-screen flex flex-col">
      {/* Top Navigation */}
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur-xs">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-xs">
              <Database className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-bold tracking-tight text-slate-900">
                  Talk-to-Your-Database
                </h1>
                <span className="hidden sm:inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
                  <ShieldCheck className="h-3 w-3" />
                  Read-Only + sqlglot Firewall
                </span>
              </div>
              <p className="text-xs text-slate-500">
                Role-scoped analytics · Automatic PII masking · Self-healing SQL
              </p>
            </div>
          </div>

          <RoleSwitcher role={role} onChange={handleRoleChange} />
        </div>

        {/* Sub-navigation Tabs */}
        <div className="mx-auto flex max-w-7xl items-center gap-1 px-4 sm:px-6 border-t border-slate-100 bg-slate-50/70">
          {(
            [
              { id: "workspace", label: "Query Workspace", Icon: Sparkles },
              { id: "glossary", label: `Business Glossary (${glossary.length})`, Icon: BookOpen },
              { id: "history", label: `History & Saved (${history.length})`, Icon: History },
              { id: "audit", label: `Audit Logs (${auditLogs.length})`, Icon: ShieldAlert },
            ] as const
          ).map(({ id, label, Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`inline-flex items-center gap-1.5 border-b-2 px-3.5 py-2.5 text-xs font-semibold transition-colors cursor-pointer ${
                  active
                    ? "border-indigo-600 text-indigo-700"
                    : "border-transparent text-slate-600 hover:text-slate-900"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {label}
              </button>
            );
          })}
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6">
        {activeTab === "workspace" && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Sidebar */}
            <aside className="space-y-4 lg:col-span-4 xl:col-span-3">
              <SchemaExplorer schema={schema} loading={schemaLoading} />

              <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs space-y-2.5">
                <h2 className="text-sm font-semibold text-slate-900">
                  Sample Questions ({role.toUpperCase()})
                </h2>
                <div className="space-y-1.5">
                  {STARTER_PROMPTS[role].map((sample) => (
                    <button
                      key={sample}
                      type="button"
                      onClick={() => submitQuestion(sample)}
                      disabled={asking}
                      className="w-full rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 text-left text-xs text-slate-700 hover:border-indigo-300 hover:bg-indigo-50/60 transition-colors cursor-pointer disabled:opacity-50"
                    >
                      {sample}
                    </button>
                  ))}
                </div>
              </div>

              {glossary.length > 0 && (
                <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs space-y-2">
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-semibold text-slate-900">Active Glossary</h2>
                    <button
                      type="button"
                      onClick={() => setActiveTab("glossary")}
                      className="text-xs font-medium text-indigo-600 hover:underline cursor-pointer"
                    >
                      Manage
                    </button>
                  </div>
                  <div className="space-y-2">
                    {glossary.slice(0, 4).map((g) => (
                      <div key={g.id} className="rounded-lg bg-slate-50 p-2 text-xs">
                        <p className="font-semibold text-slate-800">{g.term}</p>
                        <p className="text-slate-500 mt-0.5">{g.definition}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </aside>

            {/* Query Workspace */}
            <section className="space-y-5 lg:col-span-8 xl:col-span-9">
              <form
                onSubmit={handleFormSubmit}
                className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label htmlFor="question-input" className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Ask your database as{" "}
                    <span className="text-indigo-600">{role.toUpperCase()}</span>
                  </label>
                  {contextTurns.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setContextTurns([])}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2 py-0.5 text-[11px] text-slate-600 hover:bg-slate-50 cursor-pointer"
                    >
                      <MessageSquarePlus className="h-3 w-3" />
                      Clear follow-up context ({contextTurns.length})
                    </button>
                  )}
                </div>

                <div className="flex gap-2">
                  <input
                    id="question-input"
                    type="text"
                    value={question}
                    onChange={(e) => setQuestion(e.target.value)}
                    placeholder={`Ask a question about ${schema?.allowed_tables.join(", ") || "your data"}...`}
                    className="flex-1 rounded-xl border border-slate-300 px-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={asking || !question.trim()}
                    className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
                  >
                    <Send className="h-4 w-4" />
                    {asking ? "Analyzing..." : "Ask"}
                  </button>
                </div>

                {askError && (
                  <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
                    {askError}
                  </div>
                )}
              </form>

              {results.length > 0 && (
                <div className="flex items-center justify-between">
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Results ({results.length})
                  </h2>
                  <button
                    type="button"
                    onClick={() => setResults([])}
                    className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-slate-800 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Clear results
                  </button>
                </div>
              )}

              {results.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center space-y-2">
                  <Sparkles className="mx-auto h-7 w-7 text-indigo-500" />
                  <h3 className="text-sm font-semibold text-slate-900">
                    Ask a business question in plain English
                  </h3>
                  <p className="mx-auto max-w-md text-xs text-slate-500">
                    Your question is scoped strictly to the{" "}
                    <span className="font-semibold text-slate-700">{role.toUpperCase()}</span>{" "}
                    tables, validated through the <code className="font-mono">sqlglot</code>{" "}
                    firewall, executed read-only, and auto-visualized.
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  {results.map((res, idx) => (
                    <QueryResultCard
                      key={`${res.history_id ?? "err"}-${idx}`}
                      result={res}
                      onSaved={() => loadHistory(role, savedOnly)}
                    />
                  ))}
                </div>
              )}
            </section>
          </div>
        )}

        {activeTab === "glossary" && (
          <GlossaryPanel items={glossary} onRefresh={loadGlossary} />
        )}

        {activeTab === "history" && (
          <HistoryPanel
            items={history}
            savedOnly={savedOnly}
            onToggleSavedOnly={setSavedOnly}
            onRefresh={() => loadHistory(role, savedOnly)}
            onLoadResult={(res) => {
              setResults((prev) => [res, ...prev]);
              setActiveTab("workspace");
            }}
          />
        )}

        {activeTab === "audit" && (
          <AuditLogsPanel logs={auditLogs} onRefresh={loadAuditLogs} />
        )}
      </main>
    </div>
  );
}
