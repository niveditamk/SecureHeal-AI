import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { CheckCircle2, GitCompare, XCircle } from "lucide-react";
import { apiRequest } from "../../api/client";
import {
  ConfirmDialog,
  EmptyState,
  ErrorBanner,
  LoadingSkeleton,
  StatusBadge,
  useToast,
} from "../../components/ui/Primitives";

export const ApprovalCenterPage: React.FC = () => {
  const { notify } = useToast();
  const [requests, setRequests] = useState<any[]>([]);
  const [selectedId, setSelectedId] = useState<string | number | null>(null);
  const [statusFilter, setStatusFilter] = useState<"all" | "pending" | "approved" | "rejected">("all");
  const [comment, setComment] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmState, setConfirmState] = useState<{
    decision: string;
    deployImmediately: boolean;
    label: string;
    destructive: boolean;
  } | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const res = await apiRequest<{ approval_requests: any[] }>("/api/approvals");
      const list = res.approval_requests || [];
      setRequests(list);
      if (list.length > 0 && selectedId === null) {
        setSelectedId(list[0].id);
      }
    } catch (e: any) {
      setError(e?.message || "Failed to load approval packages.");
    } finally {
      setLoading(false);
    }
  }, [selectedId]);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = useMemo(() => {
    if (statusFilter === "all") return requests;
    return requests.filter((r) => (r.status || "").toLowerCase() === statusFilter);
  }, [requests, statusFilter]);

  const selected = useMemo(
    () => filtered.find((r) => r.id === selectedId) || filtered[0] || null,
    [filtered, selectedId]
  );

  const executeDecision = async (decision: string, deployImmediately = false) => {
    if (!selected) return;
    setBusy(true);
    setError(null);
    try {
      const res = await apiRequest<{ reviewer: string; deployment?: any }>(
        `/api/approvals/${selected.id}/decide`,
        {
          method: "POST",
          body: JSON.stringify({
            decision,
            comment: comment || "",
            deploy_immediately: deployImmediately,
          }),
        }
      );
      notify(
        `Decision '${decision}' recorded by ${res.reviewer}.${
          res.deployment ? ` Deployment: ${res.deployment.status}` : ""
        }`,
        "success"
      );
      setComment("");
      setConfirmState(null);
      load();
    } catch (e: any) {
      setError(e?.message || "Failed to submit approval decision.");
      notify(e?.message || "Approval action blocked.", "error");
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <LoadingSkeleton rows={6} />;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#DFE4E0] dark:border-[#35433D]">
        <div>
          <h1 className="text-[24px] font-semibold tracking-tight">Human Approval Center</h1>
          <p className="text-[13px] text-[#68736F] dark:text-[#A4B1AA] mt-0.5">
            Authenticated human-in-the-loop review bound to exact verified candidate hashes and service versions.
          </p>
        </div>

        <div className="flex items-center gap-1.5">
          {(["all", "pending", "approved", "rejected"] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 rounded-[6px] text-[12px] font-medium capitalize ${
                statusFilter === st
                  ? "bg-[#176B5B] text-white"
                  : "text-[#68736F] dark:text-[#A4B1AA] hover:bg-[#EEF1ED] dark:hover:bg-[#27332E]"
              }`}
            >
              {st}
            </button>
          ))}
        </div>
      </div>

      {error && <ErrorBanner message={error} onDismiss={() => setError(null)} />}

      {filtered.length === 0 ? (
        <EmptyState
          title="Approval queue is empty"
          description="Verified repair candidates awaiting reviewer authorization appear in this inbox."
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* LEFT: Review Inbox Queue */}
          <aside className="lg:col-span-4 sh-panel divide-y divide-[#EEF1ED] dark:divide-[#27332E] max-h-[640px] overflow-y-auto">
            {filtered.map((r) => {
              const active = selected?.id === r.id;
              return (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => setSelectedId(r.id)}
                  className={`w-full text-left p-3.5 transition-colors ${
                    active ? "bg-[#EEF1ED] dark:bg-[#27332E]" : "hover:bg-[#F7F7F3] dark:hover:bg-[#27332E]/50"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[13px] font-semibold">{r.incident_code}</span>
                    <StatusBadge status={r.status} />
                  </div>
                  <div className="text-[12px] text-[#68736F] dark:text-[#A4B1AA] mt-1">
                    {r.service_name} · v{r.application_version}
                  </div>
                  <div className="mt-1.5 flex items-center justify-between text-[11px]">
                    <span className="font-mono">{r.candidate?.candidate_code || `Candidate #${r.candidate_id}`}</span>
                    <span>Risk: {r.risk_level} ({r.risk_score})</span>
                  </div>
                </button>
              );
            })}
          </aside>

          {/* RIGHT: Master-Detail Review Package */}
          {selected && (
            <section className="lg:col-span-8 sh-panel p-5 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-[#DFE4E0] dark:border-[#35433D]">
                <div>
                  <div className="flex items-center gap-2.5">
                    <h2 className="text-[18px] font-semibold font-mono">{selected.incident_code}</h2>
                    <StatusBadge status={selected.status} />
                    <StatusBadge status={`Risk ${selected.risk_level} (${selected.risk_score})`} />
                  </div>
                  <p className="text-[13px] text-[#68736F] dark:text-[#A4B1AA] mt-1">
                    Service: {selected.service_name} · Application v{selected.application_version}
                  </p>
                </div>

                <Link
                  to="/candidates"
                  className="sh-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-[12px]"
                >
                  <GitCompare className="h-3.5 w-3.5" /> Compare Candidates
                </Link>
              </div>

              {selected.candidate && (
                <div className="space-y-3">
                  <div className="text-[13px] font-semibold">
                    Candidate {selected.candidate.candidate_code} —{" "}
                    <span className="font-mono text-[#176B5B] dark:text-[#65B69D]">{selected.candidate.file_path}</span>
                  </div>
                  <p className="text-[13px] text-[#242927] dark:text-[#E9EFEB] leading-relaxed">
                    {selected.candidate.explanation}
                  </p>
                  {selected.candidate.diff && (
                    <pre className="p-3.5 rounded-[6px] bg-[#202925] text-[#E9EFEB] font-mono text-[12px] max-h-64 overflow-auto">
                      {selected.candidate.diff}
                    </pre>
                  )}
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-[12px]">
                <div className="p-3 rounded-[6px] bg-[#F7F7F3] dark:bg-[#161D1B] border border-[#DFE4E0] dark:border-[#35433D]">
                  <div className="font-semibold mb-1">Verification & Risk Context</div>
                  <p className="text-[#68736F] dark:text-[#A4B1AA]">
                    Deterministic Risk Score: <strong>{selected.risk_score}</strong> ({selected.risk_level}). Requires exact version & candidate hash alignment at deploy time.
                  </p>
                </div>
                <div className="p-3 rounded-[6px] bg-[#F7F7F3] dark:bg-[#161D1B] border border-[#DFE4E0] dark:border-[#35433D]">
                  <div className="font-semibold mb-1">Rollback Safeguard</div>
                  <p className="text-[#68736F] dark:text-[#A4B1AA]">
                    Pre-deployment snapshot point will be created automatically before applying any approved patch.
                  </p>
                </div>
              </div>

              <div className="space-y-2 pt-2 border-t border-[#DFE4E0] dark:border-[#35433D]">
                <label htmlFor="approval-comment" className="block text-[12px] font-medium">
                  Reviewer Decision Note
                </label>
                <textarea
                  id="approval-comment"
                  rows={2}
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder="Document review rationale or requested changes..."
                  className="sh-input w-full px-3 py-2 text-[13px]"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    setConfirmState({
                      decision: "approved",
                      deployImmediately: true,
                      label: "Approve & Deploy",
                      destructive: false,
                    })
                  }
                  className="sh-btn-primary inline-flex items-center gap-1.5 px-3.5 py-2 text-[13px]"
                >
                  <CheckCircle2 className="h-4 w-4" /> Approve & Deploy
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    setConfirmState({
                      decision: "approved",
                      deployImmediately: false,
                      label: "Approve Only",
                      destructive: false,
                    })
                  }
                  className="sh-btn-secondary px-3.5 py-2 text-[13px]"
                >
                  Approve Only
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    setConfirmState({
                      decision: "rejected",
                      deployImmediately: false,
                      label: "Reject Candidate",
                      destructive: true,
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[6px] bg-[#B64040] hover:bg-[#993333] text-white text-[13px] font-medium"
                >
                  <XCircle className="h-4 w-4" /> Reject
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => executeDecision("modification_requested", false)}
                  className="sh-btn-secondary px-3 py-2 text-[13px]"
                >
                  Request Changes
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => executeDecision("retest_requested", false)}
                  className="sh-btn-secondary px-3 py-2 text-[13px]"
                >
                  Request Retesting
                </button>
              </div>
            </section>
          )}
        </div>
      )}

      <ConfirmDialog
        open={confirmState !== null}
        title={confirmState?.label || "Confirm Review Action"}
        description={
          confirmState?.decision === "rejected"
            ? `Reject ${selected?.candidate?.candidate_code || "this candidate"} for ${selected?.incident_code}? Deployment will remain blocked.`
            : `Authorize ${selected?.candidate?.candidate_code || "this candidate"} for ${selected?.incident_code}${
                confirmState?.deployImmediately ? " and immediately initiate controlled deployment?" : "?"
              }`
        }
        confirmLabel={confirmState?.label}
        destructive={confirmState?.destructive}
        busy={busy}
        onCancel={() => setConfirmState(null)}
        onConfirm={() => confirmState && executeDecision(confirmState.decision, confirmState.deployImmediately)}
      />
    </div>
  );
};
