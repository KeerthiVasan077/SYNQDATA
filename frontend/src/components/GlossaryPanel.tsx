"use client";

import { useState } from "react";
import { BookOpen, Plus, Trash2 } from "lucide-react";
import type { GlossaryItem } from "@/lib/types";

export function GlossaryPanel({
  items,
  onRefresh,
}: {
  items: GlossaryItem[];
  onRefresh: () => Promise<void>;
}) {
  const [term, setTerm] = useState("");
  const [definition, setDefinition] = useState("");
  const [sqlRule, setSqlRule] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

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
        throw new Error(data.error || "Failed to add term");
      }
      setTerm("");
      setDefinition("");
      setSqlRule("");
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to add glossary term");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id: number) => {
    await fetch(`/api/glossary/${id}`, { method: "DELETE" });
    await onRefresh();
  };

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="mb-4 flex items-center gap-2">
          <BookOpen className="h-5 w-5 text-indigo-600" />
          <div>
            <h2 className="text-base font-semibold text-slate-900">Business Glossary</h2>
            <p className="text-xs text-slate-500">
              Rules defined here are automatically injected into the AI SQL generator prompt.
            </p>
          </div>
        </div>

        <form onSubmit={handleAdd} className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <input
            type="text"
            placeholder="Term (e.g. Active Customer)"
            value={term}
            onChange={(e) => setTerm(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            required
          />
          <input
            type="text"
            placeholder="Plain-English definition"
            value={definition}
            onChange={(e) => setDefinition(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            required
          />
          <div className="flex gap-2">
            <input
              type="text"
              placeholder="SQL rule (e.g. orders.paid = 1)"
              value={sqlRule}
              onChange={(e) => setSqlRule(e.target.value)}
              className="flex-1 rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs focus:border-indigo-500 focus:outline-none"
              required
            />
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              Add
            </button>
          </div>
        </form>
        {error && <p className="mt-2 text-xs text-red-600">{error}</p>}
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {items.map((item) => (
          <div
            key={item.id}
            className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-4 shadow-xs"
          >
            <div>
              <div className="flex items-start justify-between gap-2">
                <h3 className="text-sm font-semibold text-slate-900">{item.term}</h3>
                <button
                  type="button"
                  onClick={() => handleDelete(item.id)}
                  title="Delete rule"
                  className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
              <p className="mt-1 text-xs text-slate-600">{item.definition}</p>
            </div>
            <pre className="mt-3 overflow-x-auto rounded-lg bg-slate-900 px-3 py-2 text-[11px] text-emerald-300">
              {item.sql_rule}
            </pre>
          </div>
        ))}
      </div>
    </div>
  );
}
