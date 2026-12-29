import React, { createContext, useCallback, useContext, useState } from "react";
import { AlertCircle, Check, CheckCircle2, Copy, Inbox, X } from "lucide-react";

/* ---------------- Toast Notifications ---------------- */

interface ToastItem {
  id: number;
  kind: "success" | "error" | "info";
  message: string;
}

interface ToastContextValue {
  notify: (message: string, kind?: "success" | "error" | "info") => void;
}

const ToastContext = createContext<ToastContextValue>({ notify: () => {} });

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const notify = useCallback((message: string, kind: "success" | "error" | "info" = "info") => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, kind, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4200);
  }, []);

  return (
    <ToastContext.Provider value={{ notify }}>
      {children}
      <div
        aria-live="polite"
        className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm w-full pointer-events-none px-4 sm:px-0"
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`pointer-events-auto flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-[8px] border text-xs shadow-sm transition-all duration-150 ${
              t.kind === "success"
                ? "bg-[#FFFFFF] dark:bg-[#202925] border-[#247653] text-[#247653] dark:text-[#65B69D]"
                : t.kind === "error"
                ? "bg-[#FFFFFF] dark:bg-[#202925] border-[#B64040] text-[#B64040]"
                : "bg-[#FFFFFF] dark:bg-[#202925] border-[#DFE4E0] dark:border-[#35433D] text-[#242927] dark:text-[#E9EFEB]"
            }`}
          >
            <div className="flex items-center gap-2">
              {t.kind === "success" ? (
                <CheckCircle2 className="h-4 w-4 shrink-0" />
              ) : t.kind === "error" ? (
                <AlertCircle className="h-4 w-4 shrink-0" />
              ) : null}
              <span>{t.message}</span>
            </div>
            <button
              onClick={() => setToasts((p) => p.filter((x) => x.id !== t.id))}
              aria-label="Dismiss notification"
              className="opacity-70 hover:opacity-100"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
};

export const useToast = () => useContext(ToastContext);

/* ---------------- Status Badges ---------------- */

