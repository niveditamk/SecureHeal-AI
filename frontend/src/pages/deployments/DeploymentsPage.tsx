import React, { useCallback, useEffect, useState } from "react";
import { ChevronDown, ChevronRight, Rocket } from "lucide-react";
import { apiRequest } from "../../api/client";
import {
  ConfirmDialog,
  EmptyState,
  ErrorBanner,
  LoadingSkeleton,
  StatusBadge,
  useToast,
} from "../../components/ui/Primitives";

const RELEASE_STEPS = ["Approved", "Preparing", "Deploying", "Health Verification", "Completed / Rolled Back"];

export const DeploymentsPage: React.FC = () => {
  const { notify } = useToast();
  const [deployments, setDeployments] = useState<any[]>([]);
  const [approvals, setApprovals] = useState<any[]>([]);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmDeploy, setConfirmDeploy] = useState<{
    incidentId: string;
    candidateId: string;
    simulateFail: boolean;
    label: string;
  } | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [dRes, aRes] = await Promise.all([
        apiRequest<{ deployments: any[] }>("/api/deployments"),
        apiRequest<{ approval_requests: any[] }>("/api/approvals?status=approved"),
      ]);
      setDeployments(dRes.deployments || []);
      setApprovals(aRes.approval_requests || []);
    } catch (e: any) {
      setError(e?.message || "Failed to load deployment history.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const executeDeploy = async () => {
    if (!confirmDeploy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await apiRequest<any>("/api/deployments", {
        method: "POST",
        body: JSON.stringify({
          incident_id: confirmDeploy.incidentId,
          candidate_id: confirmDeploy.candidateId,
          simulate_health_failure: confirmDeploy.simulateFail,
        }),
      });
      notify(`Deployment executed: ${res.status || "recorded"}.`, res.status === "rolled_back" ? "info" : "success");
      setConfirmDeploy(null);
      load();
    } catch (e: any) {
      setError(e?.message || "Deployment failed.");
      notify(e?.message || "Deployment failed.", "error");
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <LoadingSkeleton rows={5} />;

  return (
    <div className="space-y-5">
      <div className="pb-3 border-b border-[#DFE4E0] dark:border-[#35433D]">
        <h1 className="text-[24px] font-semibold tracking-tight">Deployment History</h1>
        <p className="text-[13px] text-[#68736F] dark:text-[#A4B1AA] mt-0.5">
          Controlled local demonstration rollouts backed by pre-deployment snapshots and post-deploy health checks.
        </p>
      </div>

      {error && <ErrorBanner message={error} onDismiss={() => setError(null)} />}

      {/* Visual Release Sequence */}
      <section className="sh-panel p-4">
        <div className="text-[12px] font-semibold text-[#68736F] dark:text-[#A4B1AA] mb-2.5">
          Controlled Release Pipeline
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
          {RELEASE_STEPS.map((st, idx) => (
            <div
              key={st}
              className="px-3 py-2 rounded-[6px] border border-[#DFE4E0] dark:border-[#35433D] bg-[#F7F7F3] dark:bg-[#161D1B] text-[12px]"
            >
              <div className="font-mono text-[10px] text-[#68736F] dark:text-[#A4B1AA]">STEP 0{idx + 1}</div>
              <div className="font-medium mt-0.5">{st}</div>
            </div>
          ))}
        </div>
      </section>

      {/* Approved Queue Ready to Deploy */}
      {approvals.length > 0 && (
        <section className="sh-panel p-4 space-y-3">
          <h2 className="text-[16px] font-semibold">Approved Releases Ready for Local Rollout</h2>
          <div className="space-y-2">
            {approvals.map((a) => (
              <div
                key={a.id}
                className="p-3 rounded-[6px] border border-[#DFE4E0] dark:border-[#35433D] flex flex-wrap items-center justify-between gap-3 text-[13px]"
              >
                <div>
                  <span className="font-mono font-semibold">{a.incident_code}</span>
                  <span className="mx-2 text-[#68736F]">·</span>
                  <span className="font-mono">{a.candidate?.candidate_code || `Candidate #${a.candidate_id}`}</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setConfirmDeploy({
                        incidentId: a.incident_id,
                        candidateId: a.candidate_id,
                        simulateFail: false,
                        label: `Deploy ${a.candidate?.candidate_code || ""} to Local Demo Service`,
                      })
                    }
                    className="sh-btn-primary inline-flex items-center gap-1.5 px-3 py-1.5 text-[12px]"
                  >
                    <Rocket className="h-3.5 w-3.5" /> Deploy Release
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setConfirmDeploy({
                        incidentId: a.incident_id,
                        candidateId: a.candidate_id,
                        simulateFail: true,
                        label: "Simulate Post-Deploy Health Check Failure & Auto-Rollback",
                      })
                    }
                    className="sh-btn-secondary px-3 py-1.5 text-[12px]"
                  >
                    Test Rollback Trigger
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Deployment Table */}
      {deployments.length === 0 ? (
        <EmptyState
          title="No deployments executed yet"
          description="Approved candidates deployed to authorized demonstration workspaces appear here with health check evidence."
        />
      ) : (
        <section className="sh-panel divide-y divide-[#EEF1ED] dark:divide-[#27332E]">
          {deployments.map((d) => {
            const open = expandedId === d.id;
            return (
              <div key={d.id} className="p-4">
                <button
                  type="button"
                  onClick={() => setExpandedId(open ? null : d.id)}
                  className="w-full flex flex-wrap items-center justify-between gap-3 text-left text-[13px]"
                >
                  <div className="flex items-center gap-2.5">
                    {open ? <ChevronDown className="h-4 w-4 text-[#68736F]" /> : <ChevronRight className="h-4 w-4 text-[#68736F]" />}
                    <span className="font-mono font-semibold">{String(d.id).slice(0, 8)}</span>
                    <span className="font-mono text-[12px] text-[#68736F] dark:text-[#A4B1AA]">
                      v{d.previous_version} → v{d.deployed_version}
                    </span>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <StatusBadge status={d.health_check_passed ? "passed" : "failed"} />
                    <StatusBadge status={d.status} />
                    <span className="text-[12px] text-[#68736F] dark:text-[#A4B1AA]">
                      {d.started_at ? new Date(d.started_at).toLocaleString() : "-"}
                    </span>
                  </div>
                </button>

                {open && (
                  <pre className="mt-3 p-3 rounded-[6px] bg-[#202925] text-[#E9EFEB] font-mono text-[12px] overflow-x-auto">
                    {JSON.stringify(d, null, 2)}
                  </pre>
                )}
              </div>
            );
          })}
        </section>
      )}

      <ConfirmDialog
        open={confirmDeploy !== null}
        title="Confirm Controlled Deployment"
        description={`Execute '${confirmDeploy?.label}'? A pre-deployment snapshot point will be created automatically before applying changes.`}
        confirmLabel="Proceed"
        busy={busy}
        onCancel={() => setConfirmDeploy(null)}
        onConfirm={executeDeploy}
      />
    </div>
  );
};
