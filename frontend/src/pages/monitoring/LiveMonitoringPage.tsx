import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  Activity,
  Download,
  Pause,
  Play,
  RefreshCw,
  Search,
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
import {
  CopyButton,
  EmptyState,
  ErrorBanner,
  LoadingSkeleton,
  StatusBadge,
  useToast,
} from "../../components/ui/Primitives";

export const LiveMonitoringPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const { notify } = useToast();

  const [apps, setApps] = useState<any[]>([]);
  const [selectedApp, setSelectedApp] = useState<string>(searchParams.get("app") || "");
  const [metrics, setMetrics] = useState<any[]>([]);
  const [logs, setLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Controls
  const [liveMode, setLiveMode] = useState(true);
  const [intervalSec, setIntervalSec] = useState(5);
  const [sampleLimit, setSampleLimit] = useState(40);
  const [logPaused, setLogPaused] = useState(false);
  const [logQuery, setLogQuery] = useState("");
  const [logLevel, setLogLevel] = useState("all");

  const fetchAll = useCallback(async () => {
    setError(null);
    try {
      const appRes = await apiRequest<{ applications: any[] }>("/api/applications");
      const list = appRes.applications || [];
      setApps(list);
      const target = selectedApp || list[0]?.id || "";
      if (target && !selectedApp) setSelectedApp(target);

      const [mRes, lRes] = await Promise.all([
        apiRequest<{ metrics: any[] }>(
          `/api/monitoring/metrics?${target ? `application_id=${encodeURIComponent(target)}&` : ""}limit=${sampleLimit}`
        ),
        logPaused
          ? Promise.resolve(null)
          : apiRequest<{ logs: any[] }>("/api/monitoring/logs?component=all&limit=150"),
      ]);
      setMetrics((mRes.metrics || []).slice().reverse());
      if (lRes) setLogs(lRes.logs || []);
    } catch (err: any) {
      setError(err?.message || "Failed to load monitoring telemetry.");
    } finally {
      setLoading(false);
    }
  }, [selectedApp, sampleLimit, logPaused]);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  useEffect(() => {
    if (!liveMode) return;
    const id = setInterval(fetchAll, intervalSec * 1000);
    return () => clearInterval(id);
  }, [liveMode, intervalSec, fetchAll]);

  const probeNow = async () => {
    if (!selectedApp) return;
    try {
      await apiRequest(`/api/monitoring/probe/${selectedApp}`, { method: "POST" });
      notify("Recorded real-time health probe.", "success");
      fetchAll();
    } catch (err: any) {
      notify(err?.message || "Probe failed.", "error");
    }
  };

  const chartData = useMemo(
    () =>
      metrics.map((m) => ({
        time: m.recorded_at ? new Date(m.recorded_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }) : "-",
        cpu: Number(m.cpu_percent || 0),
        memory: Number(m.memory_percent || 0),
        latency: Number(m.response_time_ms || 0),
        requests: Number(m.request_count || 0),
        exceptions: Number(m.exception_count || 0),
        errorRate: Number((Number(m.error_rate || 0) * 100).toFixed(2)),
        availability: Math.max(0, Number((100 - Number(m.error_rate || 0) * 100).toFixed(2))),
      })),
    [metrics]
  );

  const filteredLogs = useMemo(() => {
    const q = logQuery.trim().toLowerCase();
    return logs.filter((entry) => {
      const level = (entry.level || entry.severity || "INFO").toUpperCase();
      const msg = String(entry.message || entry.event || JSON.stringify(entry));
      const matchLvl = logLevel === "all" || level === logLevel;
      const matchQ = !q || msg.toLowerCase().includes(q) || String(entry.component || "").toLowerCase().includes(q);
      return matchLvl && matchQ;
    });
  }, [logs, logQuery, logLevel]);

  const exportLogs = () => {
    const blob = new Blob([JSON.stringify(filteredLogs, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `secureheal-logs-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const latest = metrics[metrics.length - 1];

  if (loading) return <LoadingSkeleton rows={6} />;

  return (
    <div className="space-y-5">
      {/* Observability Console Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#DFE4E0] dark:border-[#35433D]">
        <div>
          <h1 className="text-[24px] font-semibold tracking-tight">Live Monitoring Console</h1>
          <p className="text-[13px] text-[#68736F] dark:text-[#A4B1AA] mt-0.5">
            Real-time service utilization, response latency, error throughput, and structured runtime logs.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Select service"
            value={selectedApp}
            onChange={(e) => setSelectedApp(e.target.value)}
            className="sh-input px-2.5 py-1.5 text-[13px]"
          >
            {apps.map((a) => (
              <option key={a.id} value={a.id}>{a.name}</option>
            ))}
          </select>

          <select
            aria-label="Sample window"
            value={sampleLimit}
            onChange={(e) => setSampleLimit(Number(e.target.value))}
            className="sh-input px-2.5 py-1.5 text-[13px]"
          >
            <option value={20}>Last 20 samples</option>
            <option value={40}>Last 40 samples</option>
            <option value={100}>Last 100 samples</option>
          </select>

          <select
            aria-label="Refresh interval"
            value={intervalSec}
            onChange={(e) => setIntervalSec(Number(e.target.value))}
            className="sh-input px-2.5 py-1.5 text-[13px]"
          >
            <option value={3}>Every 3s</option>
            <option value={5}>Every 5s</option>
            <option value={15}>Every 15s</option>
          </select>

          <button
            type="button"
            onClick={() => setLiveMode((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] text-[13px] font-medium border ${
              liveMode
                ? "border-[#247653]/40 bg-[#247653]/10 text-[#247653] dark:text-[#65B69D]"
                : "sh-btn-secondary"
            }`}
          >
            {liveMode ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            <span>{liveMode ? "Live" : "Paused"}</span>
          </button>

          <button
            type="button"
            onClick={probeNow}
            className="sh-btn-primary inline-flex items-center gap-1.5 px-3 py-1.5 text-[13px]"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Probe Now
          </button>
        </div>
      </div>

      {error && <ErrorBanner message={error} onDismiss={() => setError(null)} />}

      {/* Current Probe Telemetry Strip */}
      {latest && (
        <div className="sh-panel px-4 py-3 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 divide-y sm:divide-y-0 sm:divide-x divide-[#DFE4E0] dark:divide-[#35433D]">
          <div className="py-1 sm:pr-3">
            <div className="text-[11px] text-[#68736F] dark:text-[#A4B1AA]">Availability</div>
            <div className="mt-1"><StatusBadge status={latest.status} /></div>
          </div>
          <div className="py-1 sm:px-3">
            <div className="text-[11px] text-[#68736F] dark:text-[#A4B1AA]">CPU Utilization</div>
            <div className="text-[18px] font-semibold font-mono mt-0.5">{latest.cpu_percent}%</div>
          </div>
          <div className="py-1 sm:px-3">
            <div className="text-[11px] text-[#68736F] dark:text-[#A4B1AA]">Memory Usage</div>
            <div className="text-[18px] font-semibold font-mono mt-0.5">{latest.memory_percent}% ({latest.memory_mb} MB)</div>
          </div>
          <div className="py-1 sm:px-3">
            <div className="text-[11px] text-[#68736F] dark:text-[#A4B1AA]">API Latency</div>
            <div className="text-[18px] font-semibold font-mono mt-0.5">{latest.response_time_ms} ms</div>
          </div>
          <div className="py-1 sm:px-3">
            <div className="text-[11px] text-[#68736F] dark:text-[#A4B1AA]">Requests / Exceptions</div>
            <div className="text-[18px] font-semibold font-mono mt-0.5">{latest.request_count} / {latest.exception_count}</div>
          </div>
          <div className="py-1 sm:pl-3">
            <div className="text-[11px] text-[#68736F] dark:text-[#A4B1AA]">Error Rate</div>
            <div className="text-[18px] font-semibold font-mono mt-0.5">{(Number(latest.error_rate || 0) * 100).toFixed(2)}%</div>
          </div>
        </div>
      )}

      {/* Synchronized Telemetry Charts */}
      {chartData.length === 0 ? (
        <EmptyState
          title="No recorded telemetry samples"
          description="Select an application and click Probe Now to collect CPU, memory, latency, and throughput measurements."
          action={
            <button type="button" onClick={probeNow} className="sh-btn-primary px-3 py-1.5 text-[13px]">
              Collect Sample
            </button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="sh-panel p-4 h-64">
            <h2 className="text-[14px] font-semibold mb-2">CPU & Memory Utilization (%)</h2>
            <ResponsiveContainer width="100%" height="88%">
              <LineChart data={chartData} syncId="sh-telemetry">
                <CartesianGrid strokeDasharray="3 3" stroke="#DFE4E0" opacity={0.5} />
                <XAxis dataKey="time" tick={{ fontSize: 11, fill: "#68736F" }} />
                <YAxis tick={{ fontSize: 11, fill: "#68736F" }} />
                <Tooltip />
                <Line type="monotone" dataKey="cpu" name="CPU %" stroke="#38678A" strokeWidth={2} dot={false} isAnimationActive={false} />
                <Line type="monotone" dataKey="memory" name="RAM %" stroke="#176B5B" strokeWidth={2} dot={false} isAnimationActive={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>

          <div className="sh-panel p-4 h-64">
            <h2 className="text-[14px] font-semibold mb-2">API Latency (ms) & Error Rate (%)</h2>
            <ResponsiveContainer width="100%" height="88%">
              <LineChart data={chartData} syncId="sh-telemetry">
                <CartesianGrid strokeDasharray="3 3" stroke="#DFE4E0" opacity={0.5} />
                <XAxis dataKey="time" tick={{ fontSize: 11, fill: "#68736F" }} />
                <YAxis tick={{ fontSize: 11, fill: "#68736F" }} />
                <Tooltip />
                <Line type="monotone" dataKey="latency" name="Latency (ms)" stroke="#C66A28" strokeWidth={2} dot={false} isAnimationActive={false} />
                <Line type="monotone" dataKey="errorRate" name="Error (%)" stroke="#B64040" strokeWidth={2} dot={false} isAnimationActive={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>

          <div className="sh-panel p-4 h-64">
            <h2 className="text-[14px] font-semibold mb-2">Request Throughput & Exceptions</h2>
            <ResponsiveContainer width="100%" height="88%">
              <LineChart data={chartData} syncId="sh-telemetry">
                <CartesianGrid strokeDasharray="3 3" stroke="#DFE4E0" opacity={0.5} />
                <XAxis dataKey="time" tick={{ fontSize: 11, fill: "#68736F" }} />
                <YAxis tick={{ fontSize: 11, fill: "#68736F" }} />
                <Tooltip />
                <Line type="monotone" dataKey="requests" name="Requests" stroke="#176B5B" strokeWidth={2} dot={false} isAnimationActive={false} />
                <Line type="monotone" dataKey="exceptions" name="Exceptions" stroke="#B64040" strokeWidth={2} dot={false} isAnimationActive={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>

          <div className="sh-panel p-4 h-64">
            <h2 className="text-[14px] font-semibold mb-2">Application Availability (%)</h2>
            <ResponsiveContainer width="100%" height="88%">
              <LineChart data={chartData} syncId="sh-telemetry">
                <CartesianGrid strokeDasharray="3 3" stroke="#DFE4E0" opacity={0.5} />
                <XAxis dataKey="time" tick={{ fontSize: 11, fill: "#68736F" }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: "#68736F" }} />
                <Tooltip />
                <Line type="monotone" dataKey="availability" name="Availability %" stroke="#247653" strokeWidth={2} dot={false} isAnimationActive={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* Structured Log Viewer (#202925 code/log surface) */}
      <section className="sh-panel overflow-hidden">
        <div className="px-4 py-3 border-b border-[#DFE4E0] dark:border-[#35433D] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Activity className="h-4 w-4 text-[#176B5B] dark:text-[#65B69D]" />
            <h2 className="text-[15px] font-semibold">Structured Log Viewer</h2>
            <span className="text-[12px] text-[#68736F] dark:text-[#A4B1AA]">
              ({filteredLogs.length} entries)
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="h-3.5 w-3.5 text-[#68736F] absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                value={logQuery}
                onChange={(e) => setLogQuery(e.target.value)}
                placeholder="Filter logs..."
                className="sh-input pl-8 pr-3 py-1 text-[12px] w-48"
              />
            </div>

            <select
              aria-label="Filter log severity"
              value={logLevel}
              onChange={(e) => setLogLevel(e.target.value)}
              className="sh-input px-2 py-1 text-[12px]"
            >
              <option value="all">All Severities</option>
              <option value="INFO">INFO</option>
              <option value="WARNING">WARNING</option>
              <option value="ERROR">ERROR</option>
            </select>

            <button
              type="button"
              onClick={() => setLogPaused((v) => !v)}
              className="sh-btn-secondary px-2.5 py-1 text-[12px]"
            >
              {logPaused ? "Resume Stream" : "Pause Stream"}
            </button>

            <CopyButton
              text={filteredLogs.map((l) => `${l.timestamp || ""} [${l.level || "INFO"}] ${l.component || ""} ${l.message || ""}`).join("\n")}
              label="Copy Logs"
            />

            <button
              type="button"
              onClick={exportLogs}
              className="sh-btn-secondary inline-flex items-center gap-1 px-2.5 py-1 text-[12px]"
            >
              <Download className="h-3.5 w-3.5" /> Export
            </button>
          </div>
        </div>

        <div className="bg-[#202925] text-[#E9EFEB] font-mono text-[12px] max-h-80 overflow-y-auto divide-y divide-[#27332E]">
          {filteredLogs.length === 0 ? (
            <div className="p-6 text-center text-[#A4B1AA]">No runtime log entries match the current filter.</div>
          ) : (
            filteredLogs.map((entry, idx) => {
              const lvl = String(entry.level || entry.severity || "INFO").toUpperCase();
              const lvlCls =
                lvl === "ERROR" || lvl === "CRITICAL"
                  ? "text-[#E47979]"
                  : lvl === "WARNING"
                  ? "text-[#E59862]"
                  : "text-[#65B69D]";
              return (
                <div key={idx} className="px-4 py-1.5 flex items-start gap-3 hover:bg-[#27332E]/60">
                  <span className="text-[#A4B1AA] shrink-0 w-36 truncate">
                    {entry.timestamp ? String(entry.timestamp).slice(11, 23) : "--:--:--"}
                  </span>
                  <span className={`font-semibold shrink-0 w-16 ${lvlCls}`}>{lvl}</span>
                  <span className="text-[#7BB0D8] shrink-0 w-28 truncate">{entry.component || "runtime"}</span>
                  <span className="break-all text-[#E9EFEB]">
                    {entry.message || entry.event || JSON.stringify(entry)}
                  </span>
                </div>
              );
            })
          )}
        </div>
      </section>
    </div>
  );
};
