import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  RefreshCw,
  ShieldAlert,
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
import { apiRequest } from "../../api/client";
import { useStudio } from "../../components/layout/StudioLayout";
import {
  EmptyState,
  ErrorBanner,
  LoadingSkeleton,
  StatusBadge,
} from "../../components/ui/Primitives";
import { useAuth } from "../../context/AuthContext";

export const OverviewPage: React.FC = () => {
  const { workspace, environment } = useStudio();
  const { liveEvents } = useAuth();
  const navigate = useNavigate();

  const [dateRange, setDateRange] = useState("24h");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastSync, setLastSync] = useState<string>("");

  const [metrics, setMetrics] = useState<any>(null);
  const [apps, setApps] = useState<any[]>([]);
  const [incidents, setIncidents] = useState<any[]>([]);
  const [approvals, setApprovals] = useState<any[]>([]);
  const [deployments, setDeployments] = useState<any[]>([]);
  const [telemetry, setTelemetry] = useState<any[]>([]);
  const [notifications, setNotifications] = useState<any[]>([]);

  const loadData = useCallback(async (isManual = false) => {
    if (isManual) setRefreshing(true);
    setError(null);
    try {
      const [mRes, aRes, iRes, apRes, dRes, tRes, nRes] = await Promise.all([
        apiRequest<any>("/api/metrics"),
        apiRequest<{ applications: any[] }>("/api/applications"),
        apiRequest<{ incidents: any[] }>("/api/incidents?page_size=25"),
        apiRequest<{ approvals: any[] }>("/api/approvals"),
        apiRequest<{ deployments: any[] }>("/api/deployments"),
        apiRequest<{ metrics: any[] }>("/api/monitoring/metrics?limit=40"),
        apiRequest<{ notifications: any[] }>("/api/notifications"),
      ]);
      setMetrics(mRes);
      setApps(aRes.applications || []);
      setIncidents(iRes.incidents || []);
      setApprovals((apRes as any).approval_requests || apRes.approvals || []);
      setDeployments(dRes.deployments || []);
      setTelemetry(tRes.metrics || []);
      setNotifications(nRes.notifications || []);
      setLastSync(new Date().toLocaleTimeString());
    } catch (err: any) {
      setError(err?.message || "Failed to load workspace operational metrics.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData, liveEvents.length]);

  const filteredApps = useMemo(() => {
    if (environment === "all") return apps;
    return apps.filter((a) => (a.environment || "local").toLowerCase().includes(environment));
  }, [apps, environment]);

  const activeIncidents = useMemo(
    () => incidents.filter((i) => !["resolved", "closed", "rolled_back"].includes((i.status || "").toLowerCase())),
    [incidents]
  );

  const pendingApprovals = useMemo(
    () => approvals.filter((a) => (a.status || "").toLowerCase() === "pending"),
    [approvals]
  );

  const telemetrySeries = useMemo(() => {
    const sliceCount = dateRange === "24h" ? 20 : dateRange === "7d" ? 30 : 40;
    return [...telemetry]
      .slice(0, sliceCount)
      .reverse()
      .map((m) => ({
        time: m.recorded_at ? new Date(m.recorded_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "-",
        latency: Number(m.response_time_ms || 0),
        errorRate: Number(((m.error_rate || 0) * 100).toFixed(2)),
        cpu: Number(m.cpu_percent || 0),
      }));
  }, [telemetry, dateRange]);

  const lastIncidentByApp = useMemo(() => {
    const map: Record<string, any> = {};
    incidents.forEach((inc) => {
      const appObj = apps.find(
        (a) => a.id === inc.application_id || a.name === inc.service_name || a.local_project_id === inc.service_name
      );
      if (appObj && !map[appObj.id]) {
        map[appObj.id] = inc;
      }
    });
    return map;
  }, [incidents, apps]);

  const latestTelemetryByApp = useMemo(() => {
    const map: Record<string, any> = {};
    telemetry.forEach((t) => {
      if (t.application_id && !map[t.application_id]) {
        map[t.application_id] = t;
      }
    });
    return map;
  }, [telemetry]);

  if (loading) {
    return (
      <div className="space-y-5">
        <LoadingSkeleton rows={6} />
      </div>
    );
  }

  const ov = metrics?.overview || metrics || {};
  const avgRecovery =
    ov.average_recovery_ms != null
      ? `${ov.average_recovery_ms} ms`
      : ov.average_recovery_time_seconds != null
      ? `${Number(ov.average_recovery_time_seconds).toFixed(1)}s`
      : "Not measured";

  return (
    <div className="space-y-5">
      {/* Operational Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#DFE4E0] dark:border-[#35433D]">
        <div>
          <h1 className="text-[24px] font-semibold tracking-tight text-[#242927] dark:text-[#E9EFEB]">
            {workspace}
          </h1>
          <p className="text-[13px] text-[#68736F] dark:text-[#A4B1AA] mt-0.5">
            Environment: <span className="font-medium text-[#242927] dark:text-[#E9EFEB]">{environment}</span>
            {lastSync && <> · Last synchronized {lastSync}</>}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <label htmlFor="overview-range" className="sr-only">
            Date range
          </label>
          <select
            id="overview-range"
            value={dateRange}
            onChange={(e) => setDateRange(e.target.value)}
            className="sh-input px-2.5 py-1.5 text-[13px]"
          >
            <option value="24h">Last 24 hours</option>
            <option value="7d">Last 7 days</option>
            <option value="30d">Last 30 days</option>
          </select>

          <button
            type="button"
            onClick={() => loadData(true)}
            disabled={refreshing}
            className="sh-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-[13px]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {error && <ErrorBanner message={error} onDismiss={() => setError(null)} />}

      {/* Compact Horizontal Summary Strip with thin vertical separators */}
      <section aria-label="Operational Summary" className="sh-panel px-4 py-3.5">
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-y-3 sm:gap-y-0 sm:divide-x divide-[#DFE4E0] dark:divide-[#35433D]">
          <div className="pr-3 sm:pr-4">
            <div className="text-[12px] text-[#68736F] dark:text-[#A4B1AA]">Services Monitored</div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-[22px] font-semibold font-mono">{ov.registered_applications ?? apps.length}</span>
              <span className="text-[12px] text-[#247653] dark:text-[#65B69D]">
                {ov.healthy_applications ?? apps.filter((a) => a.status === "healthy").length} healthy
              </span>
            </div>
          </div>

          <div className="pl-3 sm:px-4">
            <div className="text-[12px] text-[#68736F] dark:text-[#A4B1AA]">Active Incidents</div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-[22px] font-semibold font-mono">{ov.active_incidents ?? activeIncidents.length}</span>
              <span className="text-[12px] text-[#B64040]">
                {ov.critical_incidents ?? 0} critical
              </span>
            </div>
          </div>

          <div className="pr-3 sm:px-4">
            <div className="text-[12px] text-[#68736F] dark:text-[#A4B1AA]">Pending Reviews</div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-[22px] font-semibold font-mono">{ov.pending_approvals ?? pendingApprovals.length}</span>
              <Link to="/approvals" className="text-[12px] text-[#176B5B] dark:text-[#65B69D] hover:underline whitespace-nowrap">
                Review queue
              </Link>
            </div>
          </div>

          <div className="pl-3 sm:px-4">
            <div className="text-[12px] text-[#68736F] dark:text-[#A4B1AA]">Recovered Services</div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-[22px] font-semibold font-mono">{ov.successful_repairs ?? 0}</span>
              <span className="text-[12px] text-[#68736F] dark:text-[#A4B1AA]">
                {ov.rollback_count ?? 0} rollbacks
              </span>
            </div>
          </div>

          <div className="col-span-2 sm:col-span-1 sm:pl-4 pt-2 sm:pt-0 border-t sm:border-t-0 border-[#DFE4E0] dark:border-[#35433D]">
            <div className="text-[12px] text-[#68736F] dark:text-[#A4B1AA]">Mean Recovery Time</div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-[18px] sm:text-[20px] font-semibold font-mono whitespace-nowrap">{avgRecovery}</span>
              <span className="text-[12px] text-[#68736F] dark:text-[#A4B1AA] whitespace-nowrap">
                {ov.failed_repairs ?? 0} failed
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Main Split: LEFT ~65% (8 cols) | RIGHT ~35% (4 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* LEFT SECTION */}
        <div className="lg:col-span-8 space-y-5">
          {/* Telemetry & Response Trend */}
          <div className="sh-panel p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-[16px] font-semibold">Application Response Time & Error Trend</h2>
                <p className="text-[12px] text-[#68736F] dark:text-[#A4B1AA]">
                  Recorded measurements across monitored services
                </p>
              </div>
              <Link to="/monitoring" className="text-[12px] font-medium text-[#176B5B] dark:text-[#65B69D] hover:underline inline-flex items-center gap-1 whitespace-nowrap shrink-0">
                <span>Live console</span>
                <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            {telemetrySeries.length === 0 ? (
              <EmptyState
                title="No telemetry samples yet"
                description="Start monitoring an application or probe a service to display response latency and error metrics."
                action={
                  <Link to="/monitoring" className="sh-btn-secondary px-3 py-1.5 text-[12px]">
                    Open Live Monitoring
                  </Link>
                }
              />
            ) : (
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={telemetrySeries} margin={{ top: 6, right: 12, left: -12, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#DFE4E0" opacity={0.6} />
                    <XAxis dataKey="time" tick={{ fontSize: 11, fill: "#68736F" }} />
                    <YAxis tick={{ fontSize: 11, fill: "#68736F" }} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "#FFFFFF",
                        borderColor: "#DFE4E0",
                        borderRadius: "6px",
                        fontSize: "12px",
                      }}
                    />
                    <Line
                      type="monotone"
                      dataKey="latency"
                      name="Response (ms)"
                      stroke="#176B5B"
                      strokeWidth={2}
                      dot={false}
                      isAnimationActive={false}
                    />
                    <Line
                      type="monotone"
                      dataKey="errorRate"
                      name="Error Rate (%)"
                      stroke="#B64040"
                      strokeWidth={1.8}
                      dot={false}
                      isAnimationActive={false}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          {/* Active Incidents Table */}
          <div className="sh-panel overflow-hidden">
            <div className="px-4 py-3 border-b border-[#DFE4E0] dark:border-[#35433D] flex items-center justify-between">
              <h2 className="text-[16px] font-semibold">Active Incidents</h2>
              <Link to="/incidents" className="text-[12px] font-medium text-[#176B5B] dark:text-[#65B69D] hover:underline">
                All incidents ({incidents.length})
              </Link>
            </div>
            {activeIncidents.length === 0 ? (
              <div className="p-6 text-center text-[13px] text-[#68736F] dark:text-[#A4B1AA]">
                No active incidents right now. Trigger a controlled scenario or monitor a service to inspect recovery.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-[13px]">
                  <thead className="bg-[#EEF1ED] dark:bg-[#27332E] text-[12px] text-[#68736F] dark:text-[#A4B1AA]">
                    <tr>
                      <th className="px-4 py-2 font-medium">Incident</th>
                      <th className="px-4 py-2 font-medium">Title</th>
                      <th className="px-4 py-2 font-medium">Severity</th>
                      <th className="px-4 py-2 font-medium">Status</th>
                      <th className="px-4 py-2 font-medium">Detected</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EEF1ED] dark:divide-[#27332E]">
                    {activeIncidents.slice(0, 6).map((inc) => {
                      const code = inc.incident_code || inc.incident_key || String(inc.id);
                      return (
                        <tr
                          key={code}
                          onClick={() => navigate(`/incidents/${encodeURIComponent(code)}`)}
                          className="cursor-pointer hover:bg-[#F7F7F3] dark:hover:bg-[#27332E]/60 transition-colors"
                        >
                          <td className="px-4 py-2.5 font-mono text-[12px] font-medium text-[#176B5B] dark:text-[#65B69D]">
                            {code}
                          </td>
                          <td className="px-4 py-2.5 font-medium max-w-xs truncate">
                            {inc.title || inc.classification}
                          </td>
                          <td className="px-4 py-2.5">
                            <StatusBadge status={inc.severity} />
                          </td>
                          <td className="px-4 py-2.5">
                            <StatusBadge status={inc.status} />
                          </td>
                          <td className="px-4 py-2.5 text-[12px] text-[#68736F] dark:text-[#A4B1AA] whitespace-nowrap">
                            {inc.created_at || inc.detected_at
                              ? new Date(inc.created_at || inc.detected_at).toLocaleString()
                              : "-"}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        {/* RIGHT SECTION (~35%) */}
        <div className="lg:col-span-4 space-y-5">
          {/* Items Requiring Attention & Pending Approvals */}
          <div className="sh-panel p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-[16px] font-semibold">Requires Attention</h2>
              <ShieldAlert className="h-4 w-4 text-[#C66A28]" />
            </div>

            {pendingApprovals.length === 0 && activeIncidents.length === 0 ? (
              <p className="text-[13px] text-[#68736F] dark:text-[#A4B1AA]">
                All monitored queues are clear. No pending review signatures.
              </p>
            ) : (
              <div className="space-y-2">
                {pendingApprovals.slice(0, 4).map((ap) => (
                  <div
                    key={ap.id}
                    className="p-3 rounded-[6px] border border-[#DFE4E0] dark:border-[#35433D] bg-[#F7F7F3] dark:bg-[#161D1B] flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="text-[13px] font-medium truncate">
                        {ap.incident_code || `Approval #${String(ap.id).slice(0, 8)}`} · {ap.service_name || "Service"}
                      </div>
                      <div className="text-[12px] text-[#68736F] dark:text-[#A4B1AA] truncate">
                        {ap.candidate?.candidate_code || `Candidate #${String(ap.candidate_id).slice(0, 8)}`} awaiting sign-off
                      </div>
                    </div>
                    <Link
                      to="/approvals"
                      className="sh-btn-primary px-2.5 py-1 text-[12px] shrink-0"
                    >
                      Review
                    </Link>
                  </div>
                ))}
                {activeIncidents.slice(0, 3).map((inc) => {
                  const code = inc.incident_code || inc.incident_key || String(inc.id);
                  return (
                    <Link
                      key={`att-${code}`}
                      to={`/incidents/${encodeURIComponent(code)}`}
                      className="block p-3 rounded-[6px] border border-[#DFE4E0] dark:border-[#35433D] hover:bg-[#EEF1ED]/60 dark:hover:bg-[#27332E]/60"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[12px] font-medium">{code}</span>
                        <StatusBadge status={inc.severity} />
                      </div>
                      <div className="text-[12px] text-[#68736F] dark:text-[#A4B1AA] truncate mt-1">
                        {inc.title || inc.classification}
                      </div>
                    </Link>
                  );
                })}
              </div>
            )}
          </div>

          {/* Latest Recovery Activity */}
          <div className="sh-panel p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-[16px] font-semibold">Recent Deployments & Recovery</h2>
              <Link to="/recovery" className="text-[12px] font-medium text-[#176B5B] dark:text-[#65B69D] hover:underline">
                History
              </Link>
            </div>
            {deployments.length === 0 ? (
              <p className="text-[13px] text-[#68736F] dark:text-[#A4B1AA]">
                No controlled deployments recorded yet.
              </p>
            ) : (
              <div className="divide-y divide-[#EEF1ED] dark:divide-[#27332E]">
                {deployments.slice(0, 4).map((dep) => (
                  <div key={dep.id} className="py-2 flex items-center justify-between gap-2 text-[13px]">
                    <div className="min-w-0">
                      <div className="font-medium truncate">
                        Deploy #{dep.id} · {dep.target_version || "v1"}
                      </div>
                      <div className="text-[12px] text-[#68736F] dark:text-[#A4B1AA]">
                        {dep.started_at ? new Date(dep.started_at).toLocaleString() : "-"}
                      </div>
                    </div>
                    <StatusBadge status={dep.status} />
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Important Notifications */}
          <div className="sh-panel p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <h2 className="text-[16px] font-semibold">Recent Alerts</h2>
              <Link to="/notifications" className="text-[12px] font-medium text-[#176B5B] dark:text-[#65B69D] hover:underline">
                All
              </Link>
            </div>
            {notifications.length === 0 ? (
              <p className="text-[13px] text-[#68736F] dark:text-[#A4B1AA]">No system alerts logged.</p>
            ) : (
              <div className="space-y-2">
                {notifications.slice(0, 3).map((n) => (
                  <div key={n.id} className="text-[12px] flex items-start gap-2">
                    <AlertTriangle className="h-3.5 w-3.5 text-[#C66A28] shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <div className="font-medium truncate">{n.title}</div>
                      <div className="text-[#68736F] dark:text-[#A4B1AA] line-clamp-1">{n.message}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* BOTTOM SECTION — Full-width Service Health Table */}
      <section className="sh-panel overflow-hidden">
        <div className="px-4 py-3 border-b border-[#DFE4E0] dark:border-[#35433D] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Activity className="h-4 w-4 text-[#176B5B] dark:text-[#65B69D]" />
            <h2 className="text-[16px] font-semibold">Service Health Directory</h2>
          </div>
          <Link to="/applications" className="text-[12px] font-medium text-[#176B5B] dark:text-[#65B69D] hover:underline">
            Manage services
          </Link>
        </div>

        {filteredApps.length === 0 ? (
          <div className="p-6 text-center text-[13px] text-[#68736F] dark:text-[#A4B1AA]">
            No registered services match the selected environment filter.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[13px]">
              <thead className="bg-[#EEF1ED] dark:bg-[#27332E] text-[12px] text-[#68736F] dark:text-[#A4B1AA]">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Service</th>
                  <th className="px-4 py-2.5 font-medium">Environment</th>
                  <th className="px-4 py-2.5 font-medium">Status</th>
                  <th className="px-4 py-2.5 font-medium">Availability</th>
                  <th className="px-4 py-2.5 font-medium">Response Time</th>
                  <th className="px-4 py-2.5 font-medium">Last Incident</th>
                  <th className="px-4 py-2.5 font-medium">Current Version</th>
                  <th className="px-4 py-2.5 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF1ED] dark:divide-[#27332E]">
                {filteredApps.map((app) => {
                  const latest = latestTelemetryByApp[app.id];
                  const lastInc = lastIncidentByApp[app.id];
                  return (
                    <tr key={app.id} className="hover:bg-[#F7F7F3] dark:hover:bg-[#27332E]/50">
                      <td className="px-4 py-2.5">
                        <div className="font-medium">{app.name}</div>
                        <div className="text-[11px] text-[#68736F] dark:text-[#A4B1AA]">
                          {app.language} · {app.framework}
                        </div>
                      </td>
                      <td className="px-4 py-2.5 font-mono text-[12px]">{app.environment || "local"}</td>
                      <td className="px-4 py-2.5">
                        <StatusBadge status={app.status} />
                      </td>
                      <td className="px-4 py-2.5 font-mono text-[12px]">
                        {latest ? `${Math.max(0, 100 - Number(latest.error_rate || 0) * 100).toFixed(1)}%` : "Not measured"}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-[12px]">
                        {latest ? `${Number(latest.response_time_ms || 0).toFixed(1)} ms` : "-"}
                      </td>
                      <td className="px-4 py-2.5 text-[12px]">
                        {lastInc ? (
                          <Link
                            to={`/incidents/${encodeURIComponent(lastInc.incident_code || lastInc.incident_key)}`}
                            className="font-mono text-[#176B5B] dark:text-[#65B69D] hover:underline"
                          >
                            {lastInc.incident_code || lastInc.incident_key}
                          </Link>
                        ) : (
                          <span className="text-[#68736F] dark:text-[#A4B1AA]">None</span>
                        )}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-[12px]">{app.current_version || "1.0.0"}</td>
                      <td className="px-4 py-2.5 text-right whitespace-nowrap space-x-2">
                        <Link
                          to={`/applications?app=${encodeURIComponent(app.id)}`}
                          className="sh-btn-secondary px-2.5 py-1 text-[12px]"
                        >
                          Workspace
                        </Link>
                        <Link
                          to={`/monitoring?app=${encodeURIComponent(app.id)}`}
                          className="sh-btn-secondary px-2.5 py-1 text-[12px]"
                        >
                          Monitor
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
