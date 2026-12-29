import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Play, Plus, Search } from "lucide-react";
import { apiRequest } from "../../api/client";
import {
  EmptyState,
  ErrorBanner,
  LoadingSkeleton,
  SideDrawer,
  StatusBadge,
  useToast,
} from "../../components/ui/Primitives";
import { useAuth } from "../../context/AuthContext";

type StatusTab = "all" | "open" | "investigating" | "awaiting_review" | "resolved" | "failed";

export const IncidentsPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { notify } = useToast();

  const [incidents, setIncidents] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [runningKey, setRunningKey] = useState<string | null>(null);

  // Filters, sorting, pagination, bulk selection, saved views
  const initialView = searchParams.get("view");
  const [tab, setTab] = useState<StatusTab>(
    initialView === "investigating"
      ? "investigating"
      : initialView === "history"
      ? "resolved"
      : "all"
  );
  const [search, setSearch] = useState(searchParams.get("search") || "");
  const [severityFilter, setSeverityFilter] = useState("all");
  const [sortBy, setSortBy] = useState<"newest" | "priority">("newest");
  const [page, setPage] = useState(1);
  const pageSize = 15;
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [focusIdx, setFocusIdx] = useState<number>(-1);
  const [savedView, setSavedView] = useState<string>(initialView || "default");

  // New Incident drawer
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({
    service_name: "python-fastapi-target",
    language: "python",
    classification: "sql_injection",
    severity: "critical",
    description: "Detected anomalous query syntax error in target service endpoint",
  });

  const load = useCallback(async () => {
    setError(null);
    try {
      const res = await apiRequest<{ incidents: any[] }>("/api/incidents?page=1&page_size=200");
      setIncidents(res.incidents || []);
    } catch (err: any) {
      setError(err?.message || "Failed to fetch incidents.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    const view = searchParams.get("view");
    if (view === "investigating") setTab("investigating");
    else if (view === "history") setTab("resolved");
    else if (view === "assigned") setSavedView("assigned");
  }, [searchParams]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = incidents.filter((inc) => {
      const st = (inc.status || "").toLowerCase();
      if (tab === "open" && !["detected", "open"].includes(st)) return false;
      if (tab === "investigating" && !["investigating", "paused_for_approval"].includes(st)) return false;
      if (tab === "awaiting_review" && !["pending_approval", "awaiting_approval"].includes(st)) return false;
      if (tab === "resolved" && !["approved", "deployed", "resolved", "recovered"].includes(st)) return false;
      if (tab === "failed" && !["failed", "rejected", "rolled_back", "rollback_failed"].includes(st)) return false;

      if (severityFilter !== "all" && (inc.severity || "").toLowerCase() !== severityFilter) return false;
      if (savedView === "critical_open" && !((inc.severity || "").toLowerCase() === "critical" && st !== "resolved")) {
        return false;
      }

      const code = (inc.incident_code || inc.incident_key || "").toLowerCase();
      const title = (inc.title || inc.classification || "").toLowerCase();
      const svc = (inc.service_name || "").toLowerCase();
      return !q || code.includes(q) || title.includes(q) || svc.includes(q);
    });

    if (sortBy === "priority") {
      const rank: Record<string, number> = { critical: 0, high: 1, medium: 2, low: 3 };
      return [...list].sort(
        (a, b) => (rank[(a.severity || "low").toLowerCase()] ?? 4) - (rank[(b.severity || "low").toLowerCase()] ?? 4)
      );
    }
    return list;
  }, [incidents, tab, severityFilter, savedView, search, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const paged = filtered.slice((page - 1) * pageSize, page * pageSize);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    try {
      await apiRequest("/api/incidents", {
        method: "POST",
        body: JSON.stringify({
          ...form,
          evidence: [
            {
              source: "log",
              type: `${form.classification}_alert`,
              severity: form.severity,
              content: { raw_line: form.description, file: "app/main.py" },
            },
          ],
        }),
      });
      notify("Incident created.", "success");
      setDrawerOpen(false);
      load();
    } catch (err: any) {
      notify(err?.message || "Failed to create incident.", "error");
    } finally {
      setCreating(false);
    }
  };

  const runPipeline = async (code: string) => {
    setRunningKey(code);
    try {
      await apiRequest(`/api/incidents/${encodeURIComponent(code)}/run`, {
        method: "POST",
        body: JSON.stringify({ allow_deterministic_demo_fallback: true }),
      });
      notify(`Six-agent workflow completed for ${code}.`, "success");
      load();
    } catch (err: any) {
      notify(err?.message || `Workflow run failed for ${code}.`, "error");
    } finally {
      setRunningKey(null);
    }
  };

  const runSelectedBatch = async () => {
    for (const code of selectedIds) {
      await runPipeline(code);
    }
    setSelectedIds([]);
  };

  const handleTableKeyDown = (e: React.KeyboardEvent) => {
    if (paged.length === 0) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setFocusIdx((i) => Math.min(paged.length - 1, i + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setFocusIdx((i) => Math.max(0, i - 1));
    } else if (e.key === "Enter" && focusIdx >= 0 && paged[focusIdx]) {
      const code = paged[focusIdx].incident_code || paged[focusIdx].incident_key;
      navigate(`/incidents/${encodeURIComponent(code)}`);
    }
  };

  const tabs: { id: StatusTab; label: string }[] = [
    { id: "all", label: "All" },
    { id: "open", label: "Open" },
    { id: "investigating", label: "Investigating" },
    { id: "awaiting_review", label: "Awaiting Review" },
    { id: "resolved", label: "Resolved" },
    { id: "failed", label: "Failed" },
  ];

  if (loading) return <LoadingSkeleton rows={6} />;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#DFE4E0] dark:border-[#35433D]">
        <div>
          <h1 className="text-[24px] font-semibold tracking-tight">Incident Center</h1>
          <p className="text-[13px] text-[#68736F] dark:text-[#A4B1AA] mt-0.5">
            Track detected anomalies, initiate multi-agent causal diagnosis, and follow recovery status.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setDrawerOpen(true)}
          className="sh-btn-primary inline-flex items-center gap-1.5 px-3.5 py-2 text-[13px]"
        >
          <Plus className="h-4 w-4" /> Log Synthetic Incident
        </button>
      </div>

      {error && <ErrorBanner message={error} onDismiss={() => setError(null)} />}

      {/* Status Tabs + Saved Views */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 overflow-x-auto">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setTab(t.id);
                setPage(1);
              }}
              className={`px-3 py-1.5 rounded-[6px] text-[13px] font-medium whitespace-nowrap ${
                tab === t.id
                  ? "bg-[#176B5B] text-white"
                  : "text-[#68736F] dark:text-[#A4B1AA] hover:bg-[#EEF1ED] dark:hover:bg-[#27332E]"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="h-3.5 w-3.5 text-[#68736F] absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search ID, service, type..."
              className="sh-input pl-8 pr-3 py-1.5 text-[13px] w-52"
            />
          </div>

          <select
            aria-label="Filter priority"
            value={severityFilter}
            onChange={(e) => setSeverityFilter(e.target.value)}
            className="sh-input px-2.5 py-1.5 text-[13px]"
          >
            <option value="all">All Priorities</option>
            <option value="critical">Critical</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
          </select>

          <select
            aria-label="Saved views"
            value={savedView}
            onChange={(e) => setSavedView(e.target.value)}
            className="sh-input px-2.5 py-1.5 text-[13px]"
          >
            <option value="default">View: Standard</option>
            <option value="critical_open">View: Critical Open</option>
            <option value="assigned">View: Assigned Reviewer</option>
          </select>

          <select
            aria-label="Sort incidents"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as "newest" | "priority")}
            className="sh-input px-2.5 py-1.5 text-[13px]"
          >
            <option value="newest">Sort: Newest</option>
            <option value="priority">Sort: Priority</option>
          </select>
        </div>
      </div>

      {/* Bulk Action Bar */}
      {selectedIds.length > 0 && (
        <div className="sh-panel px-4 py-2.5 flex items-center justify-between bg-[#EEF1ED] dark:bg-[#27332E]">
          <span className="text-[13px] font-medium">{selectedIds.length} incidents selected</span>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={runSelectedBatch}
              className="sh-btn-primary px-3 py-1 text-[12px]"
            >
              Run Diagnosis Pipeline
            </button>
            <button
              type="button"
              onClick={() => setSelectedIds([])}
              className="sh-btn-secondary px-3 py-1 text-[12px]"
            >
              Clear
            </button>
          </div>
        </div>
      )}

      {/* Incident Table */}
      {paged.length === 0 ? (
        <EmptyState
          title="No incidents in this view"
          description="Try another status tab or log a controlled synthetic incident for investigation."
        />
      ) : (
        <div
          tabIndex={0}
          onKeyDown={handleTableKeyDown}
          className="sh-panel overflow-x-auto focus:outline-none"
        >
          <table className="w-full text-left text-[13px]">
            <thead className="bg-[#EEF1ED] dark:bg-[#27332E] text-[12px] text-[#68736F] dark:text-[#A4B1AA]">
              <tr>
                <th className="px-3 py-2.5 w-8">
                  <input
                    type="checkbox"
                    aria-label="Select all visible"
                    checked={paged.length > 0 && selectedIds.length === paged.length}
                    onChange={(e) =>
                      setSelectedIds(
                        e.target.checked ? paged.map((i) => i.incident_code || i.incident_key) : []
                      )
                    }
                  />
                </th>
                <th className="px-3 py-2.5 font-medium">Incident ID</th>
                <th className="px-3 py-2.5 font-medium">Priority</th>
                <th className="px-3 py-2.5 font-medium">Incident Title</th>
                <th className="px-3 py-2.5 font-medium">Affected Service</th>
                <th className="px-3 py-2.5 font-medium">Status</th>
                <th className="px-3 py-2.5 font-medium">Reviewer</th>
                <th className="px-3 py-2.5 font-medium">Created Time</th>
                <th className="px-3 py-2.5 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEF1ED] dark:divide-[#27332E]">
              {paged.map((inc, idx) => {
                const code = inc.incident_code || inc.incident_key;
                const checked = selectedIds.includes(code);
                const focused = idx === focusIdx;
                return (
                  <tr
                    key={code}
                    className={`transition-colors ${
                      focused ? "bg-[#EEF1ED] dark:bg-[#27332E]" : "hover:bg-[#F7F7F3] dark:hover:bg-[#27332E]/50"
                    }`}
                  >
                    <td className="px-3 py-2.5">
                      <input
                        type="checkbox"
                        aria-label={`Select ${code}`}
                        checked={checked}
                        onChange={(e) =>
                          setSelectedIds((prev) =>
                            e.target.checked ? [...prev, code] : prev.filter((x) => x !== code)
                          )
                        }
                      />
                    </td>
                    <td className="px-3 py-2.5 font-mono text-[12px] font-semibold">
                      <Link
                        to={`/incidents/${encodeURIComponent(code)}`}
                        className="text-[#176B5B] dark:text-[#65B69D] hover:underline"
                      >
                        {code}
                      </Link>
                    </td>
                    <td className="px-3 py-2.5">
                      <StatusBadge status={inc.severity} />
                    </td>
                    <td className="px-3 py-2.5 max-w-xs truncate font-medium">
                      <Link to={`/incidents/${encodeURIComponent(code)}`} className="hover:underline">
                        {inc.title || inc.classification}
                      </Link>
                    </td>
                    <td className="px-3 py-2.5 font-mono text-[12px]">{inc.service_name}</td>
                    <td className="px-3 py-2.5">
                      <StatusBadge status={inc.status} />
                    </td>
                    <td className="px-3 py-2.5 text-[12px] text-[#68736F] dark:text-[#A4B1AA]">
                      {inc.assigned_reviewer || user?.username || "Unassigned"}
                    </td>
                    <td className="px-3 py-2.5 text-[12px] text-[#68736F] dark:text-[#A4B1AA] whitespace-nowrap">
                      {inc.created_at || inc.detected_at
                        ? new Date(inc.created_at || inc.detected_at).toLocaleString()
                        : "-"}
                    </td>
                    <td className="px-3 py-2.5 text-right whitespace-nowrap space-x-1.5">
                      <button
                        type="button"
                        disabled={runningKey === code}
                        onClick={() => runPipeline(code)}
                        className="sh-btn-primary inline-flex items-center gap-1 px-2.5 py-1 text-[12px]"
                      >
                        <Play className="h-3 w-3" />
                        <span>{runningKey === code ? "Running..." : "Run Pipeline"}</span>
                      </button>
                      <Link
                        to={`/incidents/${encodeURIComponent(code)}`}
                        className="sh-btn-secondary px-2.5 py-1 text-[12px]"
                      >
                        Investigate
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Pagination */}
      <div className="flex items-center justify-between text-[12px] text-[#68736F] dark:text-[#A4B1AA]">
        <span>
          Showing {paged.length} of {filtered.length} incidents (Page {page} of {totalPages})
        </span>
        <div className="flex gap-1.5">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => setPage((p) => p - 1)}
            className="sh-btn-secondary px-2.5 py-1 disabled:opacity-40"
          >
            Previous
          </button>
          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => setPage((p) => p + 1)}
            className="sh-btn-secondary px-2.5 py-1 disabled:opacity-40"
          >
            Next
          </button>
        </div>
      </div>

      {/* Create Synthetic Incident Drawer */}
      <SideDrawer
        open={drawerOpen}
        title="Log Synthetic Incident"
        subtitle="Create a controlled failure scenario inside an authorized demonstration service."
        onClose={() => setDrawerOpen(false)}
      >
        <form onSubmit={handleCreate} className="space-y-3.5">
          <div>
            <label className="block text-[12px] font-medium mb-1">Affected Service</label>
            <input
              required
              value={form.service_name}
              onChange={(e) => setForm({ ...form, service_name: e.target.value })}
              className="sh-input w-full px-3 py-2 text-[13px] font-mono"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[12px] font-medium mb-1">Classification</label>
              <select
                value={form.classification}
                onChange={(e) => setForm({ ...form, classification: e.target.value })}
                className="sh-input w-full px-2.5 py-2 text-[13px]"
              >
                <option value="sql_injection">SQL Injection (CWE-89)</option>
                <option value="xss">XSS (CWE-79)</option>
                <option value="missing_auth">Missing Auth (CWE-862)</option>
                <option value="ssrf">SSRF (CWE-918)</option>
                <option value="path_traversal">Path Traversal (CWE-22)</option>
                <option value="command_injection">Command Injection (CWE-78)</option>
                <option value="insecure_deserialization">Deserialization (CWE-502)</option>
                <option value="hardcoded_credentials">Hardcoded Creds (CWE-798)</option>
              </select>
            </div>
            <div>
              <label className="block text-[12px] font-medium mb-1">Priority</label>
              <select
                value={form.severity}
                onChange={(e) => setForm({ ...form, severity: e.target.value })}
                className="sh-input w-full px-2.5 py-2 text-[13px]"
              >
                <option value="critical">critical</option>
                <option value="high">high</option>
                <option value="medium">medium</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-[12px] font-medium mb-1">Evidence Summary</label>
            <textarea
              rows={3}
              required
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="sh-input w-full px-3 py-2 text-[13px]"
            />
          </div>
          <div className="pt-2 flex justify-end gap-2">
            <button type="button" onClick={() => setDrawerOpen(false)} className="sh-btn-secondary px-4 py-2 text-[13px]">
              Cancel
            </button>
            <button type="submit" disabled={creating} className="sh-btn-primary px-4 py-2 text-[13px]">
              {creating ? "Creating..." : "Create Incident"}
            </button>
          </div>
        </form>
      </SideDrawer>
    </div>
  );
};
