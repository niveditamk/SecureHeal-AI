import React, { useEffect, useState } from "react";
import { Download, Play } from "lucide-react";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { apiRequest } from "../../api/client";
import { ErrorBanner, LoadingSkeleton, useToast } from "../../components/ui/Primitives";

export const ResearchAnalyticsPage: React.FC = () => {
  const { notify } = useToast();
  const [scenarios, setScenarios] = useState<any[]>([]);
  const [results, setResults] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiRequest<{ scenarios: any[] }>("/api/experiments/scenarios")
      .then((d) => setScenarios(d.scenarios || []))
      .catch((e: any) => setError(e?.message || "Failed to load experiment scenarios."))
      .finally(() => setLoading(false));
  }, []);

  const runExperiments = async () => {
    setRunning(true);
    setError(null);
    try {
      const res = await apiRequest("/api/experiments/run", {
        method: "POST",
        body: JSON.stringify({ repetitions: 1 }),
      });
      setResults(res);
      notify("20-scenario experimental benchmark completed.", "success");
    } catch (e: any) {
      setError(e?.message || "Failed to execute experimental suite.");
    } finally {
      setRunning(false);
    }
  };

  const exportFile = async (fmt: "csv" | "json") => {
    try {
      const token = localStorage.getItem("secureheal_token");
      const resp = await fetch(`/api/experiments/export?fmt=${fmt}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      const text = await resp.text();
      const blob = new Blob([text], { type: fmt === "csv" ? "text/csv" : "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `secureheal_experiments.${fmt}`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (e: any) {
      notify(e?.message || "Export failed.", "error");
    }
  };

  const chartData = results
    ? Object.entries(results.baselines || {}).map(([key, b]: [string, any]) => ({
        baseline: key,
        precision: b.metrics?.detection_precision?.mean ?? 0,
        verifiedRate: b.metrics?.verified_repair_success_rate?.mean ?? 0,
        regressionPrev: b.metrics?.regression_prevention_rate?.mean ?? 0,
      }))
    : [];

  if (loading) return <LoadingSkeleton rows={5} />;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#DFE4E0] dark:border-[#35433D]">
        <div>
          <h1 className="text-[24px] font-semibold tracking-tight">Research & Experimental Analytics</h1>
          <p className="text-[13px] text-[#68736F] dark:text-[#A4B1AA] mt-0.5">
            20 reproducible synthetic software failure scenarios comparing manual, single-LLM, unverified multi-agent, and SecureHeal baselines.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={running}
            onClick={runExperiments}
            className="sh-btn-primary inline-flex items-center gap-1.5 px-3.5 py-2 text-[13px]"
          >
            <Play className="h-3.5 w-3.5" />
            <span>{running ? "Executing Suite..." : "Run Benchmark Suite"}</span>
          </button>
          <button
            type="button"
            onClick={() => exportFile("csv")}
            className="sh-btn-secondary inline-flex items-center gap-1.5 px-3 py-2 text-[12px]"
          >
            <Download className="h-3.5 w-3.5" /> Export CSV
          </button>
          <button
            type="button"
            onClick={() => exportFile("json")}
            className="sh-btn-secondary inline-flex items-center gap-1.5 px-3 py-2 text-[12px]"
          >
            <Download className="h-3.5 w-3.5" /> Export JSON
          </button>
        </div>
      </div>

      {error && <ErrorBanner message={error} onDismiss={() => setError(null)} />}

      {results ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-6 sh-panel p-4 h-80">
            <h2 className="text-[15px] font-semibold mb-2">Observed Baseline Comparison</h2>
            <ResponsiveContainer width="100%" height="88%">
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#DFE4E0" opacity={0.5} />
                <XAxis dataKey="baseline" tick={{ fontSize: 11, fill: "#68736F" }} />
                <YAxis domain={[0, 1]} tick={{ fontSize: 11, fill: "#68736F" }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: "12px" }} />
                <Bar dataKey="precision" fill="#38678A" name="Detection Precision" radius={[3, 3, 0, 0]} isAnimationActive={false} />
                <Bar dataKey="verifiedRate" fill="#176B5B" name="Verified Repair Rate" radius={[3, 3, 0, 0]} isAnimationActive={false} />
                <Bar dataKey="regressionPrev" fill="#247653" name="Regression Prevention" radius={[3, 3, 0, 0]} isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="lg:col-span-6 sh-panel p-4 h-80 overflow-y-auto">
            <h2 className="text-[15px] font-semibold mb-2">Proposed System Measured Metrics (20)</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[12px]">
              {Object.entries(results.baselines?.proposed?.metrics || {}).map(([k, v]: [string, any]) => (
                <div
                  key={k}
                  className="px-3 py-2 rounded-[6px] bg-[#F7F7F3] dark:bg-[#161D1B] border border-[#DFE4E0] dark:border-[#35433D] flex items-center justify-between gap-2"
                >
                  <span className="truncate text-[#68736F] dark:text-[#A4B1AA]">{k}</span>
                  <span className="font-mono font-semibold shrink-0">
                    {v?.mean != null ? `${v.mean}${v.std != null ? ` ± ${v.std}` : ""}` : "Not Measured"}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <div className="sh-panel p-4 text-[13px] text-[#68736F] dark:text-[#A4B1AA]">
          No benchmark run executed in this view yet. Click <strong className="text-[#242927] dark:text-[#E9EFEB]">Run Benchmark Suite</strong> to measure real outcomes across all 20 scenarios and 4 baselines. Unmeasured metrics will be labeled <span className="font-mono">Not Measured</span>.
        </div>
      )}

      {/* 20 Synthetic Scenarios Dataset Table */}
      <section className="sh-panel overflow-hidden">
        <div className="px-4 py-3 border-b border-[#DFE4E0] dark:border-[#35433D]">
          <h2 className="text-[16px] font-semibold">Experimental Scenario Dataset ({scenarios.length})</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-[13px]">
            <thead className="bg-[#EEF1ED] dark:bg-[#27332E] text-[12px] text-[#68736F] dark:text-[#A4B1AA]">
              <tr>
                <th className="px-4 py-2.5 font-medium">Scenario ID</th>
                <th className="px-4 py-2.5 font-medium">Scenario</th>
                <th className="px-4 py-2.5 font-medium">Expected Root Cause</th>
                <th className="px-4 py-2.5 font-medium">Expected Recovery</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEF1ED] dark:divide-[#27332E]">
              {scenarios.map((s) => (
                <tr key={s.scenario_id} className="hover:bg-[#F7F7F3] dark:hover:bg-[#27332E]/50">
                  <td className="px-4 py-2.5 font-mono text-[12px] font-semibold">{s.scenario_id}</td>
                  <td className="px-4 py-2.5 font-medium">{s.name}</td>
                  <td className="px-4 py-2.5 text-[12px] text-[#68736F] dark:text-[#A4B1AA]">{s.expected_root_cause}</td>
                  <td className="px-4 py-2.5 font-mono text-[12px]">{s.expected_recovery}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
