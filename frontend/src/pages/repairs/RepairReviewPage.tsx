import React, { useCallback, useEffect, useMemo, useState } from "react";
import { DiffEditor, loader } from "@monaco-editor/react";
import * as monaco from "monaco-editor";
import editorWorker from "monaco-editor/editor/editor.worker?worker";
import {
  CheckCircle2,
  FileCode2,
  Maximize2,
  Minimize2,
  Play,
  XCircle,
} from "lucide-react";

// Bundle Monaco locally so Repair Code Review works instantaneously offline without CDN requests
if (typeof self !== "undefined" && !(self as any).MonacoEnvironment) {
  (self as any).MonacoEnvironment = {
    getWorker() {
      return new editorWorker();
    },
  };
}
loader.config({ monaco });
import { apiRequest } from "../../api/client";
import {
  ConfirmDialog,
  CopyButton,
  EmptyState,
  ErrorBanner,
  LoadingSkeleton,
  StatusBadge,
  useToast,
} from "../../components/ui/Primitives";
import { useAuth } from "../../context/AuthContext";

export const RepairReviewPage: React.FC = () => {
  const { darkMode } = useAuth();
  const { notify } = useToast();

  const [candidates, setCandidates] = useState<any[]>([]);
  const [approvals, setApprovals] = useState<any[]>([]);
  const [verifications, setVerifications] = useState<any[]>([]);
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [splitDiff, setSplitDiff] = useState(true);
  const [fullscreen, setFullscreen] = useState(false);
  const [comment, setComment] = useState("");
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState(false);
  const [confirmDecision, setConfirmDecision] = useState<"approved" | "rejected" | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [cRes, aRes, vRes] = await Promise.allSettled([
        apiRequest<{ candidates: any[] }>("/api/candidates"),
        apiRequest<{ approval_requests: any[] }>("/api/approvals"),
        apiRequest<{ results: any[] }>("/api/verification"),
      ]);
      if (cRes.status === "fulfilled") setCandidates(cRes.value.candidates || []);
      if (aRes.status === "fulfilled") setApprovals(aRes.value.approval_requests || []);
      if (vRes.status === "fulfilled") setVerifications(vRes.value.results || []);
    } catch (err: any) {
      setError(err?.message || "Failed to load repair candidates.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const selected = candidates[selectedIdx] || null;
  const linkedApproval = useMemo(
    () => (selected ? approvals.find((a) => a.candidate_id === selected.id) : null),
    [approvals, selected]
  );
  const linkedVer = useMemo(
    () => (selected ? verifications.find((v) => v.candidate_id === selected.id) : null),
    [verifications, selected]
  );

  const runVerification = async () => {
    if (!selected) return;
    setBusyAction(true);
    try {
      await apiRequest(`/api/verification/${selected.id}/run`, { method: "POST" });
      notify(`Verification executed for ${selected.candidate_code}.`, "success");
      load();
    } catch (err: any) {
      notify(err?.message || "Verification failed.", "error");
    } finally {
      setBusyAction(false);
    }
  };

  const submitDecision = async (decision: "approved" | "rejected" | "modification_requested") => {
    if (!linkedApproval) {
      notify("No approval package exists yet for this candidate. Verify the candidate first.", "error");
      setConfirmDecision(null);
      return;
    }
    setBusyAction(true);
    try {
      const res = await apiRequest<{ reviewer: string }>(`/api/approvals/${linkedApproval.id}/decide`, {
        method: "POST",
        body: JSON.stringify({
          decision,
          comment: comment || `Reviewed in Repair Code Review (${decision})`,
          deploy_immediately: false,
        }),
      });
      notify(`Recorded '${decision}' by ${res.reviewer}.`, "success");
      setComment("");
      setConfirmDecision(null);
      load();
    } catch (err: any) {
      notify(err?.message || "Unable to submit review decision.", "error");
    } finally {
      setBusyAction(false);
    }
  };

  if (loading) return <LoadingSkeleton rows={6} />;

  return (
    <div className="space-y-4 pb-20">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#DFE4E0] dark:border-[#35433D]">
        <div>
          <h1 className="text-[24px] font-semibold tracking-tight">Repair Code Review</h1>
          <p className="text-[13px] text-[#68736F] dark:text-[#A4B1AA] mt-0.5">
            Inspect original vs proposed changes, review verification checks, and submit human sign-off.
          </p>
        </div>

        {selected && (
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-[6px] border border-[#DFE4E0] dark:border-[#35433D] bg-[#FFFFFF] dark:bg-[#202925] p-0.5">
              <button
                type="button"
                onClick={() => setSplitDiff(true)}
                className={`px-2.5 py-1 rounded-[4px] text-[12px] ${
                  splitDiff ? "bg-[#EEF1ED] dark:bg-[#27332E] font-medium" : "text-[#68736F]"
                }`}
              >
                Split Diff
              </button>
              <button
                type="button"
                onClick={() => setSplitDiff(false)}
                className={`px-2.5 py-1 rounded-[4px] text-[12px] ${
                  !splitDiff ? "bg-[#EEF1ED] dark:bg-[#27332E] font-medium" : "text-[#68736F]"
                }`}
              >
                Unified Diff
              </button>
            </div>
            <CopyButton text={selected.patched_code || ""} label="Copy Proposed" />
            <button
              type="button"
              onClick={() => setFullscreen((f) => !f)}
              className="sh-btn-secondary inline-flex items-center gap-1 px-2.5 py-1 text-[12px]"
            >
              {fullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
              <span>{fullscreen ? "Exit Fullscreen" : "Fullscreen"}</span>
            </button>
          </div>
        )}
      </div>

      {error && <ErrorBanner message={error} onDismiss={() => setError(null)} />}

      {candidates.length === 0 ? (
        <EmptyState
          title="No repair candidates awaiting review"
          description="Run a diagnostic workflow on an incident to generate verified code repair candidates."
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* LEFT: Changed File Tree & Candidate Selector */}
          {!fullscreen && (
            <aside className="lg:col-span-3 sh-panel p-3 space-y-2 max-h-[600px] overflow-y-auto">
              <div className="text-[12px] font-semibold text-[#68736F] dark:text-[#A4B1AA] px-1">
                Candidates & Changed Files ({candidates.length})
              </div>
              {candidates.map((c, idx) => {
                const active = idx === selectedIdx;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setSelectedIdx(idx)}
                    className={`w-full text-left p-2.5 rounded-[6px] border text-[12px] transition-colors ${
                      active
                        ? "border-[#176B5B] bg-[#EEF1ED] dark:bg-[#27332E]"
                        : "border-[#DFE4E0] dark:border-[#35433D] hover:bg-[#F7F7F3] dark:hover:bg-[#27332E]/50"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-semibold">{c.candidate_code}</span>
                      <StatusBadge status={c.status} />
                    </div>
                    <div className="mt-1.5 flex items-center gap-1.5 text-[#242927] dark:text-[#E9EFEB] font-mono text-[11px] truncate">
                      <FileCode2 className="h-3.5 w-3.5 text-[#176B5B] dark:text-[#65B69D] shrink-0" />
                      <span className="truncate">{c.file_path}</span>
                    </div>
                    <div className="mt-1 text-[11px] text-[#68736F] dark:text-[#A4B1AA]">
                      Rank {c.rank_score ?? "N/A"} · {c.eligible ? "Eligible" : "Ineligible"}
                    </div>
                  </button>
                );
              })}
            </aside>
          )}

          {/* CENTER: Monaco Side-by-Side / Unified Code Review */}
          <section className={`${fullscreen ? "lg:col-span-12" : "lg:col-span-6"} sh-panel overflow-hidden`}>
            <div className="px-4 py-2.5 border-b border-[#DFE4E0] dark:border-[#35433D] flex flex-wrap items-center justify-between gap-2 text-[12px]">
              <div className="font-mono font-medium">
                {selected?.file_path}{" "}
                <span className="text-[#68736F] dark:text-[#A4B1AA]">
                  ({selected?.candidate_code} · v{selected?.application_version})
                </span>
              </div>
              <div className="flex items-center gap-2">
                <StatusBadge status={selected?.eligible ? "eligible" : "ineligible"} />
                {linkedVer && <StatusBadge status={linkedVer.status} />}
              </div>
            </div>
            <DiffEditor
              height={fullscreen ? "72vh" : "520px"}
              language={selected?.file_path?.endsWith(".java") ? "java" : "python"}
              original={selected?.original_code || ""}
              modified={selected?.patched_code || ""}
              theme={darkMode ? "vs-dark" : "vs-light"}
              options={{
                readOnly: true,
                renderSideBySide: splitDiff,
                minimap: { enabled: false },
                fontSize: 13,
                fontFamily: "IBM Plex Mono, monospace",
              }}
            />
          </section>

          {/* RIGHT: Contextual Repair Metadata & Evidence */}
          {!fullscreen && selected && (
            <aside className="lg:col-span-3 sh-panel p-4 space-y-4 text-[12px]">
              <div>
                <h2 className="text-[14px] font-semibold">Repair Context</h2>
                <p className="mt-1.5 text-[13px] text-[#242927] dark:text-[#E9EFEB] leading-relaxed">
                  {selected.explanation}
                </p>
              </div>

              <dl className="space-y-2 border-t border-[#EEF1ED] dark:border-[#27332E] pt-3">
                <div className="flex justify-between gap-2">
                  <dt className="text-[#68736F] dark:text-[#A4B1AA]">Model</dt>
                  <dd className="font-mono">{selected.model_identifier || "deterministic"}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-[#68736F] dark:text-[#A4B1AA]">Rank Score</dt>
                  <dd className="font-mono font-semibold">{selected.rank_score ?? "N/A"}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-[#68736F] dark:text-[#A4B1AA]">Risk Gate</dt>
                  <dd>{linkedApproval ? `${linkedApproval.risk_level} (${linkedApproval.risk_score})` : "Pending verification"}</dd>
                </div>
                <div>
                  <dt className="text-[#68736F] dark:text-[#A4B1AA]">Artifact Hash</dt>
                  <dd className="font-mono text-[11px] truncate mt-0.5">{selected.code_hash}</dd>
                </div>
              </dl>

              {linkedVer && (
                <div className="border-t border-[#EEF1ED] dark:border-[#27332E] pt-3 space-y-1.5">
                  <div className="font-semibold">Verification Evidence</div>
                  <div>
                    Tests: <strong className="font-mono">{linkedVer.passed_tests}/{linkedVer.total_tests} passed</strong> (exit {linkedVer.exit_status})
                  </div>
                  <div className="text-[#68736F] dark:text-[#A4B1AA]">
                    Duration: {linkedVer.duration_ms} ms
                  </div>
                </div>
              )}

              <div className="border-t border-[#EEF1ED] dark:border-[#27332E] pt-3 space-y-1.5">
                <label htmlFor="review-note" className="block font-semibold">
                  Reviewer Comment
                </label>
                <textarea
                  id="review-note"
                  rows={3}
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder="Enter review findings or requested changes..."
                  className="sh-input w-full px-2.5 py-2 text-[12px]"
                />
              </div>
            </aside>
          )}
        </div>
      )}

      {/* Sticky Bottom Action Bar */}
      {selected && (
        <div className="fixed bottom-0 left-0 right-0 z-20 bg-[#FFFFFF] dark:bg-[#202925] border-t border-[#DFE4E0] dark:border-[#35433D] px-4 lg:px-6 py-3 shadow-sm">
          <div className="max-w-[1600px] mx-auto flex flex-wrap items-center justify-between gap-3">
            <div className="text-[12px] text-[#68736F] dark:text-[#A4B1AA]">
              Reviewing <span className="font-mono font-semibold text-[#242927] dark:text-[#E9EFEB]">{selected.candidate_code}</span> ·{" "}
              {linkedApproval ? `Approval #${linkedApproval.id} (${linkedApproval.status})` : "No approval request queued"}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={busyAction}
                onClick={() => submitDecision("modification_requested")}
                className="sh-btn-secondary px-3 py-1.5 text-[12px]"
              >
                Request Changes
              </button>
              <button
                type="button"
                disabled={busyAction}
                onClick={runVerification}
                className="sh-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-[12px]"
              >
                <Play className="h-3.5 w-3.5" /> Run Verification
              </button>
              <button
                type="button"
                disabled={busyAction}
                onClick={() => setConfirmDecision("rejected")}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] bg-[#B64040] hover:bg-[#993333] text-white text-[12px] font-medium"
              >
                <XCircle className="h-3.5 w-3.5" /> Reject
              </button>
              <button
                type="button"
                disabled={busyAction}
                onClick={() => setConfirmDecision("approved")}
                className="sh-btn-primary inline-flex items-center gap-1.5 px-3.5 py-1.5 text-[12px]"
              >
                <CheckCircle2 className="h-3.5 w-3.5" /> Approve
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={confirmDecision !== null}
        title={confirmDecision === "approved" ? "Confirm Candidate Approval" : "Confirm Candidate Rejection"}
        description={
          confirmDecision === "approved"
            ? `Approve ${selected?.candidate_code} (${selected?.file_path}) for controlled deployment? Any subsequent edit invalidates this signature.`
            : `Reject ${selected?.candidate_code}? Deployment will remain blocked and feedback will be persisted.`
        }
        confirmLabel={confirmDecision === "approved" ? "Confirm Approval" : "Confirm Rejection"}
        destructive={confirmDecision === "rejected"}
        busy={busyAction}
        onCancel={() => setConfirmDecision(null)}
        onConfirm={() => confirmDecision && submitDecision(confirmDecision)}
      />
    </div>
  );
};
