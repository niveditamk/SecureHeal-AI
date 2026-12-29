import React, { useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import { apiRequest } from "../../api/client";
import { EmptyState, ErrorBanner, LoadingSkeleton, StatusBadge } from "../../components/ui/Primitives";

export const DigitalTwinPage: React.FC = () => {
  const [data, setData] = useState<any>({ docker_available: false, twins: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setError(null);
    try {
      const res = await apiRequest("/api/digital-twins");
      setData(res);
    } catch (e: any) {
      setError(e?.message || "Failed to load digital twin status.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  if (loading) return <LoadingSkeleton rows={5} />;

  const twins = data.twins || [];

  const renderDelta = (base: number | null | undefined, rep: number | null | undefined, unit: string) => {
    if (base == null || rep == null) return "Not measured";
    const diff = Number(rep) - Number(base);
    const sign = diff > 0 ? "+" : "";
    return `${sign}${diff.toFixed(1)}${unit}`;
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#DFE4E0] dark:border-[#35433D]">
        <div>
          <h1 className="text-[24px] font-semibold tracking-tight">Digital Twin Comparison</h1>
          <p className="text-[13px] text-[#68736F] dark:text-[#A4B1AA] mt-0.5">
            Side-by-side behavioral comparison between original service snapshots and isolated candidate replicas.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <StatusBadge
            status={
              data.docker_available
                ? "Docker Container Sandbox Ready"
                : "Isolated Test Replica Mode (Docker Unavailable)"
            }
          />
          <button
            type="button"
            onClick={load}
            className="sh-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-[12px]"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Refresh
          </button>
        </div>
      </div>

      {error && <ErrorBanner message={error} onDismiss={() => setError(null)} />}

      {twins.length === 0 ? (
        <EmptyState
          title="No isolated replicas created yet"
          description="Trigger verification on a repair candidate to spin up an isolated test replica and compare baseline vs repaired telemetry."
        />
      ) : (
        <div className="space-y-5">
          {twins.map((t: any) => (
            <section key={t.id} className="sh-panel overflow-hidden">
              <div className="px-4 py-3 border-b border-[#DFE4E0] dark:border-[#35433D] flex flex-wrap items-center justify-between gap-2 bg-[#EEF1ED]/50 dark:bg-[#27332E]/50">
                <div className="flex items-center gap-2.5">
                  <span className="font-mono text-[14px] font-semibold">{t.twin_code}</span>
                  <StatusBadge status={t.isolation_mode} />
                  <StatusBadge status={t.status} />
                </div>
                <div className="text-[12px] text-[#68736F] dark:text-[#A4B1AA]">
                  Sync: <strong className="text-[#242927] dark:text-[#E9EFEB]">{t.sync_status}</strong>
                </div>
              </div>

              {/* Aligned LEFT Original vs RIGHT Replica Matrix */}
              <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-[#DFE4E0] dark:divide-[#35433D] text-[13px]">
                <div className="p-4 space-y-2.5">
                  <div className="text-[12px] font-semibold uppercase tracking-wide text-[#68736F] dark:text-[#A4B1AA]">
                    Original Application
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#68736F] dark:text-[#A4B1AA]">Version</span>
                    <span className="font-mono">v{t.base_version || "1.0.0"}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#68736F] dark:text-[#A4B1AA]">CPU Utilization</span>
                    <span className="font-mono">{t.cpu_baseline != null ? `${t.cpu_baseline}%` : "Not measured"}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#68736F] dark:text-[#A4B1AA]">Memory Usage</span>
                    <span className="font-mono">{t.memory_baseline_mb != null ? `${t.memory_baseline_mb} MB` : "Not measured"}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#68736F] dark:text-[#A4B1AA]">Response Latency</span>
                    <span className="font-mono">{t.latency_baseline_ms != null ? `${t.latency_baseline_ms} ms` : "Not measured"}</span>
                  </div>
                </div>

                <div className="p-4 space-y-2.5">
                  <div className="text-[12px] font-semibold uppercase tracking-wide text-[#176B5B] dark:text-[#65B69D]">
                    Isolated Test Replica
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#68736F] dark:text-[#A4B1AA]">Candidate Version</span>
                    <span className="font-mono">v{t.candidate_version || "1.0.1-cand"}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#68736F] dark:text-[#A4B1AA]">CPU Utilization</span>
                    <span className="font-mono">{t.cpu_repaired != null ? `${t.cpu_repaired}%` : "Not measured"}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#68736F] dark:text-[#A4B1AA]">Memory Usage</span>
                    <span className="font-mono">{t.memory_repaired_mb != null ? `${t.memory_repaired_mb} MB` : "Not measured"}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#68736F] dark:text-[#A4B1AA]">Response Latency</span>
                    <span className="font-mono">{t.latency_repaired_ms != null ? `${t.latency_repaired_ms} ms` : "Not measured"}</span>
                  </div>
                </div>

                <div className="p-4 space-y-2.5 bg-[#F7F7F3] dark:bg-[#161D1B]">
                  <div className="text-[12px] font-semibold uppercase tracking-wide text-[#68736F] dark:text-[#A4B1AA]">
                    Observed Delta & Lifecycle
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#68736F] dark:text-[#A4B1AA]">CPU Change</span>
                    <span className="font-mono">{renderDelta(t.cpu_baseline, t.cpu_repaired, "%")}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#68736F] dark:text-[#A4B1AA]">Memory Change</span>
                    <span className="font-mono">{renderDelta(t.memory_baseline_mb, t.memory_repaired_mb, " MB")}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#68736F] dark:text-[#A4B1AA]">Latency Change</span>
                    <span className="font-mono">{renderDelta(t.latency_baseline_ms, t.latency_repaired_ms, " ms")}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#68736F] dark:text-[#A4B1AA]">Workspace Cleanup</span>
                    <span className="font-mono">{t.status === "cleaned_up" ? "Cleaned" : t.status}</span>
                  </div>
                </div>
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
};
