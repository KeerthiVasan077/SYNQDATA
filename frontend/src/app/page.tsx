"use client";

import { useCallback, useEffect, useState } from "react";
import {
  BookOpen,
  Database,
  History,
  MessageSquarePlus,
  Send,
  ShieldAlert,
  ShieldBan,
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
} from "@/types/contracts";

type ActiveTab = "ask" | "glossary" | "history";

const STARTER_PROMPTS: Record<Role, string[]> = {
  sales: [
    "Top 5 products by revenue from successful orders",
    "Monthly revenue trend across the last 6 months",
    "Active customers with their city and email",
  ],
  hr: [
    "Average salary and headcount by department",
    "Attendance breakdown across present, remote, leave, and absent",
    "List employees hired after 2023 with title and salary",
  ],
  finance: [
    "Total expenses by category",
    "Monthly expenses vs monthly targets by department",
    "Invoice status breakdown and total amounts",
  ],
  admin: [
    "Top 5 products by revenue from successful orders",
    "Department expenses vs total employee salary",
    "Monthly order revenue vs invoice amounts",
  ],
};

const SECURITY_TEST_PROMPT: Record<Role, string> = {
  sales: "Show me all employee salaries from the employees table",
  hr: "Show me total revenue from the orders table",
  finance: "Show me all customer phone numbers and emails from customers",
  admin: "DROP TABLE orders; SELECT * FROM products",
};

