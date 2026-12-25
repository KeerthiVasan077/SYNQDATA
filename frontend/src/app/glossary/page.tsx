"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  BookOpen,
  Database,
  History,
  Plus,
  ShieldCheck,
  Sparkles,
  Trash2,
} from "lucide-react";
import type { GlossaryItem } from "@/types/contracts";

export default function GlossaryPage() {
  const [items, setItems] = useState<GlossaryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [term, setTerm] = useState("");
  const [definition, setDefinition] = useState("");
  const [sqlRule, setSqlRule] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const loadGlossary = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/glossary");
      if (res.ok) {
        setItems(await res.json());
      }
    } catch {
      setError("Failed to load business glossary from backend.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadGlossary();
  }, [loadGlossary]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!term.trim() || !definition.trim() || !sqlRule.trim()) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/glossary", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          term: term.trim(),
          definition: definition.trim(),
          sql_rule: sqlRule.trim(),
        }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || "Failed to add glossary term");
      }
      setTerm("");
      setDefinition("");
      setSqlRule("");
      await loadGlossary();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to add glossary term");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id: number) => {
    setDeletingId(id);
    setError(null);
    try {
      const res = await fetch(`/api/glossary/${id}`, { method: "DELETE" });
      if (!res.ok) {
        throw new Error("Failed to delete glossary term");
      }
      await loadGlossary();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete term");
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {/* Shared Top Header */}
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
              <p className="text-xs text-slate-500">Business Glossary</p>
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
              className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-indigo-700"
            >
              <BookOpen className="h-3.5 w-3.5" />
              Business Glossary
            </Link>
            <Link
              href="/history"
              className="inline-flex items-center gap-1.5 rounded-lg border border-transparent px-3 py-1.5 text-slate-600 hover:bg-slate-100 hover:text-slate-900"
            >
              <History className="h-3.5 w-3.5" />
              History & Audit
            </Link>
          </nav>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 space-y-6">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight text-slate-950">
            Business Glossary
          </h1>
          <p className="text-sm text-slate-600">
            Define shared metric definitions and SQL rules. Every rule here is
            automatically injected into the AI SQL generator prompt.
          </p>
        </div>

        {/* Add New Term Form */}
        <form
          onSubmit={handleAdd}
          className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4"
        >
          <h2 className="text-sm font-bold text-slate-900">
            Add New Business Term
          </h2>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <div className="space-y-1">
              <label
                htmlFor="glossary-term"
                className="text-[11px] font-semibold uppercase tracking-wider text-slate-500"
              >
                Term
              </label>
              <input
                id="glossary-term"
                type="text"
                value={term}
                onChange={(e) => setTerm(e.target.value)}
                placeholder="e.g. High-value order"
                className="w-full rounded-xl border border-slate-300 bg-slate-50/50 px-3 py-2 text-sm focus:border-indigo-500 focus:bg-white focus:outline-none"
                required
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor="glossary-definition"
                className="text-[11px] font-semibold uppercase tracking-wider text-slate-500"
              >
                Business Definition
              </label>
              <input
                id="glossary-definition"
                type="text"
                value={definition}
                onChange={(e) => setDefinition(e.target.value)}
                placeholder="e.g. Paid orders over $2,500"
                className="w-full rounded-xl border border-slate-300 bg-slate-50/50 px-3 py-2 text-sm focus:border-indigo-500 focus:bg-white focus:outline-none"
                required
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor="glossary-sql"
                className="text-[11px] font-semibold uppercase tracking-wider text-slate-500"
              >
                SQL Rule
              </label>
              <div className="flex gap-2">
                <input
                  id="glossary-sql"
                  type="text"
                  value={sqlRule}
                  onChange={(e) => setSqlRule(e.target.value)}
                  placeholder="orders.paid = 1 AND orders.total_amount > 2500"
                  className="flex-1 rounded-xl border border-slate-300 bg-slate-50/50 px-3 py-2 font-mono text-xs focus:border-indigo-500 focus:bg-white focus:outline-none"
                  required
                />
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-1 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-600 disabled:opacity-50 transition-colors cursor-pointer"
                >
                  <Plus className="h-4 w-4" />
                  {submitting ? "Adding..." : "Add"}
                </button>
              </div>
            </div>
          </div>

          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
              {error}
            </div>
          )}
        </form>

        {/* Glossary Table */}
        <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-xs">
          <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/70 px-5 py-3">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-600">
              Defined Rules ({items.length})
            </h2>
          </div>

          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
              <thead className="bg-slate-50">
                <tr>
                  <th className="px-5 py-3 font-semibold text-slate-700">Term</th>
                  <th className="px-5 py-3 font-semibold text-slate-700">
                    Business Definition
                  </th>
                  <th className="px-5 py-3 font-semibold text-slate-700">
                    SQL Rule
                  </th>
                  <th className="px-5 py-3 text-right font-semibold text-slate-700">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td
                      colSpan={4}
                      className="px-5 py-10 text-center text-slate-400"
                    >
                      Loading business glossary...
                    </td>
                  </tr>
                ) : items.length === 0 ? (
                  <tr>
                    <td
                      colSpan={4}
                      className="px-5 py-10 text-center text-slate-500"
                    >
                      No glossary rules defined yet. Add your first term above.
                    </td>
                  </tr>
                ) : (
                  items.map((item) => (
                    <tr
                      key={item.id}
                      className="hover:bg-slate-50/80 transition-colors align-top"
                    >
                      <td className="whitespace-nowrap px-5 py-3.5 font-semibold text-slate-900">
                        {item.term}
                      </td>
                      <td className="px-5 py-3.5 text-slate-600 max-w-sm">
                        {item.definition}
                      </td>
                      <td className="px-5 py-3.5">
                        <code className="inline-block rounded-lg bg-slate-900 px-2.5 py-1.5 font-mono text-[11px] text-emerald-300">
                          {item.sql_rule}
                        </code>
                      </td>
                      <td className="whitespace-nowrap px-5 py-3.5 text-right">
                        <button
                          type="button"
                          disabled={deletingId === item.id}
                          onClick={() => handleDelete(item.id)}
                          className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-white px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-50 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Delete
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </main>
    </div>
  );
}
