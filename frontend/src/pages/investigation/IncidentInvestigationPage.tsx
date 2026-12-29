import React, { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ChevronDown, ChevronRight, Play } from "lucide-react";
import { apiRequest } from "../../api/client";
import {
  EmptyState,
  ErrorBanner,
  LoadingSkeleton,
  StatusBadge,
  useToast,
} from "../../components/ui/Primitives";
import { useAuth } from "../../context/AuthContext";

export const IncidentInvestigationPage: React.FC = () => {
  const { id } = useParams();
  const { user } = useAuth();
  const { notify } = useToast();

  const [data, setData] = useState<any>(null);
  const [candidates, setCandidates] = useState<any[]>([]);
  const [verifications, setVerifications] = useState<any[]>([]);
  const [approvals, setApprovals] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [expandedEvidence, setExpandedEvidence] = useState<Record<number, boolean>>({});

  const load = useCallback(async () => {
    if (!id) return;
    setError(null);
    try {
      const [incRes, candRes, verRes, appRes] = await Promise.allSettled([
        apiRequest<any>(`/api/incidents/${encodeURIComponent(id)}`),
        apiRequest<{ candidates: any[] }>("/api/candidates"),
        apiRequest<{ results: any[] }>("/api/verification"),
        apiRequest<{ approval_requests: any[] }>("/api/approvals"),
      ]);
      if (incRes.status === "fulfilled") setData(incRes.value);
      else throw new Error("Incident record not found.");

      const incObj = incRes.value;
      if (candRes.status === "fulfilled") {
        setCandidates((candRes.value.candidates || []).filter((c) => c.incident_id === incObj.id));
      }
      if (verRes.status === "fulfilled") {
        setVerifications(verRes.value.results || []);
      }
      if (appRes.status === "fulfilled") {
        setApprovals((appRes.value.approval_requests || []).filter((a) => a.incident_id === incObj.id));
      }
    } catch (err: any) {
      setError(err?.message || "Failed to load incident investigation.");
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const runDiagnosisPipeline = async () => {
    if (!id) return;
    setRunning(true);
    try {
      await apiRequest(`/api/incidents/${encodeURIComponent(id)}/run`, {
        method: "POST",
        body: JSON.stringify({ allow_deterministic_demo_fallback: true }),
      });
      notify("Multi-agent investigation workflow executed.", "success");
      load();
    } catch (err: any) {
      notify(err?.message || "Pipeline execution failed.", "error");
    } finally {
      setRunning(false);
    }
  };

  if (loading) return <LoadingSkeleton rows={6} />;
  if (error) return <ErrorBanner message={error} />;
  if (!data) {
    return (
      <EmptyState
        title="Incident not found"
        description="Select a valid incident from the Incident Center."
        action={<Link to="/incidents" className="sh-btn-secondary px-3 py-1.5 text-[13px]">Return to Incidents</Link>}
      />
    );
  }

  const xai = data.xai_report || {};
  const agents = data.agent_executions || [];
  const evidence = data.evidence || [];

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#DFE4E0] dark:border-[#35433D]">
        <div>
          <Link to="/incidents" className="text-[12px] font-medium text-[#176B5B] dark:text-[#65B69D] hover:underline">
            ← Incident Center
          </Link>
          <div className="flex flex-wrap items-center gap-2.5 mt-1">
            <h1 className="text-[24px] font-semibold tracking-tight">
              {data.incident_code} — {data.title || data.classification}
            </h1>
            <StatusBadge status={data.severity} />
            <StatusBadge status={data.status} />
          </div>
          <p className="text-[13px] text-[#68736F] dark:text-[#A4B1AA] mt-0.5">
            {data.service_name} ({data.language}) · v{data.application_version}
          </p>
        </div>

        <button
          type="button"
          disabled={running}
          onClick={runDiagnosisPipeline}
          className="sh-btn-primary inline-flex items-center gap-1.5 px-3.5 py-2 text-[13px]"
        >
          <Play className="h-4 w-4" />
          <span>{running ? "Executing Pipeline..." : "Run Investigation Pipeline"}</span>
        </button>
      </div>

      {/* Three-Section Investigation Layout: LEFT Timeline | CENTER Diagnosis & Evidence | RIGHT Properties */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* LEFT: Incident Timeline (3 cols) */}
        <aside className="lg:col-span-3 sh-panel p-4 space-y-3">
          <h2 className="text-[15px] font-semibold">Investigation Timeline</h2>
          {agents.length === 0 ? (
            <p className="text-[12px] text-[#68736F] dark:text-[#A4B1AA]">
              Pipeline stages have not executed yet. Run the investigation pipeline to populate stage timestamps.
            </p>
          ) : (
            <ol className="relative border-l border-[#DFE4E0] dark:border-[#35433D] ml-2 pl-4 space-y-4">
              {agents.map((ag: any) => (
                <li key={ag.id} className="relative">
                  <span className="absolute -left-[21px] top-1 h-2.5 w-2.5 rounded-full bg-[#176B5B] dark:bg-[#65B69D]" />
                  <div className="text-[12px] font-semibold">{ag.role}</div>
                  <div className="flex items-center gap-2 mt-0.5">
                    <StatusBadge status={ag.status} />
                    <span className="text-[11px] font-mono text-[#68736F]">{ag.duration_ms}ms</span>
                  </div>
                  {ag.decision_summary && (
                    <p className="text-[12px] text-[#68736F] dark:text-[#A4B1AA] mt-1 line-clamp-3">
                      {ag.decision_summary}
                    </p>
                  )}
                </li>
              ))}
            </ol>
          )}
        </aside>

        {/* CENTER: Evidence & Root Cause Diagnosis (6 cols) */}
        <section className="lg:col-span-6 space-y-5">
          {/* Explainable Root Cause Report */}
          <div className="sh-panel p-4 space-y-3">
            <h2 className="text-[16px] font-semibold">Root Cause & Causal Summary</h2>
            {Object.keys(xai).length === 0 ? (
              <p className="text-[13px] text-[#68736F] dark:text-[#A4B1AA]">
                No root cause report generated yet.
              </p>
            ) : (
              <dl className="space-y-3 text-[13px]">
                <div className="p-3 rounded-[6px] bg-[#F7F7F3] dark:bg-[#161D1B] border border-[#DFE4E0] dark:border-[#35433D]">
                  <dt className="text-[11px] font-semibold uppercase tracking-wide text-[#68736F]">What Happened</dt>
                  <dd className="mt-1">{xai.what_happened || "Not recorded"}</dd>
                </div>
                <div className="p-3 rounded-[6px] bg-[#F7F7F3] dark:bg-[#161D1B] border border-[#DFE4E0] dark:border-[#35433D]">
                  <dt className="text-[11px] font-semibold uppercase tracking-wide text-[#68736F]">Likely Root Cause</dt>
                  <dd className="mt-1">{xai.likely_root_cause || "Not recorded"}</dd>
                </div>
                <div className="p-3 rounded-[6px] bg-[#F7F7F3] dark:bg-[#161D1B] border border-[#DFE4E0] dark:border-[#35433D]">
                  <dt className="text-[11px] font-semibold uppercase tracking-wide text-[#68736F]">Repair Rationale</dt>
                  <dd className="mt-1">{xai.why_repair_proposed || "Not recorded"}</dd>
                </div>
                <div className="p-3 rounded-[6px] bg-[#F7F7F3] dark:bg-[#161D1B] border border-[#DFE4E0] dark:border-[#35433D]">
                  <dt className="text-[11px] font-semibold uppercase tracking-wide text-[#68736F]">Recommended Developer Action</dt>
                  <dd className="mt-1 font-medium text-[#176B5B] dark:text-[#65B69D]">
                    {xai.recommended_developer_action || "Inspect proposed patch candidates before approval"}
                  </dd>
                </div>
              </dl>
            )}
          </div>

          {/* Redacted Evidence (Expandable Sections) */}
          <div className="sh-panel p-4 space-y-3">
            <h2 className="text-[16px] font-semibold">Redacted Evidence ({evidence.length})</h2>
            {evidence.length === 0 ? (
              <p className="text-[13px] text-[#68736F] dark:text-[#A4B1AA]">No redacted evidence stored.</p>
            ) : (
              <div className="space-y-2">
                {evidence.map((ev: any, idx: number) => {
                  const open = expandedEvidence[idx] ?? idx === 0;
                  return (
                    <div key={ev.id || idx} className="rounded-[6px] border border-[#DFE4E0] dark:border-[#35433D] overflow-hidden">
                      <button
                        type="button"
                        onClick={() => setExpandedEvidence((p) => ({ ...p, [idx]: !open }))}
                        className="w-full px-3 py-2 bg-[#EEF1ED]/60 dark:bg-[#27332E]/60 flex items-center justify-between text-[13px] font-medium"
                      >
                        <span className="flex items-center gap-1.5">
                          {open ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
                          <span>{ev.source} · {ev.type}</span>
                        </span>
                        <StatusBadge status={ev.severity} />
                      </button>
                      {open && (
                        <pre className="p-3 bg-[#202925] text-[#E9EFEB] font-mono text-[12px] overflow-x-auto whitespace-pre-wrap">
                          {JSON.stringify(ev.content, null, 2)}
                        </pre>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Suggested Repairs & Verification History */}
          <div className="sh-panel p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-[16px] font-semibold">Repair Candidates ({candidates.length})</h2>
              <Link to="/repairs" className="text-[12px] font-medium text-[#176B5B] dark:text-[#65B69D] hover:underline">
                Review diffs in Repair Center →
              </Link>
            </div>
            {candidates.length === 0 ? (
              <p className="text-[13px] text-[#68736F] dark:text-[#A4B1AA]">No candidate patches generated yet.</p>
            ) : (
              <div className="space-y-2">
                {candidates.map((c) => {
                  const ver = verifications.find((v) => v.candidate_id === c.id);
                  return (
                    <div key={c.id} className="p-3 rounded-[6px] border border-[#DFE4E0] dark:border-[#35433D] flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-[13px] font-medium truncate">
                          {c.candidate_code || `Candidate #${c.id}`} · {c.file_path || (c.affected_files || []).join(", ")}
                        </div>
                        <div className="text-[12px] text-[#68736F] dark:text-[#A4B1AA] truncate">
                          {c.explanation || "Candidate patch prepared for verification"}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {ver && <StatusBadge status={ver.status} />}
                        <StatusBadge status={c.status} />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        {/* RIGHT: Incident Properties & Actions (3 cols) */}
        <aside className="lg:col-span-3 space-y-4">
          <div className="sh-panel p-4 space-y-3 text-[13px]">
            <h2 className="text-[15px] font-semibold">Incident Properties</h2>
            <dl className="space-y-2.5">
              <div>
                <dt className="text-[11px] text-[#68736F] dark:text-[#A4B1AA]">Current Stage</dt>
                <dd className="mt-0.5"><StatusBadge status={data.status} /></dd>
              </div>
              <div>
                <dt className="text-[11px] text-[#68736F] dark:text-[#A4B1AA]">Affected Service</dt>
                <dd className="font-mono mt-0.5">{data.service_name}</dd>
              </div>
              <div>
                <dt className="text-[11px] text-[#68736F] dark:text-[#A4B1AA]">Classification</dt>
                <dd className="font-mono mt-0.5">{data.classification}</dd>
              </div>
              <div>
                <dt className="text-[11px] text-[#68736F] dark:text-[#A4B1AA]">Responsible Reviewer</dt>
                <dd className="mt-0.5">{data.assigned_reviewer || user?.full_name || "Unassigned"}</dd>
              </div>
              <div>
                <dt className="text-[11px] text-[#68736F] dark:text-[#A4B1AA]">Detected Timestamp</dt>
                <dd className="font-mono text-[12px] mt-0.5">
                  {data.detected_at ? new Date(data.detected_at).toLocaleString() : "-"}
                </dd>
              </div>
            </dl>
          </div>

          <div className="sh-panel p-4 space-y-2">
            <h2 className="text-[15px] font-semibold mb-2">Investigation Actions</h2>
            <Link to="/repairs" className="sh-btn-secondary w-full py-2 text-[12px] text-center block">
              Inspect Proposed Code Changes
            </Link>
            <Link to="/digital-twin" className="sh-btn-secondary w-full py-2 text-[12px] text-center block">
              Compare Digital Twin Replica
            </Link>
            <Link to="/approvals" className="sh-btn-primary w-full py-2 text-[12px] text-center block">
              Review Approvals ({approvals.length})
            </Link>
          </div>
        </aside>
      </div>
    </div>
  );
};
