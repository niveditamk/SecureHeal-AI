import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { apiRequest } from "../../api/client";
import { EmptyState, ErrorBanner, LoadingSkeleton, StatusBadge } from "../../components/ui/Primitives";

export const CandidateComparisonPage: React.FC = () => {
  const [candidates, setCandidates] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiRequest<{ candidates: any[] }>("/api/candidates")
      .then((d) => setCandidates(d.candidates || []))
      .catch((e: any) => setError(e?.message || "Failed to load repair candidates."))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingSkeleton rows={5} />;

  const chartData = candidates.slice(0, 10).map((c) => ({
    name: c.candidate_code,
    score: Number(c.rank_score || 0),
  }));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#DFE4E0] dark:border-[#35433D]">
        <div>
          <h1 className="text-[24px] font-semibold tracking-tight">Candidate Comparison</h1>
          <p className="text-[13px] text-[#68736F] dark:text-[#A4B1AA] mt-0.5">
            Weighted ranking (30% Functional · 25% Regression · 20% Policy · 15% Performance · 10% Maintainability).
          </p>
        </div>
        <Link to="/repairs" className="sh-btn-secondary px-3 py-1.5 text-[13px]">
          Open Code Review
        </Link>
      </div>

      {error && <ErrorBanner message={error} onDismiss={() => setError(null)} />}

      {candidates.length === 0 ? (
        <EmptyState
          title="No candidates available"
          description="Run an incident workflow to generate and score up to three eligible repair candidates."
        />
      ) : (
        <>
          <div className="sh-panel p-4 h-64">
            <h2 className="text-[15px] font-semibold mb-2">Composite Candidate Rank Scores</h2>
            <ResponsiveContainer width="100%" height="88%">
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#DFE4E0" opacity={0.5} />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: "#68736F" }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: "#68736F" }} />
                <Tooltip />
                <Bar dataKey="score" name="Rank Score" fill="#176B5B" radius={[4, 4, 0, 0]} isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="sh-panel overflow-x-auto">
            <table className="w-full text-left text-[13px]">
              <thead className="bg-[#EEF1ED] dark:bg-[#27332E] text-[12px] text-[#68736F] dark:text-[#A4B1AA]">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Candidate</th>
                  <th className="px-4 py-2.5 font-medium">Target File</th>
                  <th className="px-4 py-2.5 font-medium">Eligibility</th>
                  <th className="px-4 py-2.5 font-medium">Status</th>
                  <th className="px-4 py-2.5 font-medium">Rank Score</th>
                  <th className="px-4 py-2.5 font-medium">Model</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF1ED] dark:divide-[#27332E]">
                {candidates.map((c) => (
                  <tr key={c.id} className="hover:bg-[#F7F7F3] dark:hover:bg-[#27332E]/50">
                    <td className="px-4 py-2.5 font-mono font-semibold">{c.candidate_code}</td>
                    <td className="px-4 py-2.5 font-mono text-[12px]">{c.file_path}</td>
                    <td className="px-4 py-2.5">
                      <StatusBadge status={c.eligible ? "eligible" : "ineligible"} />
                    </td>
                    <td className="px-4 py-2.5"><StatusBadge status={c.status} /></td>
                    <td className="px-4 py-2.5 font-mono font-semibold">{c.rank_score ?? "N/A"}</td>
                    <td className="px-4 py-2.5 text-[12px] text-[#68736F] dark:text-[#A4B1AA]">
                      {c.model_identifier || "deterministic"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
};