export const StatusBadge: React.FC<{ status?: string | null }> = ({ status }) => {
  const raw = status || "unknown";
  const s = raw.toLowerCase();

  let cls =
    "bg-[#EEF1ED] text-[#68736F] border-[#DFE4E0] dark:bg-[#27332E] dark:text-[#A4B1AA] dark:border-[#35433D]";
  let dot = "bg-[#68736F]";

  if (["healthy", "passed", "approved", "deployed", "completed", "verified", "low", "ok", "eligible", "active"].includes(s)) {
    cls =
      "bg-[#247653]/10 text-[#247653] border-[#247653]/25 dark:bg-[#65B69D]/10 dark:text-[#65B69D] dark:border-[#65B69D]/30";
    dot = "bg-[#247653] dark:bg-[#65B69D]";
  } else if (["pending", "pending_approval", "investigating", "degraded", "running", "medium", "paused_for_approval", "retest_requested", "modification_requested"].includes(s)) {
    cls =
      "bg-[#C66A28]/10 text-[#C66A28] border-[#C66A28]/25 dark:text-[#E59862] dark:border-[#C66A28]/40";
    dot = "bg-[#C66A28]";
  } else if (["failed", "rejected", "critical", "unhealthy", "error", "rolled_back", "unreachable", "high", "rollback_failed", "ineligible", "disabled"].includes(s)) {
    cls =
      "bg-[#B64040]/10 text-[#B64040] border-[#B64040]/25 dark:text-[#E47979] dark:border-[#B64040]/40";
    dot = "bg-[#B64040]";
  } else if (["detected", "registered", "generated", "isolated_test_replica"].includes(s)) {
    cls =
      "bg-[#38678A]/10 text-[#38678A] border-[#38678A]/25 dark:text-[#7BB0D8] dark:border-[#38678A]/40";
    dot = "bg-[#38678A]";
  }

  return (
    <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[6px] border text-[12px] font-medium ${cls}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${dot}`} />
      <span>{raw}</span>
    </span>
  );
};

/* ---------------- Loading, Empty, Error ---------------- */

export const LoadingSkeleton: React.FC<{ rows?: number }> = ({ rows = 4 }) => (
  <div className="space-y-2.5 animate-pulse">
    {Array.from({ length: rows }).map((_, i) => (
      <div key={i} className="h-11 rounded-[8px] bg-[#EEF1ED] dark:bg-[#27332E]" />
    ))}
  </div>
);

export const EmptyState: React.FC<{
  title: string;
  description: string;
  action?: React.ReactNode;
}> = ({ title, description, action }) => (
  <div className="flex flex-col items-center justify-center rounded-[8px] border border-dashed border-[#DFE4E0] dark:border-[#35433D] bg-[#FFFFFF] dark:bg-[#202925] py-10 px-6 text-center">
    <Inbox className="h-7 w-7 text-[#68736F] dark:text-[#A4B1AA] mb-2.5" />
    <h3 className="text-[15px] font-semibold text-[#242927] dark:text-[#E9EFEB]">{title}</h3>
    <p className="mt-1 text-[13px] text-[#68736F] dark:text-[#A4B1AA] max-w-md">{description}</p>
    {action && <div className="mt-4">{action}</div>}
  </div>
);

export const ErrorBanner: React.FC<{ message: string; onDismiss?: () => void }> = ({
  message,
  onDismiss,
}) => (
  <div className="flex items-center justify-between gap-3 rounded-[8px] border border-[#B64040]/40 bg-[#B64040]/10 px-4 py-2.5 text-[13px] text-[#B64040] dark:text-[#E47979]">
    <div className="flex items-center gap-2">
      <AlertCircle className="h-4 w-4 shrink-0" />
      <span>{message}</span>
    </div>
    {onDismiss && (
      <button onClick={onDismiss} className="text-xs font-medium underline">
        Dismiss
      </button>
    )}
  </div>
);

/* ---------------- Copy Button ---------------- */

export const CopyButton: React.FC<{ text: string; label?: string }> = ({ text, label = "Copy" }) => {
  const [copied, setCopied] = useState(false);
  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // clipboard blocked
    }
  };
  return (
    <button
      type="button"
      onClick={handleCopy}
      className="sh-btn-secondary inline-flex items-center gap-1.5 px-2.5 py-1 text-xs"
    >
      {copied ? <Check className="h-3.5 w-3.5 text-[#247653]" /> : <Copy className="h-3.5 w-3.5" />}
      <span>{copied ? "Copied" : label}</span>
    </button>
  );
};

/* ---------------- Confirmation Dialog ---------------- */

export const ConfirmDialog: React.FC<{
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  destructive?: boolean;
  busy?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}> = ({
  open,
  title,
  description,
  confirmLabel = "Confirm",
  destructive = false,
  busy = false,
  onCancel,
  onConfirm,
}) => {
  if (!open) return null;
  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4"
    >
      <div className="w-full max-w-md rounded-[10px] border border-[#DFE4E0] dark:border-[#35433D] bg-[#FFFFFF] dark:bg-[#202925] p-5 shadow-md space-y-4">
        <div className="flex items-start justify-between gap-3">
          <h3 className="text-[17px] font-semibold text-[#242927] dark:text-[#E9EFEB]">{title}</h3>
          <button onClick={onCancel} aria-label="Close dialog" className="text-[#68736F] hover:text-[#242927]">
            <X className="h-4 w-4" />
          </button>
        </div>
        <p className="text-[13px] text-[#68736F] dark:text-[#A4B1AA] leading-relaxed">{description}</p>
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onCancel} className="sh-btn-secondary px-3.5 py-1.5 text-[13px]">
            Cancel
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onConfirm}
            className={`px-3.5 py-1.5 text-[13px] font-medium text-white rounded-[6px] disabled:opacity-50 ${
              destructive ? "bg-[#B64040] hover:bg-[#993333]" : "bg-[#176B5B] hover:bg-[#125649]"
            }`}
          >
            {busy ? "Processing..." : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};

/* ---------------- Slide-over Side Drawer ---------------- */

export const SideDrawer: React.FC<{
  open: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: React.ReactNode;
}> = ({ open, title, subtitle, onClose, children }) => {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-black/35">
      <div className="w-full max-w-xl bg-[#FFFFFF] dark:bg-[#202925] border-l border-[#DFE4E0] dark:border-[#35433D] h-full flex flex-col shadow-lg">
        <div className="px-5 py-4 border-b border-[#DFE4E0] dark:border-[#35433D] flex items-start justify-between gap-3">
          <div>
            <h2 className="text-[17px] font-semibold text-[#242927] dark:text-[#E9EFEB]">{title}</h2>
            {subtitle && <p className="text-[12px] text-[#68736F] dark:text-[#A4B1AA] mt-0.5">{subtitle}</p>}
          </div>
          <button
            onClick={onClose}
            aria-label="Close drawer"
            className="p-1.5 rounded-[6px] hover:bg-[#EEF1ED] dark:hover:bg-[#27332E]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-5">{children}</div>
      </div>
    </div>
  );
};
