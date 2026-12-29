import React, { useCallback, useEffect, useState } from "react";
import { RotateCcw } from "lucide-react";
import { apiRequest } from "../../api/client";
import {
  ConfirmDialog,
  EmptyState,
  ErrorBanner,
  LoadingSkeleton,
  StatusBadge,
  useToast,
} from "../../components/ui/Primitives";

export const RecoveryPage: React.FC = () => {
  const { notify } = useToast();
  const [points, setPoints] = useState<any[]>([]);
  const [history, setHistory] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [confirmRollback, setConfirmRollback] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [rb, rec] = await Promise.all([
        apiRequest<{ rollback_points: any[] }>("/api/rollback"),
        apiRequest<{ recovery_history: any[] }>("/api/recovery"),
      ]);
      setPoints(rb.rollback_points || []);
      setHistory(rec.recovery_history || []);
    } catch (e: any) {
      setError(e?.message || "Failed to load recovery and rollback history.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const executeManual = async () => {
    if (!confirmRollback) return;
    setBusy(true);
    setError(null);
    try {
      await apiRequest("/api/rollback/execute", {
        method: "POST",
        body: JSON.stringify({
          rollback_point_id: confirmRollback.id,
          reason: "Authorized manual operator rollback",
        }),
      });
      notify(`Snapshot ${confirmRollback.rollback_code} restored and health checked.`, "success");
      setConfirmRollback(null);
      load();
    } catch (e: any) {
      setError(e?.message || "Rollback restoration failed.");
      notify(e?.message || "Rollback restoration failed.", "error");
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <LoadingSkeleton rows={5} />;

  return (
    <div className="space-y-5">
      <div className="pb-3 border-b border-[#DFE4E0] dark:border-[#35433D]">
        <h1 className="text-[24px] font-semibold tracking-tight">Recovery & Rollback Center</h1>
        <p className="text-[13px] text-[#68736F] dark:text-[#A4B1AA] mt-0.5">
          Pre-deployment snapshots, controlled version restoration, and post-recovery smoke/health verification evidence.
        </p>
      </div>

      {error && <ErrorBanner message={error} onDismiss={() => setError(null)} />}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <section className="sh-panel p-4 space-y-3">
          <h2 className="text-[16px] font-semibold">Pre-Deployment Snapshot Points</h2>
          {points.length === 0 ? (
            <EmptyState
              title="No rollback points captured"
              description="Snapshots are created automatically prior to controlled deployments."
            />
          ) : (
            <div className="space-y-2.5">
              {points.map((p) => (
                <div
                  key={p.id}
                  className="p-3 rounded-[6px] border border-[#DFE4E0] dark:border-[#35433D] flex flex-wrap items-center justify-between gap-2 text-[13px]"
                >
                  <div>
                    <div className="font-mono font-semibold">
                      {p.rollback_code} ({p.service_name})
                    </div>
                    <div className="text-[12px] text-[#68736F] dark:text-[#A4B1AA] mt-0.5">
                      Restores v{p.previous_version} · Status: {p.status}
                    </div>
                  </div>
                  {p.status === "active" ? (
                    <button
                      type="button"
                      onClick={() => setConfirmRollback(p)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] bg-[#B64040] hover:bg-[#993333] text-white text-[12px] font-medium"
                    >
                      <RotateCcw className="h-3.5 w-3.5" /> Restore Snapshot
                    </button>
                  ) : (
                    <StatusBadge status={p.status} />
                  )}
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="sh-panel p-4 space-y-3">
          <h2 className="text-[16px] font-semibold">Recovery Verification History</h2>
          {history.length === 0 ? (
            <EmptyState
              title="No recovery verifications recorded"
              description="Deployment health checks and rollback smoke test evidence appear here."
            />
          ) : (
            <div className="space-y-2.5">
              {history.map((h) => (
                <div key={h.id} className="p-3 rounded-[6px] border border-[#DFE4E0] dark:border-[#35433D] text-[13px] space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold">{h.action_type}</span>
                    <StatusBadge status={h.success ? "passed" : "failed"} />
                  </div>
                  <p className="text-[12px] text-[#242927] dark:text-[#E9EFEB]">{h.verdict}</p>
                  <div className="text-[11px] font-mono text-[#68736F] dark:text-[#A4B1AA]">
                    Health: {h.health_check_status} · Smoke: {h.smoke_test_status} · Duration: {h.duration_ms} ms
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      <ConfirmDialog
        open={confirmRollback !== null}
        title="Confirm Version Restoration"
        description={`Restore snapshot ${confirmRollback?.rollback_code} for ${confirmRollback?.service_name} (v${confirmRollback?.previous_version}) and execute post-recovery health checks?`}
        confirmLabel="Restore Snapshot"
        destructive
        busy={busy}
        onCancel={() => setConfirmRollback(null)}
        onConfirm={executeManual}
      />
    </div>
  );
};
