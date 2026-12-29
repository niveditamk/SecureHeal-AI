import React from "react";
import { AlertCircle, Inbox } from "lucide-react";

export const StatusBadge: React.FC<{ status?: string | null }> = ({ status }) => {
  const s = (status || "unknown").toLowerCase();
  let cls = "bg-slate-100 text-slate-700 dark:bg-slate-700 dark:text-slate-200";
  if (["healthy", "passed", "approved", "deployed", "completed", "verified", "low", "ok"].includes(s)) {
    cls = "bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800";
  } else if (["pending", "pending_approval", "investigating", "degraded", "running", "medium", "paused_for_approval"].includes(s)) {
    cls = "bg-amber-50 text-amber-700 border border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800";
  } else if (["failed", "rejected", "critical", "unhealthy", "error", "rolled_back", "unreachable", "high", "rollback_failed"].includes(s)) {
    cls = "bg-red-50 text-red-700 border border-red-200 dark:bg-red-950/50 dark:text-red-300 dark:border-red-800";
  } else if (["detected", "registered", "generated"].includes(s)) {
    cls = "bg-sky-50 text-sky-700 border border-sky-200 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-800";
  }
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${cls}`}>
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
  <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-4 shadow-sm">
    <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
      <span>{label}</span>
      {icon}
    </div>
    <div className="mt-2 text-2xl font-semibold text-slate-900 dark:text-slate-100">{value}</div>
    {subtext && <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">{subtext}</div>}
  </div>
);

export const LoadingSkeleton: React.FC<{ rows?: number }> = ({ rows = 4 }) => (
  <div className="space-y-3 animate-pulse">
    {Array.from({ length: rows }).map((_, i) => (
      <div key={i} className="h-12 rounded-lg bg-slate-200 dark:bg-slate-700" />
    ))}
  </div>
);

export const EmptyState: React.FC<{ title: string; description: string; action?: React.ReactNode }> = ({
  title,
  description,
  action,
}) => (
  <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800/50 p-10 text-center">
    <Inbox className="h-9 w-9 text-slate-400 mb-3" />
    <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{title}</h3>
    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 max-w-md">{description}</p>
    {action && <div className="mt-4">{action}</div>}
  </div>
);

export const ErrorBanner: React.FC<{ message: string; onDismiss?: () => void }> = ({ message, onDismiss }) => (
  <div className="flex items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50 dark:border-red-800 dark:bg-red-950/40 px-4 py-3 text-sm text-red-700 dark:text-red-300">
    <div className="flex items-center gap-2">
      <AlertCircle className="h-4 w-4 shrink-0" />
      <span>{message}</span>
    </div>
    {onDismiss && (
      <button onClick={onDismiss} className="text-xs underline">
        Dismiss
      </button>
    )}
  </div>
);
