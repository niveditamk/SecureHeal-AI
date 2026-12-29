import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Server,
  ShieldAlert,
  Square,
  Zap,
} from "lucide-react";
import {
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
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadAll = async () => {
    setLoading(true);
    try {
      const [m, a, mm, inc] = await Promise.all([
        apiRequest("/api/metrics"),
        apiRequest("/api/agents?limit=10"),
        apiRequest("/api/monitoring/metrics?limit=25"),
        apiRequest("/api/incidents?page=1&page_size=25"),
      ]);
      setMetrics(m);
      setAgents(a.executions || []);
      setMonMetrics((mm.metrics || []).slice().reverse());
      setIncidents(inc.incidents || []);
    } catch (e: any) {
      setError(e.message || "Failed to load dashboard overview");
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

  const incidentByStatus = Object.entries(
    incidents.reduce<Record<string, number>>((acc, i) => {
      acc[i.status] = (acc[i.status] || 0) + 1;
      return acc;
    }, {})
  ).map(([status, count]) => ({ status, count }));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">Operations Overview</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Real-time database-backed telemetry, multi-agent activity, and recovery status.
          </p>
        </div>
        <button
          onClick={loadAll}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium hover:bg-slate-50"
        >
          <RefreshCw className="h-3.5 w-3.5" /> Refresh
        </button>
      </div>

      {error && <ErrorBanner message={error} onDismiss={() => setError("")} />}

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <MetricCard
          label="Registered Applications"
          value={metrics?.registered_applications ?? 0}
          subtext={`${metrics?.healthy_applications ?? 0} healthy`}
          icon={<Server className="h-4 w-4 text-navy-700 dark:text-teal-400" />}
        />
        <MetricCard
          label="Active Incidents"
          value={metrics?.active_incidents ?? 0}
          subtext={`${metrics?.critical_incidents ?? 0} critical`}
          icon={<AlertTriangle className="h-4 w-4 text-amber-600" />}
        />
        <MetricCard
          label="Pending Approvals"
          value={metrics?.pending_approvals ?? 0}
          subtext="Human gate enforced"
          icon={<ShieldAlert className="h-4 w-4 text-teal-600" />}
        />
        <MetricCard
          label="Successful / Failed Repairs"
          value={`${metrics?.successful_repairs ?? 0} / ${metrics?.failed_repairs ?? 0}`}
          subtext={`Rollbacks: ${metrics?.rollback_count ?? 0} • Avg Recovery: ${
            metrics?.average_recovery_ms != null ? `${metrics.average_recovery_ms} ms` : "N/A"
          }`}
          icon={<CheckCircle2 className="h-4 w-4 text-emerald-600" />}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-4">
          <h2 className="text-sm font-semibold mb-3">Application Health & Latency Trend</h2>
          {chartData.length === 0 ? (
            <EmptyState title="No telemetry recorded yet" description="Start monitoring or probe a registered application to view real measurements." />
          ) : (
            <div className="h-60">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#cbd5e1" opacity={0.3} />
                  <XAxis dataKey="time" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Line type="monotone" dataKey="latency" stroke="#0f766e" name="Latency (ms)" dot={false} strokeWidth={2} />
                  <Line type="monotone" dataKey="cpu" stroke="#1e3a5f" name="CPU (%)" dot={false} strokeWidth={2} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-4">
          <h2 className="text-sm font-semibold mb-3">Incident Lifecycle Distribution</h2>
          {incidentByStatus.length === 0 ? (
            <EmptyState title="No incidents recorded" description="Incidents created manually or by live monitoring will appear here." />
          ) : (
            <div className="space-y-2">
              {incidentByStatus.map((row) => (
                <div key={row.status} className="flex items-center justify-between text-xs py-1.5 border-b border-slate-100 dark:border-slate-700 last:border-0">
                  <StatusBadge status={row.status} />
                  <span className="font-semibold">{row.count}</span>
                </div>
              ))}
            </div>
          )}
          <div className="mt-4 pt-3 border-t border-slate-200 dark:border-slate-700 flex items-center justify-between text-xs">
            <span className="text-slate-500">Live SSE Events Buffered: {liveEvents.length}</span>
            <Link to="/incidents" className="text-teal-700 dark:text-teal-400 font-medium hover:underline">
              Open Incident Center →
            </Link>
          </div>
        </div>
      </div>

      <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-4">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-semibold">Latest Agent Executions</h2>
          <Link to="/agents" className="text-xs text-teal-700 dark:text-teal-400 hover:underline">
            View Pipeline →
          </Link>
        </div>
        {agents.length === 0 ? (
          <EmptyState title="No agent runs yet" description="Trigger a multi-agent workflow from Incident Center to inspect agent traces." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="border-b border-slate-200 dark:border-slate-700 text-slate-500">
                <tr>
                  <th className="py-2 pr-4">Agent</th>
                  <th className="py-2 pr-4">Status</th>
                  <th className="py-2 pr-4">Duration</th>
                  <th className="py-2">Decision Summary</th>
                </tr>
              </thead>
              <tbody>
                {agents.slice(0, 8).map((a) => (
                  <tr key={a.id} className="border-b border-slate-100 dark:border-slate-700/60 last:border-0">
                    <td className="py-2 pr-4 font-medium">{a.role}</td>
                    <td className="py-2 pr-4"><StatusBadge status={a.status} /></td>
                    <td className="py-2 pr-4">{a.duration_ms} ms</td>
                    <td className="py-2 text-slate-600 dark:text-slate-300">{a.decision_summary}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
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
      <h1 className="text-xl font-semibold">Application Management</h1>
      {error && <ErrorBanner message={error} onDismiss={() => setError("")} />}
      {msg && <div className="rounded-md bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs text-emerald-700">{msg}</div>}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <form onSubmit={handleRegister} className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-4 space-y-3">
          <h2 className="text-sm font-semibold flex items-center gap-1.5"><Plus className="h-4 w-4" /> Register Authorized App</h2>
          <input required placeholder="Application Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="w-full px-3 py-1.5 text-xs rounded border border-slate-300 dark:border-slate-700 bg-transparent" />
          <input required placeholder="Local Project ID" value={form.local_project_id} onChange={(e) => setForm({ ...form, local_project_id: e.target.value })} className="w-full px-3 py-1.5 text-xs rounded border border-slate-300 dark:border-slate-700 bg-transparent" />
          <div className="grid grid-cols-2 gap-2">
            <select value={form.language} onChange={(e) => setForm({ ...form, language: e.target.value })} className="px-2 py-1.5 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900">
              <option value="python">Python</option>
              <option value="java">Java</option>
            </select>
            <input required placeholder="Framework" value={form.framework} onChange={(e) => setForm({ ...form, framework: e.target.value })} className="px-2 py-1.5 text-xs rounded border border-slate-300 dark:border-slate-700 bg-transparent" />
          </div>
          <input required placeholder="Source Path" value={form.source_path} onChange={(e) => setForm({ ...form, source_path: e.target.value })} className="w-full px-3 py-1.5 text-xs rounded border border-slate-300 dark:border-slate-700 bg-transparent" />
          <input required placeholder="Health Check URL" value={form.health_check_url} onChange={(e) => setForm({ ...form, health_check_url: e.target.value })} className="w-full px-3 py-1.5 text-xs rounded border border-slate-300 dark:border-slate-700 bg-transparent" />
          <input placeholder="Description" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="w-full px-3 py-1.5 text-xs rounded border border-slate-300 dark:border-slate-700 bg-transparent" />
          <button type="submit" className="w-full py-2 rounded bg-navy-700 hover:bg-navy-800 text-white text-xs font-medium">
            Register Application
          </button>
        </form>

        <div className="lg:col-span-2 space-y-3">
          {apps.map((app) => (
            <div key={app.id} className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-semibold">{app.name}</h3>
                    <StatusBadge status={app.status} />
                    <span className="text-[11px] font-mono text-slate-500">v{app.current_version}</span>
                  </div>
                  <p className="text-xs text-slate-500 mt-1">{app.description}</p>
                  <div className="text-[11px] text-slate-500 mt-1 font-mono">
                    {app.language} / {app.framework} • {app.health_check_url}
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={() => toggleMonitor(app)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded text-xs font-medium ${
                      app.is_monitoring
                        ? "bg-amber-50 text-amber-700 border border-amber-200"
                        : "bg-teal-700 text-white"
                    }`}
                  >
                    {app.is_monitoring ? <><Square className="h-3 w-3" /> Stop Monitor</> : <><Play className="h-3 w-3" /> Start Monitor</>}
                  </button>
                  <button
                    onClick={() => triggerFault(app.id, "db_failure")}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded text-xs font-medium border border-red-200 bg-red-50 text-red-700"
                  >
                    <Zap className="h-3 w-3" /> Trigger Fault
                  </button>
                  <button
                    onClick={() => clearFault(app.id)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded text-xs font-medium border border-slate-200 dark:border-slate-700"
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
        <h1 className="text-xl font-semibold flex items-center gap-2"><Activity className="h-5 w-5 text-teal-600" /> Live Monitoring</h1>
        <div className="flex items-center gap-2">
          <select
            value={selectedApp}
            onChange={(e) => setSelectedApp(e.target.value)}
            className="px-3 py-1.5 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
          >
            {apps.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
          <button onClick={probeNow} className="px-3 py-1.5 rounded bg-navy-700 text-white text-xs font-medium">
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
        <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-4 h-72">
          <h2 className="text-sm font-semibold mb-2">CPU & Memory Utilization (%)</h2>
          <ResponsiveContainer width="100%" height="88%">
            <LineChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
              <XAxis dataKey="time" tick={{ fontSize: 10 }} />
              <YAxis tick={{ fontSize: 10 }} />
              <Tooltip />
              <Line type="monotone" dataKey="cpu" stroke="#1e3a5f" name="CPU %" dot={false} />
              <Line type="monotone" dataKey="ram" stroke="#0d9488" name="RAM %" dot={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
        <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-4 h-72">
          <h2 className="text-sm font-semibold mb-2">Response Latency (ms) & Error Rate (%)</h2>
          <ResponsiveContainer width="100%" height="88%">
            <LineChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
              <XAxis dataKey="time" tick={{ fontSize: 10 }} />
              <YAxis tick={{ fontSize: 10 }} />
              <Tooltip />
              <Line type="monotone" dataKey="latency" stroke="#d97706" name="Latency ms" dot={false} />
              <Line type="monotone" dataKey="errorRate" stroke="#dc2626" name="Error %" dot={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
};
