import React, { useCallback, useEffect, useMemo, useState } from "react";
import { BookOpen, Plus, Search, Trash2 } from "lucide-react";
import { apiRequest } from "../../api/client";
import {
  EmptyState,
  ErrorBanner,
  LoadingSkeleton,
  SideDrawer,
  StatusBadge,
  useToast,
} from "../../components/ui/Primitives";

export const KnowledgeMemoryPage: React.FC = () => {
  const { notify } = useToast();
  const [data, setData] = useState<any>({ results: [], db_entries: [] });
  const [query, setQuery] = useState("");
  const [filterKind, setFilterKind] = useState<"all" | "verified" | "rejected">("all");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Ingest form
  const [title, setTitle] = useState("");
  const [cweId, setCweId] = useState("CWE-89");
  const [content, setContent] = useState("");
  const [isRejected, setIsRejected] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      const qs = query.trim() ? `?query=${encodeURIComponent(query.trim())}` : "";
      const res = await apiRequest(`/api/knowledge${qs}`);
      setData(res);
    } catch (e: any) {
      setError(e?.message || "Failed to retrieve knowledge memory.");
    } finally {
      setLoading(false);
    }
  }, [query]);

  useEffect(() => {
    load();
  }, [load]);

  const ingest = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await apiRequest("/api/knowledge", {
        method: "POST",
        body: JSON.stringify({
          title,
          cwe_id: cweId,
          content,
          is_verified_solution: !isRejected,
          is_rejected_solution: isRejected,
        }),
      });
      notify("Redacted knowledge document stored.", "success");
      setTitle("");
      setContent("");
      setDrawerOpen(false);
      load();
    } catch (err: any) {
      notify(err?.message || "Failed to store document.", "error");
    } finally {
      setSubmitting(false);
    }
  };

  const remove = async (id: string) => {
    try {
      await apiRequest(`/api/knowledge/${id}`, { method: "DELETE" });
      notify("Knowledge document removed.", "info");
      load();
    } catch (err: any) {
      notify(err?.message || "Failed to delete document.", "error");
    }
  };

  const filteredDbEntries = useMemo(() => {
    const entries = data.db_entries || [];
    if (filterKind === "verified") return entries.filter((e: any) => !e.is_rejected_solution);
    if (filterKind === "rejected") return entries.filter((e: any) => e.is_rejected_solution);
    return entries;
  }, [data.db_entries, filterKind]);

  if (loading) return <LoadingSkeleton rows={5} />;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#DFE4E0] dark:border-[#35433D]">
        <div>
          <h1 className="text-[24px] font-semibold tracking-tight">Engineering Knowledge Library</h1>
          <p className="text-[13px] text-[#68736F] dark:text-[#A4B1AA] mt-0.5">
            Redacted historical incidents, verified remediation patterns, rejected anti-patterns, and coding standards.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setDrawerOpen(true)}
          className="sh-btn-primary inline-flex items-center gap-1.5 px-3.5 py-2 text-[13px]"
        >
          <Plus className="h-4 w-4" /> Store Redacted Document
        </button>
      </div>

      {error && <ErrorBanner message={error} onDismiss={() => setError(null)} />}

      {/* Search & Filter Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="h-3.5 w-3.5 text-[#68736F] absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search CWE pattern, incident, standard..."
              className="sh-input pl-8 pr-3 py-1.5 text-[13px] w-72"
            />
          </div>
          <button type="button" onClick={load} className="sh-btn-secondary px-3 py-1.5 text-[13px]">
            Search
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          {(["all", "verified", "rejected"] as const).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setFilterKind(k)}
              className={`px-3 py-1 rounded-[6px] text-[12px] font-medium capitalize ${
                filterKind === k
                  ? "bg-[#176B5B] text-white"
                  : "text-[#68736F] dark:text-[#A4B1AA] hover:bg-[#EEF1ED] dark:hover:bg-[#27332E]"
              }`}
            >
              {k === "all" ? "All Documents" : k === "verified" ? "Verified Solutions" : "Rejected Solutions"}
            </button>
          ))}
        </div>
      </div>

      {/* Vector / Semantic Retrieval Matches */}
      <section className="space-y-3">
        <h2 className="text-[16px] font-semibold flex items-center gap-2">
          <BookOpen className="h-4 w-4 text-[#176B5B] dark:text-[#65B69D]" />
          <span>Indexed Reference Knowledge ({(data.results || []).length})</span>
        </h2>

        {(data.results || []).length === 0 ? (
          <EmptyState
            title="No matching knowledge documents"
            description="Adjust your search query or ingest redacted documentation and verified incident solutions."
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {(data.results || []).map((r: any) => (
              <article key={r.id} className="sh-panel p-4 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[13px] font-semibold text-[#176B5B] dark:text-[#65B69D]">
                    {r.source}
                  </span>
                  {r.score != null && (
                    <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-[#EEF1ED] dark:bg-[#27332E] text-[#68736F] dark:text-[#A4B1AA]">
                      Relevance: {r.score}
                    </span>
                  )}
                </div>
                <pre className="whitespace-pre-wrap text-[12px] leading-relaxed text-[#242927] dark:text-[#E9EFEB] font-sans">
                  {r.document}
                </pre>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Persisted Custom Knowledge Memory Entries */}
      <section className="sh-panel overflow-hidden">
        <div className="px-4 py-3 border-b border-[#DFE4E0] dark:border-[#35433D]">
          <h2 className="text-[16px] font-semibold">Custom Persisted Memory ({filteredDbEntries.length})</h2>
        </div>
        {filteredDbEntries.length === 0 ? (
          <div className="p-6 text-center text-[13px] text-[#68736F] dark:text-[#A4B1AA]">
            No custom knowledge entries match the selected filter.
          </div>
        ) : (
          <div className="divide-y divide-[#EEF1ED] dark:divide-[#27332E]">
            {filteredDbEntries.map((e: any) => (
              <div key={e.id} className="px-4 py-3 flex items-center justify-between gap-3 text-[13px]">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold truncate">{e.title}</span>
                    <StatusBadge status={e.is_rejected_solution ? "rejected" : "verified"} />
                    {e.cwe_id && (
                      <span className="font-mono text-[11px] text-[#68736F] dark:text-[#A4B1AA]">{e.cwe_id}</span>
                    )}
                  </div>
                  <p className="text-[12px] text-[#68736F] dark:text-[#A4B1AA] line-clamp-2 mt-1">{e.content}</p>
                </div>
                <button
                  type="button"
                  onClick={() => remove(e.id)}
                  className="sh-btn-secondary inline-flex items-center gap-1 px-2.5 py-1 text-[12px] text-[#B64040] shrink-0"
                >
                  <Trash2 className="h-3.5 w-3.5" /> Remove
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      <SideDrawer
        open={drawerOpen}
        title="Store Redacted Knowledge Document"
        subtitle="Add verified solution notes, developer feedback, or rejected patterns to persistent retrieval memory."
        onClose={() => setDrawerOpen(false)}
      >
        <form onSubmit={ingest} className="space-y-3.5">
          <div>
            <label className="block text-[12px] font-medium mb-1">Document Title *</label>
            <input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Parameterized SQLite queries in FastAPI"
              className="sh-input w-full px-3 py-2 text-[13px]"
            />
          </div>
          <div>
            <label className="block text-[12px] font-medium mb-1">Category / CWE Identifier</label>
            <input
              value={cweId}
              onChange={(e) => setCweId(e.target.value)}
              className="sh-input w-full px-3 py-2 text-[13px] font-mono"
            />
          </div>
          <label className="flex items-center gap-2 text-[13px]">
            <input
              type="checkbox"
              checked={isRejected}
              onChange={(e) => setIsRejected(e.target.checked)}
            />
            <span>Store separately as a Rejected Solution / Anti-Pattern</span>
          </label>
          <div>
            <label className="block text-[12px] font-medium mb-1">Redacted Solution / Reference Text *</label>
            <textarea
              required
              rows={5}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Provide redacted root cause, verified repair explanation, or coding policy..."
              className="sh-input w-full px-3 py-2 text-[13px]"
            />
          </div>
          <div className="pt-2 flex justify-end gap-2">
            <button type="button" onClick={() => setDrawerOpen(false)} className="sh-btn-secondary px-4 py-2 text-[13px]">
              Cancel
            </button>
            <button type="submit" disabled={submitting} className="sh-btn-primary px-4 py-2 text-[13px]">
              {submitting ? "Storing..." : "Store Document"}
            </button>
          </div>
        </form>
      </SideDrawer>
    </div>
  );
};
