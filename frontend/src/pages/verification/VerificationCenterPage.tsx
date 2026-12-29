import React, { useCallback, useEffect, useState } from "react";
import { ChevronDown, ChevronRight, Play } from "lucide-react";
import { apiRequest } from "../../api/client";
import {
  EmptyState,
  ErrorBanner,
  LoadingSkeleton,
  StatusBadge,
  useToast,
} from "../../components/ui/Primitives";

export const VerificationCenterPage: React.FC = () => {
  const { notify } = useToast();
  const [results, setResults] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [runningId, setRunningId] = useState<string | null>(null);
  const [expandedLogs, setExpandedLogs] = useState<Record<number, boolean>>({});
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const res = await apiRequest<{ results: any[] }>("/api/verification");
      setResults(res.results || []);
    } catch (e: any) {
      setError(e?.message || "Failed to load verification reports.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const rerun = async (candId: string) => {
    setRunningId(candId);
    try {
      await apiRequest(`/api/verification/${candId}/run`, { method: "POST" });
      notify("Independent verification checks completed.", "success");
      load();
    } catch (e: any) {
      notify(e?.message || "Verification execution failed.", "error");
    } finally {
      setRunningId(null);
    }
  };

  if (loading) return <LoadingSkeleton rows={5} />;

  const totalRuns = results.length;
  const passedRuns = results.filter((r) => (r.status || "").toLowerCase() === "passed").length;
  const failedRuns = results.filter((r) => ["failed", "error"].includes((r.status || "").toLowerCase())).length;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#DFE4E0] dark:border-[#35433D]">
        <div>
          <h1 className="text-[24px] font-semibold tracking-tight">Verification Center</h1>
          <p className="text-[13px] text-[#68736F] dark:text-[#A4B1AA] mt-0.5">
            Independent build, unit, regression, startup, health, and policy checks inside isolated replicas.
          </p>
        </div>

        <div className="flex items-center gap-4 text-[13px]">
          <span>Runs: <strong className="font-mono">{totalRuns}</strong></span>
          <span className="text-[#247653] dark:text-[#65B69D]">Passed: <strong className="font-mono">{passedRuns}</strong></span>
          <span className="text-[#B64040]">Failed: <strong className="font-mono">{failedRuns}</strong></span>
        </div>
      </div>

      {error && <ErrorBanner message={error} onDismiss={() => setError(null)} />}

      {results.length === 0 ? (
        <EmptyState
          title="No independent verification reports"
          description="Run an incident investigation workflow or trigger re-verification on a repair candidate to inspect test evidence."
        />
      ) : (
        <div className="space-y-4">
          {results.map((v) => {
            const checks = [
              { name: "Syntax validation", ok: v.syntax_pass },
              { name: "Build validation", ok: v.build_pass },
              { name: "Functional tests", ok: v.functional_pass },
              { name: "Regression tests", ok: v.regression_pass },
              { name: "Security checks", ok: v.security_pass },
              { name: "Defensive policy", ok: v.policy_pass },
              { name: "Startup probe", ok: v.startup_pass },
              { name: "Health check", ok: v.health_pass },
              { name: "API contract", ok: v.api_contract_pass },
            ];
            const totalTests = Number(v.total_tests || 0);
            const passedTests = Number(v.passed_tests || 0);
            const passPct = totalTests > 0 ? Math.round((passedTests / totalTests) * 100) : 0;
            const logOpen = expandedLogs[v.id] ?? v.status !== "passed";

            return (
              <section key={v.id} className="sh-panel p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <StatusBadge status={v.status} />
                    <span className="font-mono text-[13px] font-semibold">
                      {passedTests} / {totalTests} tests passed ({passPct}%)
                    </span>
                    <span className="text-[12px] font-mono text-[#68736F] dark:text-[#A4B1AA]">
                      Exit {v.exit_status} · {v.duration_ms} ms · {v.environment_version}
                    </span>
                  </div>

                  <button
                    type="button"
                    disabled={runningId === v.candidate_id}
                    onClick={() => rerun(v.candidate_id)}
                    className="sh-btn-primary inline-flex items-center gap-1.5 px-3 py-1.5 text-[12px]"
                  >
                    <Play className="h-3.5 w-3.5" />
                    <span>{runningId === v.candidate_id ? "Verifying..." : "Re-run Verification"}</span>
                  </button>
                </div>

                {/* Progress bar */}
                <div className="h-1.5 w-full rounded bg-[#EEF1ED] dark:bg-[#27332E] overflow-hidden">
                  <div
                    className={`h-full transition-all ${v.status === "passed" ? "bg-[#247653]" : "bg-[#B64040]"}`}
                    style={{ width: `${passPct}%` }}
                  />
                </div>

                {/* Grouped Validation Check Matrix */}
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-9 gap-2">
                  {checks.map((c) => (
                    <div
                      key={c.name}
                      className={`px-2.5 py-2 rounded-[6px] border text-[11px] ${
                        c.ok
                          ? "border-[#247653]/30 bg-[#247653]/5 text-[#247653] dark:text-[#65B69D]"
                          : "border-[#B64040]/30 bg-[#B64040]/5 text-[#B64040]"
                      }`}
                    >
                      <div className="font-medium truncate">{c.name}</div>
                      <div className="font-mono font-semibold mt-0.5">{c.ok ? "PASS" : "FAIL"}</div>
                    </div>
                  ))}
                </div>

                {v.sanitized_output && (
                  <div>
                    <button
                      type="button"
                      onClick={() => setExpandedLogs((p) => ({ ...p, [v.id]: !logOpen }))}
                      className="inline-flex items-center gap-1 text-[12px] font-medium text-[#68736F] hover:text-[#242927] dark:hover:text-[#E9EFEB]"
                    >
                      {logOpen ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
                      <span>Execution Logs</span>
                    </button>
                    {logOpen && (
                      <pre className="mt-2 p-3 rounded-[6px] bg-[#202925] text-[#E9EFEB] font-mono text-[12px] max-h-56 overflow-y-auto whitespace-pre-wrap">
                        {v.sanitized_output}
                      </pre>
                    )}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
};
