import React, { useCallback, useEffect, useMemo, useState } from "react";
import { ChevronDown, ChevronRight, RefreshCw } from "lucide-react";
import { apiRequest } from "../../api/client";
import { EmptyState, ErrorBanner, LoadingSkeleton, StatusBadge } from "../../components/ui/Primitives";
import { useAuth } from "../../context/AuthContext";

const PIPELINE_STAGES = [
  { key: "threat_detection", step: "01", title: "Incident Detection", subtitle: "Telemetry correlation & alert classification" },
  { key: "root_cause_analysis", step: "02", title: "Root Cause Analysis", subtitle: "Causal timeline & evidence linking" },
  { key: "context_intelligence", step: "03", title: "Context Intelligence", subtitle: "Architecture, boundaries & RAG retrieval" },
  { key: "repair_generation", step: "04", title: "Repair Generation", subtitle: "Contract-preserving patch synthesis" },
  { key: "patch_verification", step: "05", title: "Patch Verification", subtitle: "Independent replica build & test checks" },
  { key: "recovery_governance", step: "06", title: "Recovery Governance", subtitle: "Deterministic risk score & approval packaging" },
];

export const ExecutionTimelinePage: React.FC = () => {
  const { liveEvents } = useAuth();
  const [executions, setExecutions] = useState<any[]>([]);
  const [incidents, setIncidents] = useState<any[]>([]);
  const [selectedIncidentId, setSelectedIncidentId] = useState<string>("all");
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [agRes, incRes] = await Promise.all([
        apiRequest<{ executions: any[] }>("/api/agents?limit=150"),
        apiRequest<{ incidents: any[] }>("/api/incidents?page=1&page_size=50"),
      ]);
      setExecutions(agRes.executions || []);
      setIncidents(incRes.incidents || []);
    } catch (err: any) {
      setError(err?.message || "Failed to load execution timeline.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load, liveEvents.length]);

  const filteredExecutions = useMemo(() => {
    if (selectedIncidentId === "all") return executions;
    return executions.filter((ex) => String(ex.incident_id) === String(selectedIncidentId));
  }, [executions, selectedIncidentId]);

  const stageMap = useMemo(() => {
    const map: Record<string, any> = {};
    filteredExecutions.forEach((ex) => {
      if (!map[ex.agent_name]) {
        map[ex.agent_name] = ex;
      }
    });
    return map;
  }, [filteredExecutions]);

  if (loading) return <LoadingSkeleton rows={6} />;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#DFE4E0] dark:border-[#35433D]">
        <div>
          <h1 className="text-[24px] font-semibold tracking-tight">Workflow Execution Timeline</h1>
          <p className="text-[13px] text-[#68736F] dark:text-[#A4B1AA] mt-0.5">
            Connected six-stage diagnostic, repair, verification, and governance pipeline trace.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <select
            aria-label="Filter by incident"
            value={selectedIncidentId}
            onChange={(e) => setSelectedIncidentId(e.target.value)}
            className="sh-input px-2.5 py-1.5 text-[13px]"
          >
            <option value="all">Latest across all incidents</option>
            {incidents.map((inc) => (
              <option key={inc.id} value={inc.id}>
                {inc.incident_code} — {inc.classification}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={load}
            className="sh-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-[13px]"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Refresh
          </button>
        </div>
      </div>

      {error && <ErrorBanner message={error} onDismiss={() => setError(null)} />}

      {/* Connected 6-Stage Horizontal Pipeline Strip */}
      <section className="sh-panel p-4">
        <div className="grid grid-cols-1 md:grid-cols-3 xl:grid-cols-6 gap-3">
          {PIPELINE_STAGES.map((st, idx) => {
            const ex = stageMap[st.key];
            const status = (ex?.status || "pending").toLowerCase();
            const isRunning = status === "running";
            const isPassed = ["completed", "passed", "success"].includes(status);
            const isFailed = ["failed", "error"].includes(status);

            return (
              <div
                key={st.key}
                className={`relative rounded-[6px] border p-3 ${
                  isFailed
                    ? "border-[#B64040]/50 bg-[#B64040]/5"
                    : isPassed
                    ? "border-[#247653]/40 bg-[#247653]/5"
                    : isRunning
                    ? "border-[#C66A28]/50 bg-[#C66A28]/5"
                    : "border-[#DFE4E0] dark:border-[#35433D] bg-[#F7F7F3] dark:bg-[#161D1B]"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] font-semibold text-[#68736F] dark:text-[#A4B1AA]">
                    STAGE {st.step}
                  </span>
                  <span
                    className={`h-2 w-2 rounded-full ${
                      isFailed
                        ? "bg-[#B64040]"
                        : isPassed
                        ? "bg-[#247653] dark:bg-[#65B69D]"
                        : isRunning
                        ? "bg-[#C66A28] animate-pulse"
                        : "bg-[#DFE4E0] dark:bg-[#35433D]"
                    }`}
                  />
                </div>
                <div className="text-[13px] font-semibold mt-1">{st.title}</div>
                <div className="text-[11px] text-[#68736F] dark:text-[#A4B1AA] mt-0.5 line-clamp-1">
                  {st.subtitle}
                </div>
                <div className="mt-2.5 flex items-center justify-between text-[11px]">
                  <StatusBadge status={ex?.status || "pending"} />
                  <span className="font-mono text-[#68736F] dark:text-[#A4B1AA]">
                    {ex ? `${ex.duration_ms}ms` : idx === 0 ? "Ready" : "Queued"}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Connected Stage Execution Log / Expandable Timeline */}
      {filteredExecutions.length === 0 ? (
        <EmptyState
          title="No execution events recorded"
          description="Initiate the investigation workflow on any incident to trace stage inputs, outputs, evidence references, and retries."
        />
      ) : (
        <section className="sh-panel divide-y divide-[#EEF1ED] dark:divide-[#27332E]">
          {filteredExecutions.map((ex) => {
            const meta = PIPELINE_STAGES.find((s) => s.key === ex.agent_name);
            const open = Boolean(expanded[ex.id]);
            return (
              <div key={ex.id} className="p-4">
                <button
                  type="button"
                  onClick={() => setExpanded((p) => ({ ...p, [ex.id]: !open }))}
                  className="w-full flex flex-wrap items-center justify-between gap-3 text-left"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {open ? (
                      <ChevronDown className="h-4 w-4 text-[#68736F] shrink-0" />
                    ) : (
                      <ChevronRight className="h-4 w-4 text-[#68736F] shrink-0" />
                    )}
                    <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-[#EEF1ED] dark:bg-[#27332E] text-[#68736F] dark:text-[#A4B1AA]">
                      {meta ? `Stage ${meta.step}` : ex.agent_name}
                    </span>
                    <span className="text-[14px] font-semibold truncate">{ex.role || meta?.title || ex.agent_name}</span>
                  </div>

                  <div className="flex items-center gap-3 text-[12px]">
                    <span className="font-mono text-[#68736F] dark:text-[#A4B1AA]">
                      {ex.started_at ? new Date(ex.started_at).toLocaleTimeString() : "-"}
                    </span>
                    <span className="font-mono text-[#68736F] dark:text-[#A4B1AA]">{ex.duration_ms} ms</span>
                    {Number(ex.retry_count || 0) > 0 && (
                      <span className="text-[11px] px-1.5 py-0.5 rounded bg-[#C66A28]/10 text-[#C66A28]">
                        Retries: {ex.retry_count}
                      </span>
                    )}
                    <StatusBadge status={ex.status} />
                  </div>
                </button>

                {ex.decision_summary && (
                  <p className="mt-1.5 pl-6 text-[13px] text-[#68736F] dark:text-[#A4B1AA]">
                    {ex.decision_summary}
                  </p>
                )}

                {open && (
                  <div className="mt-3 ml-6 grid grid-cols-1 md:grid-cols-2 gap-3 text-[12px]">
                    <div className="p-3 rounded-[6px] bg-[#F7F7F3] dark:bg-[#161D1B] border border-[#DFE4E0] dark:border-[#35433D]">
                      <div className="font-semibold text-[#68736F] dark:text-[#A4B1AA] mb-1">Input Summary</div>
                      <pre className="font-mono text-[11px] whitespace-pre-wrap overflow-x-auto">
                        {ex.input_summary
                          ? typeof ex.input_summary === "string"
                            ? ex.input_summary
                            : JSON.stringify(ex.input_summary, null, 2)
                          : "Structured telemetry & prior stage state"}
                      </pre>
                    </div>
                    <div className="p-3 rounded-[6px] bg-[#F7F7F3] dark:bg-[#161D1B] border border-[#DFE4E0] dark:border-[#35433D]">
                      <div className="font-semibold text-[#68736F] dark:text-[#A4B1AA] mb-1">Output Summary</div>
                      <pre className="font-mono text-[11px] whitespace-pre-wrap overflow-x-auto">
                        {ex.output_summary
                          ? typeof ex.output_summary === "string"
                            ? ex.output_summary
                            : JSON.stringify(ex.output_summary, null, 2)
                          : ex.decision_summary || "Completed"}
                      </pre>
                    </div>
                    {ex.evidence_refs && ex.evidence_refs.length > 0 && (
                      <div className="md:col-span-2 p-2.5 rounded-[6px] border border-[#DFE4E0] dark:border-[#35433D]">
                        <span className="font-semibold">Evidence References: </span>
                        <span className="font-mono">{JSON.stringify(ex.evidence_refs)}</span>
                      </div>
                    )}
                    {ex.error_message && (
                      <div className="md:col-span-2 p-2.5 rounded-[6px] border border-[#B64040]/40 bg-[#B64040]/10 text-[#B64040]">
                        <span className="font-semibold">Error Details: </span>
                        {ex.error_message}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </section>
      )}
    </div>
  );
};
