import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  Activity,
  LayoutGrid,
  List,
  Play,
  Plus,
  RotateCcw,
  Search,
  Server,
  Square,
  Zap,
} from "lucide-react";
import { apiRequest } from "../../api/client";
import {
  EmptyState,
  ErrorBanner,
  LoadingSkeleton,
  SideDrawer,
  StatusBadge,
  useToast,
} from "../../components/ui/Primitives";

type WorkspaceTab =
  | "overview"
  | "monitoring"
  | "incidents"
  | "dependencies"
  | "changes"
  | "recovery"
  | "settings";

export const ServicesDirectoryPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const { notify } = useToast();

  const [apps, setApps] = useState<any[]>([]);
  const [incidents, setIncidents] = useState<any[]>([]);
  const [metrics, setMetrics] = useState<any[]>([]);
  const [candidates, setCandidates] = useState<any[]>([]);
  const [deployments, setDeployments] = useState<any[]>([]);
  const [kgNodes, setKgNodes] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters & view mode
  const [search, setSearch] = useState("");
  const [envFilter, setEnvFilter] = useState("all");
  const [healthFilter, setHealthFilter] = useState("all");
  const [langFilter, setLangFilter] = useState("all");
  const [viewMode, setViewMode] = useState<"table" | "grid">("table");

  // Registration drawer & workspace detail selection
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [selectedAppId, setSelectedAppId] = useState<string | null>(searchParams.get("app"));
  const [activeTab, setActiveTab] = useState<WorkspaceTab>("overview");
  const [faultType, setFaultType] = useState("db_failure");

  const [form, setForm] = useState({
    name: "",
    local_project_id: "",
    language: "python",
    framework: "fastapi",
    environment: "local_demo",
    source_path: "./target_services/python_fastapi",
    current_version: "1.0.0",
    health_check_url: "http://127.0.0.1:8080/health",
    description: "",
  });

  const loadAll = useCallback(async () => {
    setError(null);
    try {
      const [aRes, iRes, mRes, cRes, dRes, kRes] = await Promise.allSettled([
        apiRequest<{ applications: any[] }>("/api/applications"),
        apiRequest<{ incidents: any[] }>("/api/incidents?page=1&page_size=50"),
        apiRequest<{ metrics: any[] }>("/api/monitoring/metrics?limit=50"),
        apiRequest<{ candidates: any[] }>("/api/candidates"),
        apiRequest<{ deployments: any[] }>("/api/deployments"),
        apiRequest<{ nodes: any[]; edges: any[] }>("/api/knowledge-graph"),
      ]);
      if (aRes.status === "fulfilled") setApps(aRes.value.applications || []);
      if (iRes.status === "fulfilled") setIncidents(iRes.value.incidents || []);
      if (mRes.status === "fulfilled") setMetrics(mRes.value.metrics || []);
      if (cRes.status === "fulfilled") setCandidates(cRes.value.candidates || []);
      if (dRes.status === "fulfilled") setDeployments(dRes.value.deployments || []);
      if (kRes.status === "fulfilled") setKgNodes(kRes.value.nodes || []);
    } catch (err: any) {
      setError(err?.message || "Failed to load service registry.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useEffect(() => {
    const paramApp = searchParams.get("app");
    if (paramApp) setSelectedAppId(paramApp);
  }, [searchParams]);

  const filteredApps = useMemo(() => {
    const q = search.trim().toLowerCase();
    return apps.filter((a) => {
      const matchesQ =
        !q ||
        a.name?.toLowerCase().includes(q) ||
        a.framework?.toLowerCase().includes(q) ||
        a.local_project_id?.toLowerCase().includes(q);
      const matchesEnv = envFilter === "all" || (a.environment || "local_demo") === envFilter;
      const matchesHealth = healthFilter === "all" || (a.status || "").toLowerCase() === healthFilter;
      const matchesLang = langFilter === "all" || (a.language || "").toLowerCase() === langFilter;
      return matchesQ && matchesEnv && matchesHealth && matchesLang;
    });
  }, [apps, search, envFilter, healthFilter, langFilter]);

  const selectedApp = useMemo(
    () => apps.find((a) => a.id === selectedAppId) || null,
    [apps, selectedAppId]
  );

  const openWorkspace = (appId: string) => {
    setSelectedAppId(appId);
    setActiveTab("overview");
    setSearchParams({ app: appId });
  };

  const closeWorkspace = () => {
    setSelectedAppId(null);
    setSearchParams({});
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await apiRequest("/api/applications", {
        method: "POST",
        body: JSON.stringify(form),
      });
      notify(`Registered application '${form.name}'.`, "success");
      setDrawerOpen(false);
      setForm({ ...form, name: "", local_project_id: "", description: "" });
      loadAll();
    } catch (err: any) {
      setError(err?.message || "Failed to register application.");
    } finally {
      setSubmitting(false);
    }
  };

  const toggleMonitor = async (app: any) => {
    try {
      const ep = app.is_monitoring ? "stop" : "start";
      await apiRequest(`/api/applications/${app.id}/monitoring/${ep}`, { method: "POST" });
      notify(`Monitoring ${app.is_monitoring ? "stopped" : "started"} for ${app.name}.`, "success");
      loadAll();
    } catch (err: any) {
      notify(err?.message || "Unable to update monitoring state.", "error");
    }
  };

  const probeNow = async (app: any) => {
    try {
      const res = await apiRequest<{ probe: any }>(`/api/monitoring/probe/${app.id}`, { method: "POST" });
      notify(`Probe status: ${res.probe?.status || "completed"}`, "info");
      loadAll();
    } catch (err: any) {
      notify(err?.message || "Health probe failed.", "error");
    }
  };

  const injectFault = async (app: any) => {
    try {
      const res = await apiRequest<{ monitoring_probe?: any }>(`/api/applications/${app.id}/fault/inject`, {
        method: "POST",
        body: JSON.stringify({ fault_type: faultType }),
      });
      notify(`Injected '${faultType}'. Probe: ${res.monitoring_probe?.status || "recorded"}.`, "info");
      loadAll();
    } catch (err: any) {
      notify(err?.message || "Fault injection failed.", "error");
    }
  };

  const clearFault = async (app: any) => {
    try {
      await apiRequest(`/api/applications/${app.id}/fault/clear`, { method: "POST" });
      notify(`Cleared synthetic fault on ${app.name}.`, "success");
      loadAll();
    } catch (err: any) {
      notify(err?.message || "Unable to clear fault.", "error");
    }
  };

  if (loading) return <LoadingSkeleton rows={6} />;

  // Dedicated 7-Tab Application Workspace view when a service is selected
  if (selectedApp) {
    const appMetrics = metrics.filter((m) => m.application_id === selectedApp.id);
    const appIncidents = incidents.filter(
      (i) =>
        i.application_id === selectedApp.id ||
        i.service_name === selectedApp.name ||
        i.service_name === selectedApp.local_project_id
    );
    const appDeps = kgNodes.filter((n) => ["Dependency", "Database", "Module"].includes(n.node_type || n.type));
    const appDeployments = deployments.filter((d) => !d.application_id || d.application_id === selectedApp.id);

    const tabs: { id: WorkspaceTab; label: string }[] = [
      { id: "overview", label: "Overview" },
      { id: "monitoring", label: "Monitoring" },
      { id: "incidents", label: `Incidents (${appIncidents.length})` },
      { id: "dependencies", label: "Dependencies" },
      { id: "changes", label: "Changes" },
      { id: "recovery", label: "Recovery" },
      { id: "settings", label: "Settings" },
    ];

    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#DFE4E0] dark:border-[#35433D]">
          <div>
            <button
              type="button"
              onClick={closeWorkspace}
              className="text-[12px] font-medium text-[#176B5B] dark:text-[#65B69D] hover:underline"
            >
              ← All Services
            </button>
            <div className="flex items-center gap-2.5 mt-1">
              <h1 className="text-[24px] font-semibold tracking-tight">{selectedApp.name}</h1>
              <StatusBadge status={selectedApp.status} />
              <span className="font-mono text-[12px] text-[#68736F] dark:text-[#A4B1AA]">
                v{selectedApp.current_version}
              </span>
            </div>
            <p className="text-[13px] text-[#68736F] dark:text-[#A4B1AA] mt-0.5">
              {selectedApp.language} / {selectedApp.framework} · {selectedApp.environment} ·{" "}
              <span className="font-mono">{selectedApp.health_check_url}</span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => probeNow(selectedApp)}
              className="sh-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-[12px]"
            >
              <Activity className="h-3.5 w-3.5" /> Probe Health
            </button>
            <button
              type="button"
              onClick={() => toggleMonitor(selectedApp)}
              className={
                selectedApp.is_monitoring
                  ? "sh-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-[12px]"
                  : "sh-btn-primary inline-flex items-center gap-1.5 px-3 py-1.5 text-[12px]"
              }
            >
              {selectedApp.is_monitoring ? (
                <>
                  <Square className="h-3.5 w-3.5" /> Stop Monitor
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5" /> Start Monitor
                </>
              )}
            </button>
          </div>
        </div>

        {/* 7 Workspace Tabs */}
        <div className="flex items-center gap-1 overflow-x-auto border-b border-[#DFE4E0] dark:border-[#35433D] pb-1">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`px-3 py-1.5 rounded-[6px] text-[13px] font-medium whitespace-nowrap ${
                activeTab === t.id
                  ? "bg-[#176B5B] text-white"
                  : "text-[#68736F] dark:text-[#A4B1AA] hover:text-[#242927] dark:hover:text-[#E9EFEB]"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {activeTab === "overview" && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-8 sh-panel p-4 space-y-3">
              <h2 className="text-[16px] font-semibold">Service Metadata & Source Boundary</h2>
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[13px]">
                <div>
                  <dt className="text-[12px] text-[#68736F] dark:text-[#A4B1AA]">Project ID</dt>
                  <dd className="font-mono mt-0.5">{selectedApp.local_project_id}</dd>
                </div>
                <div>
                  <dt className="text-[12px] text-[#68736F] dark:text-[#A4B1AA]">Source Directory</dt>
                  <dd className="font-mono mt-0.5">{selectedApp.source_path}</dd>
                </div>
                <div>
                  <dt className="text-[12px] text-[#68736F] dark:text-[#A4B1AA]">Monitoring State</dt>
                  <dd className="mt-0.5">{selectedApp.is_monitoring ? "Active" : "Paused"}</dd>
                </div>
                <div>
                  <dt className="text-[12px] text-[#68736F] dark:text-[#A4B1AA]">Description</dt>
                  <dd className="mt-0.5">{selectedApp.description || "Authorized local demonstration service"}</dd>
                </div>
              </dl>
            </div>

            <div className="lg:col-span-4 sh-panel p-4 space-y-3">
              <h2 className="text-[16px] font-semibold">Controlled Fault Simulation</h2>
              <p className="text-[12px] text-[#68736F] dark:text-[#A4B1AA]">
                Inject an authorized synthetic failure into this local target to test incident creation and repair.
              </p>
              <select
                value={faultType}
                onChange={(e) => setFaultType(e.target.value)}
                className="sh-input w-full px-2.5 py-1.5 text-[13px]"
              >
                <option value="db_failure">Database connection failure</option>
                <option value="timeout">API timeout degradation</option>
                <option value="config_error">Configuration error</option>
                <option value="null_pointer">Unhandled null reference</option>
              </select>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => injectFault(selectedApp)}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-[6px] border border-[#B64040]/40 bg-[#B64040]/10 text-[#B64040] text-[12px] font-medium"
                >
                  <Zap className="h-3.5 w-3.5" /> Inject Fault
                </button>
                <button
                  type="button"
                  onClick={() => clearFault(selectedApp)}
                  className="sh-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-[12px]"
                >
                  <RotateCcw className="h-3.5 w-3.5" /> Clear
                </button>
              </div>
            </div>
          </div>
        )}

        {activeTab === "monitoring" && (
          <div className="sh-panel p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-[16px] font-semibold">Recent Health Samples ({appMetrics.length})</h2>
              <Link
                to={`/monitoring?app=${encodeURIComponent(selectedApp.id)}`}
                className="text-[12px] font-medium text-[#176B5B] dark:text-[#65B69D] hover:underline"
              >
                Open full telemetry console →
              </Link>
            </div>
            {appMetrics.length === 0 ? (
              <EmptyState title="No samples recorded" description="Click Probe Health or Start Monitor to collect telemetry." />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-[13px]">
                  <thead className="bg-[#EEF1ED] dark:bg-[#27332E] text-[12px] text-[#68736F] dark:text-[#A4B1AA]">
                    <tr>
                      <th className="px-3 py-2 font-medium">Timestamp</th>
                      <th className="px-3 py-2 font-medium">Status</th>
                      <th className="px-3 py-2 font-medium">CPU</th>
                      <th className="px-3 py-2 font-medium">Memory</th>
                      <th className="px-3 py-2 font-medium">Latency</th>
                      <th className="px-3 py-2 font-medium">Error Rate</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EEF1ED] dark:divide-[#27332E]">
                    {appMetrics.slice(0, 12).map((m) => (
                      <tr key={m.id}>
                        <td className="px-3 py-2 font-mono text-[12px]">{m.recorded_at}</td>
                        <td className="px-3 py-2"><StatusBadge status={m.status} /></td>
                        <td className="px-3 py-2 font-mono text-[12px]">{m.cpu_percent}%</td>
                        <td className="px-3 py-2 font-mono text-[12px]">{m.memory_mb} MB</td>
                        <td className="px-3 py-2 font-mono text-[12px]">{m.response_time_ms} ms</td>
                        <td className="px-3 py-2 font-mono text-[12px]">{(Number(m.error_rate || 0) * 100).toFixed(1)}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {activeTab === "incidents" && (
          <div className="sh-panel overflow-hidden">
            {appIncidents.length === 0 ? (
              <div className="p-6">
                <EmptyState title="No incidents linked to this service" description="Incidents detected for this application appear here." />
              </div>
            ) : (
              <table className="w-full text-left text-[13px]">
                <thead className="bg-[#EEF1ED] dark:bg-[#27332E] text-[12px] text-[#68736F] dark:text-[#A4B1AA]">
                  <tr>
                    <th className="px-4 py-2 font-medium">Incident ID</th>
                    <th className="px-4 py-2 font-medium">Classification</th>
                    <th className="px-4 py-2 font-medium">Severity</th>
                    <th className="px-4 py-2 font-medium">Status</th>
                    <th className="px-4 py-2 font-medium">Detected</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF1ED] dark:divide-[#27332E]">
                  {appIncidents.map((inc) => (
                    <tr key={inc.incident_code || inc.id}>
                      <td className="px-4 py-2 font-mono text-[12px]">
                        <Link to={`/incidents/${encodeURIComponent(inc.incident_code)}`} className="text-[#176B5B] dark:text-[#65B69D] hover:underline">
                          {inc.incident_code}
                        </Link>
                      </td>
                      <td className="px-4 py-2">{inc.classification}</td>
                      <td className="px-4 py-2"><StatusBadge status={inc.severity} /></td>
                      <td className="px-4 py-2"><StatusBadge status={inc.status} /></td>
                      <td className="px-4 py-2 text-[12px] text-[#68736F]">{inc.detected_at}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        {activeTab === "dependencies" && (
          <div className="sh-panel p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-[16px] font-semibold">Mapped Dependencies ({appDeps.length})</h2>
              <Link to="/knowledge-graph" className="text-[12px] font-medium text-[#176B5B] dark:text-[#65B69D] hover:underline">
                Explore dependency graph →
              </Link>
            </div>
            {appDeps.length === 0 ? (
              <EmptyState title="No dependencies mapped yet" description="Build the dependency knowledge graph to inspect upstream and downstream modules." />
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {appDeps.slice(0, 12).map((n) => (
                  <div key={n.id} className="p-3 rounded-[6px] border border-[#DFE4E0] dark:border-[#35433D] text-[13px]">
                    <div className="font-medium">{n.label || n.id}</div>
                    <div className="text-[11px] font-mono text-[#68736F] dark:text-[#A4B1AA] mt-0.5">{n.node_type || n.type}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {activeTab === "changes" && (
          <div className="sh-panel p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-[16px] font-semibold">Proposed Repair Candidates ({candidates.length})</h2>
              <Link to="/repairs" className="text-[12px] font-medium text-[#176B5B] dark:text-[#65B69D] hover:underline">
                Open Repair Code Review →
              </Link>
            </div>
            {candidates.length === 0 ? (
              <EmptyState title="No candidate repairs generated" description="Run the six-agent pipeline on an incident to review proposed patches." />
            ) : (
              <div className="divide-y divide-[#EEF1ED] dark:divide-[#27332E]">
                {candidates.slice(0, 8).map((c) => (
                  <div key={c.id} className="py-2.5 flex items-center justify-between gap-3 text-[13px]">
                    <div>
                      <div className="font-medium">{c.candidate_code || `Candidate #${c.id}`}</div>
                      <div className="text-[12px] font-mono text-[#68736F]">{c.file_path || (c.affected_files || []).join(", ")}</div>
                    </div>
                    <StatusBadge status={c.status} />
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {activeTab === "recovery" && (
          <div className="sh-panel p-4 space-y-3">
            <h2 className="text-[16px] font-semibold">Deployment & Recovery History ({appDeployments.length})</h2>
            {appDeployments.length === 0 ? (
              <EmptyState title="No deployments executed" description="Approved repairs deployed to this service will appear here." />
            ) : (
              <div className="divide-y divide-[#EEF1ED] dark:divide-[#27332E]">
                {appDeployments.map((d) => (
                  <div key={d.id} className="py-2.5 flex items-center justify-between text-[13px]">
                    <div>
                      <div className="font-medium">Deploy #{d.id} · v{d.target_version}</div>
                      <div className="text-[12px] text-[#68736F]">{d.started_at}</div>
                    </div>
                    <StatusBadge status={d.status} />
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {activeTab === "settings" && (
          <div className="sh-panel p-4 space-y-3 text-[13px]">
            <h2 className="text-[16px] font-semibold">Health Check & Monitoring Configuration</h2>
            <pre className="p-3 rounded-[6px] bg-[#202925] text-[#E9EFEB] font-mono text-[12px] overflow-x-auto">
              {JSON.stringify(
                {
                  health_check_url: selectedApp.health_check_url,
                  health_check_config: selectedApp.health_check_config,
                  monitoring_config: selectedApp.monitoring_config,
                },
                null,
                2
              )}
            </pre>
          </div>
        )}
      </div>
    );
  }

  // Service Directory view (Table & Compact Grid)
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#DFE4E0] dark:border-[#35433D]">
        <div>
          <h1 className="text-[24px] font-semibold tracking-tight">Service Directory</h1>
          <p className="text-[13px] text-[#68736F] dark:text-[#A4B1AA] mt-0.5">
            Authorized local demonstration services registered for monitoring, verification, and controlled recovery.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setDrawerOpen(true)}
          className="sh-btn-primary inline-flex items-center gap-1.5 px-3.5 py-2 text-[13px]"
        >
          <Plus className="h-4 w-4" /> Register Application
        </button>
      </div>

      {error && <ErrorBanner message={error} onDismiss={() => setError(null)} />}

      {/* Filter & View Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="h-3.5 w-3.5 text-[#68736F] absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search services..."
              className="sh-input pl-8 pr-3 py-1.5 text-[13px] w-56"
            />
          </div>

          <select
            aria-label="Filter by environment"
            value={envFilter}
            onChange={(e) => setEnvFilter(e.target.value)}
            className="sh-input px-2.5 py-1.5 text-[13px]"
          >
            <option value="all">All environments</option>
            <option value="local_demo">local_demo</option>
            <option value="staging">staging</option>
          </select>

          <select
            aria-label="Filter by health status"
            value={healthFilter}
            onChange={(e) => setHealthFilter(e.target.value)}
            className="sh-input px-2.5 py-1.5 text-[13px]"
          >
            <option value="all">All health states</option>
            <option value="healthy">healthy</option>
            <option value="degraded">degraded</option>
            <option value="unhealthy">unhealthy</option>
            <option value="registered">registered</option>
          </select>

          <select
            aria-label="Filter by language"
            value={langFilter}
            onChange={(e) => setLangFilter(e.target.value)}
            className="sh-input px-2.5 py-1.5 text-[13px]"
          >
            <option value="all">All languages</option>
            <option value="python">Python</option>
            <option value="java">Java</option>
          </select>
        </div>

        <div className="inline-flex rounded-[6px] border border-[#DFE4E0] dark:border-[#35433D] bg-[#FFFFFF] dark:bg-[#202925] p-0.5">
          <button
            type="button"
            onClick={() => setViewMode("table")}
            aria-label="Table view"
            className={`px-2.5 py-1 rounded-[4px] inline-flex items-center gap-1 text-[12px] ${
              viewMode === "table" ? "bg-[#EEF1ED] dark:bg-[#27332E] font-medium" : "text-[#68736F]"
            }`}
          >
            <List className="h-3.5 w-3.5" /> Table
          </button>
          <button
            type="button"
            onClick={() => setViewMode("grid")}
            aria-label="Compact grid view"
            className={`px-2.5 py-1 rounded-[4px] inline-flex items-center gap-1 text-[12px] ${
              viewMode === "grid" ? "bg-[#EEF1ED] dark:bg-[#27332E] font-medium" : "text-[#68736F]"
            }`}
          >
            <LayoutGrid className="h-3.5 w-3.5" /> Grid
          </button>
        </div>
      </div>

      {filteredApps.length === 0 ? (
        <EmptyState
          title="No matching services"
          description="Adjust your filters or register an authorized local demonstration service."
          action={
            <button type="button" onClick={() => setDrawerOpen(true)} className="sh-btn-primary px-3 py-1.5 text-[13px]">
              Register Application
            </button>
          }
        />
      ) : viewMode === "table" ? (
        <div className="sh-panel overflow-x-auto">
          <table className="w-full text-left text-[13px]">
            <thead className="bg-[#EEF1ED] dark:bg-[#27332E] text-[12px] text-[#68736F] dark:text-[#A4B1AA]">
              <tr>
                <th className="px-4 py-2.5 font-medium">Service</th>
                <th className="px-4 py-2.5 font-medium">Framework</th>
                <th className="px-4 py-2.5 font-medium">Status</th>
                <th className="px-4 py-2.5 font-medium">Environment</th>
                <th className="px-4 py-2.5 font-medium">Version</th>
                <th className="px-4 py-2.5 font-medium">Monitoring</th>
                <th className="px-4 py-2.5 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEF1ED] dark:divide-[#27332E]">
              {filteredApps.map((app) => (
                <tr key={app.id} className="hover:bg-[#F7F7F3] dark:hover:bg-[#27332E]/50">
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => openWorkspace(app.id)}
                      className="font-semibold text-[#176B5B] dark:text-[#65B69D] hover:underline text-left"
                    >
                      {app.name}
                    </button>
                    <div className="text-[11px] font-mono text-[#68736F] dark:text-[#A4B1AA]">{app.local_project_id}</div>
                  </td>
                  <td className="px-4 py-3 text-[12px]">
                    {app.language} / {app.framework}
                  </td>
                  <td className="px-4 py-3"><StatusBadge status={app.status} /></td>
                  <td className="px-4 py-3 font-mono text-[12px]">{app.environment}</td>
                  <td className="px-4 py-3 font-mono text-[12px]">v{app.current_version}</td>
                  <td className="px-4 py-3">
                    <StatusBadge status={app.is_monitoring ? "active" : "paused"} />
                  </td>
                  <td className="px-4 py-3 text-right whitespace-nowrap space-x-1.5">
                    <button
                      type="button"
                      onClick={() => toggleMonitor(app)}
                      className="sh-btn-secondary px-2.5 py-1 text-[12px]"
                    >
                      {app.is_monitoring ? "Stop" : "Start"}
                    </button>
                    <button
                      type="button"
                      onClick={() => openWorkspace(app.id)}
                      className="sh-btn-primary px-2.5 py-1 text-[12px]"
                    >
                      Open
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredApps.map((app) => (
            <div key={app.id} className="sh-panel p-4 flex flex-col justify-between gap-4">
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Server className="h-4 w-4 text-[#176B5B] dark:text-[#65B69D] shrink-0" />
                    <button
                      type="button"
                      onClick={() => openWorkspace(app.id)}
                      className="font-semibold text-[15px] truncate hover:underline text-left"
                    >
                      {app.name}
                    </button>
                  </div>
                  <StatusBadge status={app.status} />
                </div>
                <p className="text-[12px] text-[#68736F] dark:text-[#A4B1AA] line-clamp-2">
                  {app.description || app.health_check_url}
                </p>
                <div className="text-[12px] font-mono text-[#68736F] dark:text-[#A4B1AA]">
                  {app.language} · {app.framework} · v{app.current_version}
                </div>
              </div>
              <div className="flex items-center justify-between pt-3 border-t border-[#EEF1ED] dark:divide-[#27332E]">
                <span className="text-[11px] font-mono text-[#68736F]">
                  Monitor: {app.is_monitoring ? "On" : "Off"}
                </span>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => toggleMonitor(app)}
                    className="sh-btn-secondary px-2.5 py-1 text-[12px]"
                  >
                    {app.is_monitoring ? "Stop" : "Start"}
                  </button>
                  <button
                    type="button"
                    onClick={() => openWorkspace(app.id)}
                    className="sh-btn-primary px-2.5 py-1 text-[12px]"
                  >
                    Workspace
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Side Drawer for Registering New Authorized Application */}
      <SideDrawer
        open={drawerOpen}
        title="Register Authorized Service"
        subtitle="Connect a local demonstration service for monitoring and isolated repair verification."
        onClose={() => setDrawerOpen(false)}
      >
        <form onSubmit={handleRegister} className="space-y-3.5">
          <div>
            <label className="block text-[12px] font-medium mb-1">Application Name *</label>
            <input
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="Orders FastAPI Service"
              className="sh-input w-full px-3 py-2 text-[13px]"
            />
          </div>
          <div>
            <label className="block text-[12px] font-medium mb-1">Local Project Identifier *</label>
            <input
              required
              value={form.local_project_id}
              onChange={(e) => setForm({ ...form, local_project_id: e.target.value })}
              placeholder="python-fastapi-target"
              className="sh-input w-full px-3 py-2 text-[13px] font-mono"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[12px] font-medium mb-1">Language</label>
              <select
                value={form.language}
                onChange={(e) => setForm({ ...form, language: e.target.value })}
                className="sh-input w-full px-2.5 py-2 text-[13px]"
              >
                <option value="python">Python</option>
                <option value="java">Java</option>
              </select>
            </div>
            <div>
              <label className="block text-[12px] font-medium mb-1">Framework *</label>
              <input
                required
                value={form.framework}
                onChange={(e) => setForm({ ...form, framework: e.target.value })}
                className="sh-input w-full px-3 py-2 text-[13px]"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[12px] font-medium mb-1">Environment</label>
              <input
                value={form.environment}
                onChange={(e) => setForm({ ...form, environment: e.target.value })}
                className="sh-input w-full px-3 py-2 text-[13px]"
              />
            </div>
            <div>
              <label className="block text-[12px] font-medium mb-1">Version</label>
              <input
                value={form.current_version}
                onChange={(e) => setForm({ ...form, current_version: e.target.value })}
                className="sh-input w-full px-3 py-2 text-[13px] font-mono"
              />
            </div>
          </div>
          <div>
            <label className="block text-[12px] font-medium mb-1">Authorized Source Path *</label>
            <input
              required
              value={form.source_path}
              onChange={(e) => setForm({ ...form, source_path: e.target.value })}
              className="sh-input w-full px-3 py-2 text-[13px] font-mono"
            />
          </div>
          <div>
            <label className="block text-[12px] font-medium mb-1">Health Check Endpoint *</label>
            <input
              required
              value={form.health_check_url}
              onChange={(e) => setForm({ ...form, health_check_url: e.target.value })}
              className="sh-input w-full px-3 py-2 text-[13px] font-mono"
            />
          </div>
          <div>
            <label className="block text-[12px] font-medium mb-1">Description</label>
            <textarea
              rows={2}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="sh-input w-full px-3 py-2 text-[13px]"
            />
          </div>
          <div className="pt-2 flex justify-end gap-2">
            <button type="button" onClick={() => setDrawerOpen(false)} className="sh-btn-secondary px-4 py-2 text-[13px]">
              Cancel
            </button>
            <button type="submit" disabled={submitting} className="sh-btn-primary px-4 py-2 text-[13px]">
              {submitting ? "Registering..." : "Register Service"}
            </button>
          </div>
        </form>
      </SideDrawer>
    </div>
  );
};
