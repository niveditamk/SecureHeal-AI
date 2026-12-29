import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Play,
  Plus,
  Radio,
  RefreshCw,
  RotateCcw,
  Server,
  ShieldAlert,
  Square,
  Zap,
} from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { apiRequest } from "../api/client";
import { useAuth } from "../context/AuthContext";
import { EmptyState, ErrorBanner, LoadingSkeleton, MetricCard, StatusBadge } from "../components/UiPrimitives";

export const OverviewDashboardPage: React.FC = () => {
  const { liveEvents } = useAuth();
  const [metrics, setMetrics] = useState<any>(null);
  const [agents, setAgents] = useState<any[]>([]);
  const [monMetrics, setMonMetrics] = useState<any[]>([]);
  const [incidents, setIncidents] = useState<any[]>([]);
  const [approvals, setApprovals] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadAll = async () => {
    setLoading(true);
    try {
      const [m, a, mm, inc, app] = await Promise.all([
        apiRequest("/api/metrics"),
        apiRequest("/api/agents?limit=10"),
        apiRequest("/api/monitoring/metrics?limit=25"),
        apiRequest("/api/incidents?page=1&page_size=25"),
        apiRequest("/api/approvals?status=pending"),
      ]);
      setMetrics(m);
      setAgents(a.executions || []);
      setMonMetrics((mm.metrics || []).slice().reverse());
      setIncidents(inc.incidents || []);
      setApprovals(app.approval_requests || []);
    } catch (e: any) {
      setError(e.message || "Failed to load command overview");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  if (loading) return <LoadingSkeleton rows={6} />;

  const chartData = monMetrics.map((m) => ({
    time: (m.recorded_at || "").slice(11, 19),
    latency: m.response_time_ms,
    cpu: m.cpu_percent,
    ram: m.memory_percent,
  }));

  const stages = [
    { label: "Apps Monitored", count: metrics?.registered_applications ?? 0, to: "/applications" },
    { label: "Active Incidents", count: metrics?.active_incidents ?? 0, to: "/incidents" },
    { label: "Pending Approval", count: metrics?.pending_approvals ?? 0, to: "/approvals" },
    { label: "Deployed Fixes", count: metrics?.successful_repairs ?? 0, to: "/deployments" },
    { label: "Rollbacks", count: metrics?.rollback_count ?? 0, to: "/recovery" },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight">Self-Healing Command Workbench</h1>
          <p className="text-xs text-stone-500 dark:text-slate-400">
            Live telemetry, causal investigation flow, and human-verified deployment status.
          </p>
        </div>
        <button
          onClick={loadAll}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-stone-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium hover:border-teal-600"
        >
          <RefreshCw className="h-3.5 w-3.5" /> Sync State
        </button>
      </div>

      {error && <ErrorBanner message={error} onDismiss={() => setError("")} />}

      {/* Horizontal Self-Healing Pipeline Flow Ribbon */}
      <div className="rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
          {stages.map((st, idx) => (
            <Link
              key={st.label}
              to={st.to}
              className="group flex items-center justify-between rounded-lg border border-stone-200/80 dark:border-slate-800 px-3 py-2.5 hover:border-teal-600 transition-colors"
            >
              <div>
                <div className="text-[10px] font-mono uppercase text-stone-400">Stage 0{idx + 1}</div>
                <div className="text-xs font-semibold">{st.label}</div>
              </div>
              <div className="flex items-center gap-1 font-mono text-lg font-bold text-teal-700 dark:text-teal-400">
                <span>{st.count}</span>
                <ArrowRight className="h-3.5 w-3.5 opacity-0 group-hover:opacity-100 transition-opacity" />
              </div>
            </Link>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <MetricCard
          label="Healthy / Registered"
          value={`${metrics?.healthy_applications ?? 0} / ${metrics?.registered_applications ?? 0}`}
          subtext="Authorized local services"
          icon={<Server className="h-4 w-4 text-teal-700 dark:text-teal-400" />}
        />
        <MetricCard
          label="Critical Incidents"
          value={metrics?.critical_incidents ?? 0}
          subtext={`${metrics?.total_incidents ?? 0} total recorded`}
          icon={<AlertTriangle className="h-4 w-4 text-rose-600" />}
        />
        <MetricCard
          label="Human Gate Queue"
          value={metrics?.pending_approvals ?? 0}
          subtext="Requires Reviewer sign-off"
          icon={<ShieldAlert className="h-4 w-4 text-amber-600" />}
        />
        <MetricCard
          label="Avg Recovery Time"
          value={metrics?.average_recovery_ms != null ? `${metrics.average_recovery_ms} ms` : "N/A"}
          subtext={`Success: ${metrics?.successful_repairs ?? 0} • Failed: ${metrics?.failed_repairs ?? 0}`}
          icon={<CheckCircle2 className="h-4 w-4 text-emerald-600" />}
        />
      </div>

      {/* Asymmetric Workbench Grid: 8 cols Telemetry/Incidents + 4 cols Live SSE & Approvals */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 space-y-6">
          <div className="rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-semibold">Telemetry Latency & CPU Profile</h2>
              <Link to="/monitoring" className="text-xs font-mono text-teal-700 dark:text-teal-400 hover:underline">
                Live Console →
              </Link>
            </div>
            {chartData.length === 0 ? (
              <EmptyState title="No telemetry recorded yet" description="Probe an application from Applications or Live Monitoring to observe real measurements." />
            ) : (
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                    <XAxis dataKey="time" tick={{ fontSize: 10 }} />
                    <YAxis tick={{ fontSize: 10 }} />
                    <Tooltip />
                    <Area type="monotone" dataKey="latency" stroke="#0f766e" fill="#0f766e" fillOpacity={0.14} name="Latency (ms)" strokeWidth={2} />
                    <Area type="monotone" dataKey="cpu" stroke="#1d4ed8" fill="#1d4ed8" fillOpacity={0.08} name="CPU (%)" strokeWidth={2} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          <div className="rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-semibold">Recent Agent Traces</h2>
              <Link to="/agents" className="text-xs font-mono text-teal-700 dark:text-teal-400 hover:underline">
                6-Agent View →
              </Link>
            </div>
            {agents.length === 0 ? (
              <EmptyState title="No agent runs yet" description="Execute a pipeline on any incident to inspect agent traces." />
            ) : (
              <div className="space-y-2">
                {agents.slice(0, 6).map((a) => (
                  <div key={a.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-stone-100 dark:border-slate-800 px-3 py-2 text-xs">
                    <div>
                      <span className="font-semibold">{a.role}</span>
                      <span className="text-stone-500 dark:text-slate-400 ml-2">{a.decision_summary}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[11px] text-stone-400">{a.duration_ms}ms</span>
                      <StatusBadge status={a.status} />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="lg:col-span-4 space-y-6">
          <div className="rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-semibold">Approval Inbox ({approvals.length})</h2>
              <Link to="/approvals" className="text-xs font-mono text-teal-700 dark:text-teal-400 hover:underline">
                Review All →
              </Link>
            </div>
            {approvals.length === 0 ? (
              <div className="text-xs text-stone-500 py-4 text-center">No pending human approvals.</div>
            ) : (
              <div className="space-y-2">
                {approvals.slice(0, 4).map((ap) => (
                  <Link
                    key={ap.id}
                    to="/approvals"
                    className="block rounded-lg border border-amber-200/80 dark:border-amber-900/50 bg-amber-50/40 dark:bg-amber-950/20 p-2.5 text-xs hover:border-amber-500"
                  >
                    <div className="flex justify-between font-mono font-semibold">
                      <span>{ap.incident_code}</span>
                      <span>Risk: {ap.risk_level}</span>
                    </div>
                    <div className="text-[11px] text-stone-600 dark:text-slate-300 mt-1 truncate">
                      {ap.candidate?.file_path} • v{ap.application_version}
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-semibold flex items-center gap-1.5">
                <Radio className="h-3.5 w-3.5 text-emerald-600" /> Live SSE Feed
              </h2>
              <span className="font-mono text-[10px] text-stone-400">{incidents.length} incidents</span>
            </div>
            {liveEvents.length === 0 ? (
              <div className="text-xs text-stone-500 py-4 text-center">Listening for live platform events...</div>
            ) : (
              <div className="space-y-1.5 max-h-64 overflow-y-auto font-mono text-[11px]">
                {liveEvents.slice(0, 12).map((ev, i) => (
                  <div key={i} className="p-2 rounded bg-stone-50 dark:bg-slate-950 border border-stone-100 dark:border-slate-800">
                    <div className="text-teal-700 dark:text-teal-400 font-semibold">{ev.type}</div>
                    <div className="text-stone-500 truncate">{JSON.stringify(ev.payload)}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export const ApplicationManagementPage: React.FC = () => {
  const [apps, setApps] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [msg, setMsg] = useState("");
  const [form, setForm] = useState({
    name: "",
    description: "",
    language: "python",
    framework: "fastapi",
    local_project_id: "",
    source_path: "./target_services/python_fastapi",
    current_version: "1.0.0",
    health_check_url: "http://127.0.0.1:8080/health",
  });

  const load = async () => {
    setLoading(true);
    try {
      const res = await apiRequest("/api/applications");
      setApps(res.applications || []);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setMsg("");
    try {
      await apiRequest("/api/applications", { method: "POST", body: JSON.stringify(form) });
      setMsg("Application registered.");
      setForm({ ...form, name: "", local_project_id: "", description: "" });
      load();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const toggleMonitor = async (app: any) => {
    try {
      const ep = app.is_monitoring ? "stop" : "start";
      await apiRequest(`/api/applications/${app.id}/monitoring/${ep}`, { method: "POST" });
      load();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const triggerFault = async (appId: string, faultType: string) => {
    setError("");
    setMsg("");
    try {
      const res = await apiRequest(`/api/applications/${appId}/fault/inject`, {
        method: "POST",
        body: JSON.stringify({ fault_type: faultType }),
      });
      setMsg(`Controlled fault '${faultType}' injected. Probe status: ${res.monitoring_probe?.status}`);
      load();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const clearFault = async (appId: string) => {
    try {
      await apiRequest(`/api/applications/${appId}/fault/clear`, { method: "POST" });
      setMsg("Synthetic fault cleared.");
      load();
    } catch (err: any) {
      setError(err.message);
    }
  };

  if (loading) return <LoadingSkeleton />;

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-bold tracking-tight">Application Registry</h1>
      {error && <ErrorBanner message={error} onDismiss={() => setError("")} />}
      {msg && <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs text-emerald-700">{msg}</div>}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <form onSubmit={handleRegister} className="rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <h2 className="text-sm font-semibold flex items-center gap-1.5"><Plus className="h-4 w-4" /> Register Authorized App</h2>
          <input required placeholder="Application Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="w-full px-3 py-1.5 text-xs rounded-lg border border-stone-300 dark:border-slate-700 bg-transparent" />
          <input required placeholder="Local Project ID" value={form.local_project_id} onChange={(e) => setForm({ ...form, local_project_id: e.target.value })} className="w-full px-3 py-1.5 text-xs rounded-lg border border-stone-300 dark:border-slate-700 bg-transparent" />
          <div className="grid grid-cols-2 gap-2">
            <select value={form.language} onChange={(e) => setForm({ ...form, language: e.target.value })} className="px-2 py-1.5 text-xs rounded-lg border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-900">
              <option value="python">Python</option>
              <option value="java">Java</option>
            </select>
            <input required placeholder="Framework" value={form.framework} onChange={(e) => setForm({ ...form, framework: e.target.value })} className="px-2 py-1.5 text-xs rounded-lg border border-stone-300 dark:border-slate-700 bg-transparent" />
          </div>
          <input required placeholder="Source Path" value={form.source_path} onChange={(e) => setForm({ ...form, source_path: e.target.value })} className="w-full px-3 py-1.5 text-xs rounded-lg border border-stone-300 dark:border-slate-700 bg-transparent" />
          <input required placeholder="Health Check URL" value={form.health_check_url} onChange={(e) => setForm({ ...form, health_check_url: e.target.value })} className="w-full px-3 py-1.5 text-xs rounded-lg border border-stone-300 dark:border-slate-700 bg-transparent" />
          <input placeholder="Description" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="w-full px-3 py-1.5 text-xs rounded-lg border border-stone-300 dark:border-slate-700 bg-transparent" />
          <button type="submit" className="w-full py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold">
            Register Application
          </button>
        </form>

        <div className="lg:col-span-2 space-y-3">
          {apps.map((app) => (
            <div key={app.id} className="rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-semibold">{app.name}</h3>
                    <StatusBadge status={app.status} />
                    <span className="text-[11px] font-mono text-stone-500">v{app.current_version}</span>
                  </div>
                  <p className="text-xs text-stone-500 mt-1">{app.description}</p>
                  <div className="text-[11px] text-stone-500 mt-1 font-mono">
                    {app.language} / {app.framework} • {app.health_check_url}
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={() => toggleMonitor(app)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium ${
                      app.is_monitoring
                        ? "bg-amber-50 text-amber-700 border border-amber-200"
                        : "bg-teal-700 text-white"
                    }`}
                  >
                    {app.is_monitoring ? <><Square className="h-3 w-3" /> Stop Monitor</> : <><Play className="h-3 w-3" /> Start Monitor</>}
                  </button>
                  <button
                    onClick={() => triggerFault(app.id, "db_failure")}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-rose-200 bg-rose-50 text-rose-700"
                  >
                    <Zap className="h-3 w-3" /> Trigger Fault
                  </button>
                  <button
                    onClick={() => clearFault(app.id)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-stone-200 dark:border-slate-700"
                  >
                    <RotateCcw className="h-3 w-3" /> Clear Fault
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export const LiveMonitoringPage: React.FC = () => {
  const [apps, setApps] = useState<any[]>([]);
  const [selectedApp, setSelectedApp] = useState<string>("");
  const [metrics, setMetrics] = useState<any[]>([]);
  const [error, setError] = useState("");

  const load = async (appId?: string) => {
    try {
      const appRes = await apiRequest("/api/applications");
      const list = appRes.applications || [];
      setApps(list);
      const target = appId || selectedApp || list[0]?.id || "";
      if (target && target !== selectedApp) setSelectedApp(target);
      const mRes = await apiRequest(`/api/monitoring/metrics?${target ? `application_id=${target}&` : ""}limit=40`);
      setMetrics((mRes.metrics || []).slice().reverse());
    } catch (e: any) {
      setError(e.message);
    }
  };

  useEffect(() => {
    load();
    const id = setInterval(() => load(), 5000);
    return () => clearInterval(id);
  }, [selectedApp]);

  const probeNow = async () => {
    if (!selectedApp) return;
    try {
      await apiRequest(`/api/monitoring/probe/${selectedApp}`, { method: "POST" });
      load(selectedApp);
    } catch (e: any) {
      setError(e.message);
    }
  };

  const latest = metrics[metrics.length - 1];
  const chartData = metrics.map((m) => ({
    time: (m.recorded_at || "").slice(11, 19),
    cpu: m.cpu_percent,
    ram: m.memory_percent,
    latency: m.response_time_ms,
    errorRate: Number((m.error_rate * 100).toFixed(2)),
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-bold tracking-tight flex items-center gap-2"><Activity className="h-5 w-5 text-teal-600" /> Live Telemetry Console</h1>
        <div className="flex items-center gap-2">
          <select
            value={selectedApp}
            onChange={(e) => setSelectedApp(e.target.value)}
            className="px-3 py-1.5 text-xs rounded-lg border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-900"
          >
            {apps.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
          <button onClick={probeNow} className="px-3 py-1.5 rounded-lg bg-teal-700 text-white text-xs font-semibold">
            Probe Now
          </button>
        </div>
      </div>

      {error && <ErrorBanner message={error} onDismiss={() => setError("")} />}

      {latest && (
        <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
          <MetricCard label="Status" value={latest.status} />
          <MetricCard label="CPU Usage" value={`${latest.cpu_percent}%`} />
          <MetricCard label="RAM Usage" value={`${latest.memory_percent}%`} subtext={`${latest.memory_mb} MB`} />
          <MetricCard label="Response Latency" value={`${latest.response_time_ms} ms`} />
          <MetricCard label="Requests / Exceptions" value={`${latest.request_count} / ${latest.exception_count}`} subtext={`Error rate ${(latest.error_rate * 100).toFixed(1)}%`} />
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 h-72">
          <h2 className="text-sm font-semibold mb-2">CPU & Memory Utilization (%)</h2>
          <ResponsiveContainer width="100%" height="88%">
            <LineChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
              <XAxis dataKey="time" tick={{ fontSize: 10 }} />
              <YAxis tick={{ fontSize: 10 }} />
              <Tooltip />
              <Line type="monotone" dataKey="cpu" stroke="#1d4ed8" name="CPU %" dot={false} strokeWidth={2} />
              <Line type="monotone" dataKey="ram" stroke="#0f766e" name="RAM %" dot={false} strokeWidth={2} />
            </LineChart>
          </ResponsiveContainer>
        </div>
        <div className="rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 h-72">
          <h2 className="text-sm font-semibold mb-2">Response Latency (ms) & Error Rate (%)</h2>
          <ResponsiveContainer width="100%" height="88%">
            <LineChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
              <XAxis dataKey="time" tick={{ fontSize: 10 }} />
              <YAxis tick={{ fontSize: 10 }} />
              <Tooltip />
              <Line type="monotone" dataKey="latency" stroke="#d97706" name="Latency ms" dot={false} strokeWidth={2} />
              <Line type="monotone" dataKey="errorRate" stroke="#dc2626" name="Error %" dot={false} strokeWidth={2} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
};
