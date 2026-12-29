import React from "react";
import { AlertCircle, Inbox } from "lucide-react";

export const StatusBadge: React.FC<{ status?: string | null }> = ({ status }) => {
  const s = (status || "unknown").toLowerCase();
  let cls = "bg-stone-100 text-stone-700 border-stone-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700";
  if (["healthy", "passed", "approved", "deployed", "completed", "verified", "low", "ok", "eligible"].includes(s)) {
    cls = "bg-emerald-500/10 text-emerald-700 border-emerald-500/30 dark:text-emerald-300";
  } else if (["pending", "pending_approval", "investigating", "degraded", "running", "medium", "paused_for_approval"].includes(s)) {
    cls = "bg-amber-500/10 text-amber-700 border-amber-500/30 dark:text-amber-300";
  } else if (["failed", "rejected", "critical", "unhealthy", "error", "rolled_back", "unreachable", "high", "rollback_failed", "ineligible"].includes(s)) {
    cls = "bg-rose-500/10 text-rose-700 border-rose-500/30 dark:text-rose-300";
  } else if (["detected", "registered", "generated"].includes(s)) {
    cls = "bg-cyan-500/10 text-cyan-700 border-cyan-500/30 dark:text-cyan-300";
  }
  return (
    <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border text-[11px] font-mono font-medium ${cls}`}>
      <span className="h-1.5 w-1.5 rounded-full bg-current opacity-80" />
      {status || "unknown"}
    </span>
  );
};

export const MetricCard: React.FC<{
  label: string;
  value: string | number;
  subtext?: string;
  icon?: React.ReactNode;
}> = ({ label, value, subtext, icon }) => (
  <div className="rounded-xl border border-stone-200/90 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-4 transition-colors hover:border-teal-600/40">
    <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-stone-500 dark:text-slate-400">
      <span>{label}</span>
      <span className="p-1.5 rounded-lg bg-stone-100 dark:bg-slate-800">{icon}</span>
    </div>
    <div className="mt-2.5 text-2xl font-bold tracking-tight tabular-nums text-stone-900 dark:text-slate-100">
      {value}
    </div>
    {subtext && <div className="mt-1 text-xs text-stone-500 dark:text-slate-400">{subtext}</div>}
  </div>
);

export const LoadingSkeleton: React.FC<{ rows?: number }> = ({ rows = 4 }) => (
  <div className="space-y-3 animate-pulse">
    {Array.from({ length: rows }).map((_, i) => (
      <div key={i} className="h-14 rounded-xl bg-stone-200/70 dark:bg-slate-800" />
    ))}
  </div>
);

export const EmptyState: React.FC<{ title: string; description: string; action?: React.ReactNode }> = ({
  title,
  description,
  action,
}) => (
  <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-stone-300 dark:border-slate-700 bg-white/70 dark:bg-slate-900/50 p-10 text-center">
    <Inbox className="h-8 w-8 text-stone-400 mb-3" />
    <h3 className="text-sm font-semibold text-stone-900 dark:text-slate-100">{title}</h3>
    <p className="mt-1 text-xs text-stone-500 dark:text-slate-400 max-w-md">{description}</p>
    {action && <div className="mt-4">{action}</div>}
  </div>
);

export const ErrorBanner: React.FC<{ message: string; onDismiss?: () => void }> = ({ message, onDismiss }) => (
  <div className="flex items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 dark:border-rose-900 dark:bg-rose-950/40 px-4 py-3 text-xs text-rose-700 dark:text-rose-300">
    <div className="flex items-center gap-2">
      <AlertCircle className="h-4 w-4 shrink-0" />
      <span>{message}</span>
    </div>
    {onDismiss && (
      <button onClick={onDismiss} className="font-mono underline">
        Dismiss
      </button>
    )}
  </div>
);