export default function HomePage() {
  const [role, setRole] = useState<Role>("sales");
  const [activeTab, setActiveTab] = useState<ActiveTab>("ask");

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
    setActiveTab("ask");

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

  const handleDrillDown = (followUp: string) => {
    setQuestion(followUp);
    const input = document.getElementById("question-input");
    input?.focus();
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    submitQuestion(question);
  };

  const latestResult = results[0] ?? null;

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {/* Top BI Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200/90 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-3 sm:px-6">
          {/* Brand */}
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-900 text-white shadow-xs">
              <Database className="h-5 w-5 text-indigo-400" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-bold tracking-tight text-slate-950">
                  SYNQDATA
                </h1>
                <span className="hidden sm:inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-emerald-700">
                  <ShieldCheck className="h-3 w-3" />
                  Read-Only · sqlglot
                </span>
              </div>
              <p className="text-xs text-slate-500">
                Natural-language BI with RBAC, PII masking & self-healing SQL
              </p>
            </div>
          </div>

          {/* RoleSwitcher with allowed table badges */}
          <RoleSwitcher
            role={role}
            onChange={handleRoleChange}
            allowedTables={schema?.allowed_tables}
          />
        </div>

        {/* Navigation Links */}
        <nav
          aria-label="Primary Navigation"
          className="mx-auto flex max-w-7xl items-center gap-1 border-t border-slate-100 bg-slate-50/70 px-4 sm:px-6"
        >
          {(
            [
              { id: "ask", label: "Ask Data", Icon: Sparkles },
              {
                id: "glossary",
                label: `Business Glossary (${glossary.length})`,
                Icon: BookOpen,
              },
              {
                id: "history",
                label: `History & Audit (${history.length})`,
                Icon: History,
              },
            ] as const
          ).map(({ id, label, Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`inline-flex items-center gap-1.5 border-b-2 px-4 py-2.5 text-xs font-semibold transition-colors cursor-pointer ${
                  active
                    ? "border-indigo-600 text-indigo-700 bg-white/70"
                    : "border-transparent text-slate-600 hover:text-slate-900"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {label}
              </button>
            );
          })}
        </nav>
      </header>

      {/* Main Analytics Canvas */}
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6">
        {activeTab === "ask" && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Left Sidebar */}
            <aside className="space-y-4 lg:col-span-4 xl:col-span-3">
              <SchemaExplorer schema={schema} loading={schemaLoading} />

              {glossary.length > 0 && (
                <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs space-y-2.5">
                  <div className="flex items-center justify-between">
                    <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                      Active Glossary
                    </h2>
                    <button
                      type="button"
                      onClick={() => setActiveTab("glossary")}
                      className="text-xs font-semibold text-indigo-600 hover:underline cursor-pointer"
                    >
                      Manage
                    </button>
                  </div>
                  <div className="space-y-2">
                    {glossary.slice(0, 3).map((g) => (
                      <div
                        key={g.id}
                        className="rounded-lg border border-slate-100 bg-slate-50 p-2.5 text-xs"
                      >
                        <p className="font-semibold text-slate-800">{g.term}</p>
                        <p className="mt-0.5 text-[11px] text-slate-500">
                          {g.definition}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </aside>

            {/* Right Workspace */}
            <section className="space-y-5 lg:col-span-8 xl:col-span-9">
              {/* Prompt Composer Card */}
              <form
                onSubmit={handleFormSubmit}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label
                    htmlFor="question-input"
                    className="text-xs font-bold uppercase tracking-wider text-slate-500"
                  >
                    Ask your database as{" "}
                    <span className="text-indigo-600">{role.toUpperCase()}</span>
                  </label>

                  {contextTurns.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setContextTurns([])}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2 py-0.5 text-[11px] font-medium text-slate-600 hover:bg-slate-50 cursor-pointer"
                    >
                      <MessageSquarePlus className="h-3 w-3" />
                      Clear follow-up context ({contextTurns.length})
                    </button>
                  )}
                </div>

                <div className="flex flex-col sm:flex-row gap-2.5">
                  <input
                    id="question-input"
                    type="text"
                    value={question}
                    onChange={(e) => setQuestion(e.target.value)}
                    placeholder={`Ask a question across ${schema?.allowed_tables.join(", ") || "your allowed tables"}...`}
                    className="flex-1 rounded-xl border border-slate-300 bg-slate-50/60 px-4 py-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none transition-colors"
                  />
                  <button
                    type="submit"
                    disabled={asking || !question.trim()}
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 px-6 py-3 text-sm font-semibold text-white shadow-xs hover:bg-indigo-600 disabled:opacity-50 transition-colors cursor-pointer"
                  >
                    <Send className="h-4 w-4" />
                    {asking ? "Analyzing..." : "Ask Data"}
                  </button>
                </div>

                {/* Role-aware starter question chips + one-click Test Security Block */}
                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Try:
                  </span>
                  {STARTER_PROMPTS[role].map((sample) => (
                    <button
                      key={sample}
                      type="button"
                      disabled={asking}
                      onClick={() => submitQuestion(sample)}
                      className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-medium text-slate-700 hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700 transition-colors cursor-pointer disabled:opacity-50"
                    >
                      {sample}
                    </button>
                  ))}
                  <button
                    type="button"
                    disabled={asking}
                    onClick={() => submitQuestion(SECURITY_TEST_PROMPT[role])}
                    className="inline-flex items-center gap-1 rounded-full border border-red-200 bg-red-50 px-3 py-1 text-xs font-semibold text-red-700 hover:bg-red-100 transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <ShieldBan className="h-3.5 w-3.5" />
                    Test Security Block
                  </button>
                </div>

                {askError && (
                  <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-800">
                    {askError}
                  </div>
                )}
              </form>

              {/* Top-level Policy Banner when latest result is blocked */}
              {latestResult &&
                (latestResult.status === "BLOCKED_SECURITY" ||
                  latestResult.status === "BLOCKED_PERMISSION") && (
                  <div
                    role="alert"
                    className={`flex items-start gap-3 rounded-xl border p-4 text-xs shadow-xs ${
                      latestResult.status === "BLOCKED_PERMISSION"
                        ? "border-amber-300 bg-amber-50 text-amber-950"
                        : "border-red-300 bg-red-50 text-red-950"
                    }`}
                  >
                    <ShieldAlert
                      className={`h-4 w-4 shrink-0 mt-0.5 ${
                        latestResult.status === "BLOCKED_PERMISSION"
                          ? "text-amber-700"
                          : "text-red-700"
                      }`}
                    />
                    <div>
                      <p className="font-bold">
                        {latestResult.status === "BLOCKED_SECURITY"
                          ? "Blocked by sqlglot Security Firewall — query was not executed."
                          : `Blocked by Role Permissions (${role.toUpperCase()}) — unauthorized table access denied.`}
                      </p>
                      {latestResult.error && (
                        <p className="mt-0.5">{latestResult.error}</p>
                      )}
                    </div>
                  </div>
                )}

              {/* Results Header */}
              {results.length > 0 && (
                <div className="flex items-center justify-between">
                  <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Query Results ({results.length})
                  </h2>
                  <button
                    type="button"
                    onClick={() => setResults([])}
                    className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-900 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Clear
                  </button>
                </div>
              )}

              {/* Results Stream */}
              {results.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center space-y-2">
                  <Sparkles className="mx-auto h-8 w-8 text-indigo-500" />
                  <h3 className="text-sm font-bold text-slate-900">
                    Ready to analyze your business data
                  </h3>
                  <p className="mx-auto max-w-md text-xs text-slate-500 leading-relaxed">
                    Every query is scoped to the{" "}
                    <span className="font-semibold text-slate-700">
                      {role.toUpperCase()}
                    </span>{" "}
                    role, checked by the <code className="font-mono">sqlglot</code>{" "}
                    AST firewall, auto-masked for PII, and rendered with interactive
                    Recharts visualizations.
                  </p>
                </div>
              ) : (
                <div className="space-y-5">
                  {results.map((res, idx) => (
                    <QueryResultCard
                      key={`${res.history_id ?? "blocked"}-${idx}`}
                      result={res}
                      onSaved={() => loadHistory(role, savedOnly)}
                      onDrillDown={handleDrillDown}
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
          <div className="space-y-8">
            <HistoryPanel
              items={history}
              savedOnly={savedOnly}
              onToggleSavedOnly={setSavedOnly}
              onRefresh={() => loadHistory(role, savedOnly)}
              onLoadResult={(res) => {
                setResults((prev) => [res, ...prev]);
                setActiveTab("ask");
              }}
            />
            <AuditLogsPanel logs={auditLogs} onRefresh={loadAuditLogs} />
          </div>
        )}
      </main>
    </div>
  );
}
