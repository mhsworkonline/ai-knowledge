"use client";

import { useState } from "react";
import { formatDistanceToNow } from "date-fns";
import { Search, Loader2, Link2 } from "lucide-react";

interface Result {
  id: string;
  content: string;
  type: string;
  created_at: string;
  similarity: number | null;
  source: { title: string; type: string } | null;
  connections: number;
}

export function SearchClient() {
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);
  const [results, setResults] = useState<Result[] | null>(null);
  const [semantic, setSemantic] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function search(e: React.FormEvent) {
    e.preventDefault();
    if (query.trim().length < 2) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query }),
      });
      const data = await res.json();
      if (!res.ok) setError(data.error ?? "Search failed");
      else {
        setResults(data.results);
        setSemantic(data.semantic);
      }
    } catch {
      setError("Network error");
    }
    setBusy(false);
  }

  return (
    <div className="space-y-4">
      <form onSubmit={search} className="flex gap-2">
        <div className="relative flex-1">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder='Try "what have I learned about pricing"'
            className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-9 pr-3 text-sm shadow-sm focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent"
          />
        </div>
        <button
          type="submit"
          disabled={busy}
          className="flex items-center gap-2 rounded-lg bg-accent px-5 text-sm font-medium text-white transition hover:bg-accent-hover disabled:opacity-50"
        >
          {busy ? <Loader2 size={14} className="animate-spin" /> : "Search"}
        </button>
      </form>

      {error && <p className="text-sm text-red-600">{error}</p>}

      {results !== null && (
        <div>
          <p className="mb-3 text-xs text-slate-400">
            {results.length} result{results.length === 1 ? "" : "s"} ·{" "}
            {semantic ? "semantic + keyword" : "keyword only (no embedding provider configured)"}
          </p>
          <ul className="space-y-3">
            {results.map((r) => (
              <li key={r.id} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                <p className="text-sm text-slate-800">{r.content}</p>
                <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-400">
                  {r.source && (
                    <span>
                      Source: {r.source.type} — {r.source.title?.slice(0, 50)}
                    </span>
                  )}
                  <span>{formatDistanceToNow(new Date(r.created_at), { addSuffix: true })}</span>
                  <span className="flex items-center gap-1">
                    <Link2 size={11} /> {r.connections} connection{r.connections === 1 ? "" : "s"}
                  </span>
                  {r.similarity !== null && (
                    <span className="rounded-full bg-accent-light px-2 py-0.5 font-medium text-accent-hover">
                      {(r.similarity * 100).toFixed(0)}% match
                    </span>
                  )}
                </div>
              </li>
            ))}
          </ul>
          {results.length === 0 && (
            <p className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-400">
              Nothing found — capture more, then search again.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
