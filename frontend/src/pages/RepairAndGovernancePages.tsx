import React, { useEffect, useState } from "react";
import { DiffEditor } from "@monaco-editor/react";
import { CheckCircle2, Cpu, GitCompare, Rocket, RotateCcw, ShieldCheck, Wrench, XCircle } from "lucide-react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { apiRequest } from "../api/client";
import { useAuth } from "../context/AuthContext";
import { EmptyState, ErrorBanner, LoadingSkeleton, StatusBadge } from "../components/UiPrimitives";

export const RepairCenterPage: React.FC = () => {
  const { darkMode } = useAuth();
  const [candidates, setCandidates] = useState<any[]>([]);
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    apiRequest("/api/candidates")
      .then((d) => setCandidates(d.candidates || []))
      .catch((e: any) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingSkeleton />;

  const selected = candidates[selectedIdx];

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-semibold flex items-center gap-2"><Wrench className="h-5 w-5 text-teal-600" /> Repair Center</h1>
      {error && <ErrorBanner message={error} onDismiss={() => setError("")} />}

      {candidates.length === 0 ? (
        <EmptyState title="No repair candidates generated" description="Run a multi-agent workflow from Incident Center to generate and verify repair candidates." />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
          <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-3 space-y-2">
            <div className="text-xs font-semibold text-slate-500 px-1">Candidates ({candidates.length})</div>
            {candidates.map((c, idx) => (
              <button
                key={c.id}
                onClick={() => setSelectedIdx(idx)}
                className={`w-full text-left p-2.5 rounded-md border text-xs ${
                  idx === selectedIdx
                    ? "border-teal-600 bg-teal-50/60 dark:bg-teal-950/30"
                    : "border-slate-200 dark:border-slate-700"
                }`}
              >
                <div className="flex justify-between items-center font-mono font-semibold">
                  <span>{c.candidate_code}</span>
                  <StatusBadge status={c.status} />
                </div>
                <div className="mt-1 truncate text-slate-500">{c.file_path}</div>
                <div className="mt-1 text-[11px]">Score: {c.rank_score} • {c.eligible ? "Eligible" : "Ineligible"}</div>
              </button>
            ))}
          </div>

          {selected && (
            <div className="lg:col-span-3 space-y-4">
              <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-4 text-xs space-y-2">
                <div className="flex flex-wrap justify-between items-center gap-2">
                  <div>
                    <span className="font-mono font-semibold text-sm">{selected.candidate_code}</span>
                    <span className="ml-2 text-slate-500">{selected.file_path} • v{selected.application_version}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusBadge status={selected.eligible ? "eligible" : "ineligible"} />
                    <StatusBadge status={selected.status} />
                  </div>
                </div>
                <p className="text-slate-700 dark:text-slate-200">{selected.explanation}</p>
                <div className="text-[11px] font-mono text-slate-500">Hash: {selected.code_hash}</div>
              </div>

              <div className="rounded-lg border border-slate-200 dark:border-slate-700 overflow-hidden bg-white dark:bg-slate-800">
                <div className="px-4 py-2 border-b border-slate-200 dark:border-slate-700 text-xs font-semibold">
                  Side-by-Side Source Comparison (Original vs Proposed)
                </div>
                <DiffEditor
                  height="380px"
                  language={selected.file_path?.endsWith(".java") ? "java" : "python"}
                  original={selected.original_code || ""}
                  modified={selected.patched_code || ""}
                  theme={darkMode ? "vs-dark" : "vs-light"}
                  options={{ readOnly: true, renderSideBySide: true, minimap: { enabled: false } }}
                />
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export const CandidateComparisonPage: React.FC = () => {
  const [candidates, setCandidates] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiRequest("/api/candidates")
      .then((d) => setCandidates(d.candidates || []))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingSkeleton />;

  const chartData = candidates.slice(0, 10).map((c) => ({
    name: c.candidate_code,
    score: c.rank_score,
  }));

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-semibold flex items-center gap-2"><GitCompare className="h-5 w-5 text-teal-600" /> Candidate Comparison</h1>
      {candidates.length === 0 ? (
        <EmptyState title="No candidates to compare" description="Run a workflow to generate and rank up to 3 repair candidates per incident." />
      ) : (
        <>
          <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-4 h-64">
            <h2 className="text-sm font-semibold mb-2">Weighted Candidate Rank Scores (30% Func / 25% Reg / 20% Sec / 15% Perf / 10% Maint)</h2>
            <ResponsiveContainer width="100%" height="88%">
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="score" fill="#0f766e" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {candidates.slice(0, 6).map((c) => (
              <div key={c.id} className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-4 text-xs space-y-2">
                <div className="flex justify-between items-center">
                  <span className="font-mono font-semibold">{c.candidate_code}</span>
                  <StatusBadge status={c.eligible ? "eligible" : "failed"} />
                </div>
                <div>Score: <strong>{c.rank_score}</strong></div>
                <div className="text-slate-500">Model: {c.model_identifier}</div>
                <p className="text-slate-600 dark:text-slate-300">{c.explanation}</p>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
};

export const DigitalTwinPage: React.FC = () => {
  const [data, setData] = useState<any>({ docker_available: false, twins: [] });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiRequest("/api/digital-twins")
      .then(setData)
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingSkeleton />;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold flex items-center gap-2"><Cpu className="h-5 w-5 text-teal-600" /> Digital Twin & Isolated Replicas</h1>
        <StatusBadge status={data.docker_available ? "Docker Engine Ready" : "Docker Unavailable — Isolated Test Replica Mode"} />
      </div>

      {data.twins?.length === 0 ? (
        <EmptyState title="No replica runs yet" description="Trigger verification on a candidate patch to spawn an isolated replica and compare baseline vs repaired telemetry." />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {data.twins.map((t: any) => (
            <div key={t.id} className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-4 text-xs space-y-3">
              <div className="flex justify-between items-center">
                <span className="font-mono font-semibold text-sm">{t.twin_code}</span>
                <StatusBadge status={t.isolation_mode} />
              </div>
              <div className="grid grid-cols-2 gap-3 bg-slate-50 dark:bg-slate-900 p-3 rounded">
                <div>
                  <div className="font-semibold mb-1">Original Application (v{t.base_version})</div>
                  <div>CPU: {t.cpu_baseline ?? "N/A"}%</div>
                  <div>Memory: {t.memory_baseline_mb ?? "N/A"} MB</div>
                  <div>Latency: {t.latency_baseline_ms ?? "N/A"} ms</div>
                </div>
                <div>
                  <div className="font-semibold mb-1">Replica Candidate (v{t.candidate_version})</div>
                  <div>CPU: {t.cpu_repaired ?? "N/A"}%</div>
                  <div>Memory: {t.memory_repaired_mb ?? "N/A"} MB</div>
                  <div>Latency: {t.latency_repaired_ms ?? "N/A"} ms</div>
                </div>
              </div>
              <div className="text-[11px] text-slate-500">Sync: {t.sync_status} • Status: {t.status}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export const VerificationCenterPage: React.FC = () => {
  const [results, setResults] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const res = await apiRequest("/api/verification");
      setResults(res.results || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const rerun = async (candId: string) => {
    await apiRequest(`/api/verification/${candId}/run`, { method: "POST" });
    load();
  };

  if (loading) return <LoadingSkeleton />;

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-semibold flex items-center gap-2"><ShieldCheck className="h-5 w-5 text-teal-600" /> Verification Center</h1>
      {results.length === 0 ? (
        <EmptyState title="No verification reports yet" description="Run a workflow or re-verify a candidate to inspect 13-stage execution reports." />
      ) : (
        <div className="space-y-4">
          {results.map((v) => (
            <div key={v.id} className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-4 text-xs space-y-3">
              <div className="flex flex-wrap justify-between items-center gap-2">
                <div className="flex items-center gap-2">
                  <StatusBadge status={v.status} />
                  <span className="font-mono">Tests: {v.passed_tests}/{v.total_tests} passed (exit {v.exit_status})</span>
                  <span className="text-slate-500">{v.duration_ms} ms • {v.environment_version}</span>
                </div>
                <button onClick={() => rerun(v.candidate_id)} className="px-3 py-1 rounded bg-navy-700 text-white text-xs">
                  Re-run Verification
                </button>
              </div>
              <div className="grid grid-cols-3 md:grid-cols-9 gap-2 text-center">
                {[
                  ["Syntax", v.syntax_pass],
                  ["Build", v.build_pass],
                  ["Functional", v.functional_pass],
                  ["Regression", v.regression_pass],
                  ["Security", v.security_pass],
                  ["Policy", v.policy_pass],
                  ["Startup", v.startup_pass],
                  ["Health", v.health_pass],
                  ["API", v.api_contract_pass],
                ].map(([label, ok]: any) => (
                  <div key={label} className={`p-1.5 rounded border ${ok ? "border-emerald-200 bg-emerald-50 text-emerald-700" : "border-red-200 bg-red-50 text-red-700"}`}>
                    {label}: {ok ? "PASS" : "FAIL"}
                  </div>
                ))}
              </div>
              {v.sanitized_output && (
                <pre className="p-2.5 rounded bg-slate-900 text-slate-100 text-[11px] max-h-40 overflow-y-auto whitespace-pre-wrap">
                  {v.sanitized_output}
                </pre>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export const HumanApprovalCenterPage: React.FC = () => {
  const [requests, setRequests] = useState<any[]>([]);
  const [comments, setComments] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [msg, setMsg] = useState("");

  const load = async () => {
    setLoading(true);
    try {
      const res = await apiRequest("/api/approvals");
      setRequests(res.approval_requests || []);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const decide = async (reqId: string, decision: string, deployImmediately = false) => {
    setError("");
    setMsg("");
    try {
      const res = await apiRequest(`/api/approvals/${reqId}/decide`, {
        method: "POST",
        body: JSON.stringify({
          decision,
          comment: comments[reqId] || "",
          deploy_immediately: deployImmediately,
        }),
      });
      setMsg(`Decision '${decision}' recorded by ${res.reviewer}.${res.deployment ? ` Deployment: ${res.deployment.status}` : ""}`);
      load();
    } catch (e: any) {
      setError(e.message);
    }
  };

  if (loading) return <LoadingSkeleton />;

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-semibold flex items-center gap-2"><CheckCircle2 className="h-5 w-5 text-teal-600" /> Human Approval Center</h1>
      {error && <ErrorBanner message={error} onDismiss={() => setError("")} />}
      {msg && <div className="rounded bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs text-emerald-700">{msg}</div>}

      {requests.length === 0 ? (
        <EmptyState title="No approval packages pending" description="Verified repair candidates will appear here for authenticated Reviewer / Administrator sign-off." />
      ) : (
        <div className="space-y-4">
          {requests.map((r) => (
            <div key={r.id} className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-4 space-y-3 text-xs">
              <div className="flex flex-wrap justify-between items-center gap-2">
                <div>
                  <span className="font-mono font-semibold text-sm">{r.incident_code}</span>
                  <span className="ml-2 text-slate-500">{r.service_name} • v{r.application_version}</span>
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge status={`Risk: ${r.risk_level} (${r.risk_score})`} />
                  <StatusBadge status={r.status} />
                </div>
              </div>

              {r.candidate && (
                <div className="bg-slate-50 dark:bg-slate-900 p-3 rounded space-y-1">
                  <div className="font-mono font-semibold">{r.candidate.candidate_code} — {r.candidate.file_path}</div>
                  <p>{r.candidate.explanation}</p>
                  <pre className="text-[11px] overflow-x-auto text-slate-700 dark:text-slate-300 mt-2">{r.candidate.diff}</pre>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2">
                <input
                  placeholder="Reviewer comment / rationale..."
                  value={comments[r.id] || ""}
                  onChange={(e) => setComments({ ...comments, [r.id]: e.target.value })}
                  className="flex-1 min-w-[200px] px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-transparent"
                />
                <button onClick={() => decide(r.id, "approved", true)} className="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-emerald-600 hover:bg-emerald-700 text-white font-medium">
                  <CheckCircle2 className="h-3.5 w-3.5" /> Approve & Deploy
                </button>
                <button onClick={() => decide(r.id, "approved", false)} className="px-3 py-1.5 rounded bg-teal-700 hover:bg-teal-800 text-white font-medium">
                  Approve Only
                </button>
                <button onClick={() => decide(r.id, "rejected")} className="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-red-600 hover:bg-red-700 text-white font-medium">
                  <XCircle className="h-3.5 w-3.5" /> Reject
                </button>
                <button onClick={() => decide(r.id, "modification_requested")} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700">
                  Request Modification
                </button>
                <button onClick={() => decide(r.id, "retest_requested")} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700">
                  Request Retesting
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export const DeploymentCenterPage: React.FC = () => {
  const [deployments, setDeployments] = useState<any[]>([]);
  const [approvals, setApprovals] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = async () => {
    setLoading(true);
    try {
      const [dRes, aRes] = await Promise.all([apiRequest("/api/deployments"), apiRequest("/api/approvals?status=approved")]);
      setDeployments(dRes.deployments || []);
      setApprovals(aRes.approval_requests || []);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const deploy = async (incId: string, candId: string, simulateFail = false) => {
    setError("");
    try {
      await apiRequest("/api/deployments", {
        method: "POST",
        body: JSON.stringify({ incident_id: incId, candidate_id: candId, simulate_health_failure: simulateFail }),
      });
      load();
    } catch (e: any) {
      setError(e.message);
    }
  };

  if (loading) return <LoadingSkeleton />;

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-semibold flex items-center gap-2"><Rocket className="h-5 w-5 text-teal-600" /> Deployment Center</h1>
      {error && <ErrorBanner message={error} onDismiss={() => setError("")} />}

      {approvals.length > 0 && (
        <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-4 space-y-2">
          <h2 className="text-sm font-semibold">Approved Candidates Ready for Controlled Local Deployment</h2>
          {approvals.map((a) => (
            <div key={a.id} className="flex flex-wrap justify-between items-center gap-2 text-xs p-2 rounded border border-slate-100 dark:border-slate-700">
              <span>{a.incident_code} — {a.candidate?.candidate_code}</span>
              <div className="space-x-2">
                <button onClick={() => deploy(a.incident_id, a.candidate_id, false)} className="px-3 py-1 rounded bg-navy-700 text-white">Deploy to Demo App</button>
                <button onClick={() => deploy(a.incident_id, a.candidate_id, true)} className="px-3 py-1 rounded border border-amber-300 text-amber-700">Test Failed-Deploy Rollback</button>
              </div>
            </div>
          ))}
        </div>
      )}

      {deployments.length === 0 ? (
        <EmptyState title="No deployments executed yet" description="Approved patches deployed to authorized demo workspaces appear here with health check evidence." />
      ) : (
        <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="border-b border-slate-200 dark:border-slate-700 text-slate-500">
              <tr>
                <th className="p-3">Deployment ID</th>
                <th className="p-3">Version</th>
                <th className="p-3">Health Check</th>
                <th className="p-3">Status</th>
                <th className="p-3">Started</th>
              </tr>
            </thead>
            <tbody>
              {deployments.map((d) => (
                <tr key={d.id} className="border-b border-slate-100 dark:border-slate-700/60">
                  <td className="p-3 font-mono">{d.id.slice(0, 8)}</td>
                  <td className="p-3">v{d.previous_version} → v{d.deployed_version}</td>
                  <td className="p-3"><StatusBadge status={d.health_check_passed ? "passed" : "failed"} /></td>
                  <td className="p-3"><StatusBadge status={d.status} /></td>
                  <td className="p-3 text-slate-500">{d.started_at?.slice(0, 19)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

export const RecoveryAndRollbackPage: React.FC = () => {
  const [points, setPoints] = useState<any[]>([]);
  const [history, setHistory] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = async () => {
    setLoading(true);
    try {
      const [rb, rec] = await Promise.all([apiRequest("/api/rollback"), apiRequest("/api/recovery")]);
      setPoints(rb.rollback_points || []);
      setHistory(rec.recovery_history || []);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const executeManual = async (id: string) => {
    setError("");
    try {
      await apiRequest("/api/rollback/execute", {
        method: "POST",
        body: JSON.stringify({ rollback_point_id: id, reason: "Manual operator rollback" }),
      });
      load();
    } catch (e: any) {
      setError(e.message);
    }
  };

  if (loading) return <LoadingSkeleton />;

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-semibold flex items-center gap-2"><RotateCcw className="h-5 w-5 text-teal-600" /> Recovery & Rollback Center</h1>
      {error && <ErrorBanner message={error} onDismiss={() => setError("")} />}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-4 space-y-3">
          <h2 className="text-sm font-semibold">Pre-Deployment Snapshot Points</h2>
          {points.length === 0 ? (
            <EmptyState title="No rollback points" description="Snapshots are created automatically prior to controlled deployments." />
          ) : (
            points.map((p) => (
              <div key={p.id} className="p-3 rounded border border-slate-100 dark:border-slate-700 text-xs flex justify-between items-center">
                <div>
                  <div className="font-mono font-semibold">{p.rollback_code} ({p.service_name})</div>
                  <div className="text-slate-500">Previous v{p.previous_version} • Status: {p.status}</div>
                </div>
                {p.status === "active" && (
                  <button onClick={() => executeManual(p.id)} className="px-3 py-1 rounded bg-red-600 text-white">
                    Restore Snapshot
                  </button>
                )}
              </div>
            ))
          )}
        </div>

        <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-4 space-y-3">
          <h2 className="text-sm font-semibold">Recovery Verification History</h2>
          {history.length === 0 ? (
            <EmptyState title="No recovery events recorded" description="Deployment health checks and rollback verifications appear here." />
          ) : (
            history.map((h) => (
              <div key={h.id} className="p-3 rounded border border-slate-100 dark:border-slate-700 text-xs space-y-1">
                <div className="flex justify-between">
                  <span className="font-semibold">{h.action_type}</span>
                  <StatusBadge status={h.success ? "passed" : "failed"} />
                </div>
                <div className="text-slate-600 dark:text-slate-300">{h.verdict}</div>
                <div className="text-[11px] text-slate-500">
                  Health: {h.health_check_status} • Smoke: {h.smoke_test_status} • {h.duration_ms} ms
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
