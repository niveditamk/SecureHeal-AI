import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowRight, CheckCircle2, Lock, Shield, Terminal, Cpu, GitBranch } from "lucide-react";
import { apiRequest } from "../api/client";
import { useAuth } from "../context/AuthContext";
import { ErrorBanner } from "../components/UiPrimitives";

const QUICK_ROLES = [
  { label: "Admin", user: "admin", pass: "Admin@SecureHeal1!" },
  { label: "Reviewer", user: "reviewer", pass: "Reviewer@SecureHeal1!" },
  { label: "Developer", user: "developer", pass: "Dev@SecureHeal1!" },
  { label: "Researcher", user: "researcher", pass: "Research@SecureHeal1!" },
  { label: "Viewer", user: "viewer", pass: "Viewer@SecureHeal1!" },
];

export const LoginPage: React.FC = () => {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [mode, setMode] = useState<"login" | "register" | "recover">("login");
  const [username, setUsername] = useState("admin");
  const [email, setEmail] = useState("");
  const [fullName, setFullName] = useState("");
  const [password, setPassword] = useState("Admin@SecureHeal1!");
  const [resetToken, setResetToken] = useState("");
  const [issuedTokenHint, setIssuedTokenHint] = useState("");
  const [healthInfo, setHealthInfo] = useState<any>(null);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    fetch("/ready")
      .then((r) => r.json())
      .then(setHealthInfo)
      .catch(() => {});
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setInfo("");
    setBusy(true);
    try {
      if (mode === "login") {
        await login(username.trim(), password);
        navigate("/");
      } else if (mode === "register") {
        if (password.length < 8) throw new Error("Password must be at least 8 characters");
        await apiRequest("/api/auth/register", {
          method: "POST",
          body: JSON.stringify({ username: username.trim(), email: email.trim(), full_name: fullName.trim(), password }),
        });
        setInfo("Account created with Read-only Viewer permissions.");
        setMode("login");
      } else {
        if (!resetToken) {
          const res = await apiRequest<{ dev_reset_token?: string }>("/api/auth/recover", {
            method: "POST",
            body: JSON.stringify({ email: email.trim() }),
          });
          setInfo("Recovery token issued (valid 30 minutes).");
          if (res.dev_reset_token) setIssuedTokenHint(res.dev_reset_token);
        } else {
          await apiRequest("/api/auth/reset-password", {
            method: "POST",
            body: JSON.stringify({ email: email.trim(), reset_token: resetToken.trim(), new_password: password }),
          });
          setInfo("Password updated. Sign in below.");
          setMode("login");
        }
      }
    } catch (err: any) {
      setError(err.message || "Authentication failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12 bg-[#f6f7f4] dark:bg-[#0b111a] text-stone-900 dark:text-slate-100">
      {/* Left Architectural Blueprint Showcase */}
      <div className="lg:col-span-7 blueprint-grid border-b lg:border-b-0 lg:border-r border-stone-200 dark:border-slate-800 p-8 lg:p-14 flex flex-col justify-between">
        <div>
          <div className="inline-flex items-center gap-2.5 px-3 py-1.5 rounded-full border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono">
            <Shield className="h-4 w-4 text-teal-600" />
            <span>SECUREHEAL-AI WORKBENCH</span>
            {healthInfo?.ready && (
              <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                • READY ({healthInfo.database?.backend})
              </span>
            )}
          </div>

          <h1 className="mt-8 text-3xl lg:text-4xl font-bold tracking-tight leading-tight max-w-2xl">
            Explainable Multi-Agent Self-Healing for Cloud-Native Services.
          </h1>
          <p className="mt-4 text-sm text-stone-600 dark:text-slate-400 max-w-xl leading-relaxed">
            Causal root-cause investigation, knowledge-graph grounding, isolated 13-stage replica verification,
            SHA-256 hash-bound human approval, and verified snapshot rollback in one unified engineering deck.
          </p>

          <div className="mt-10 grid grid-cols-1 sm:grid-cols-3 gap-4 max-w-2xl">
            <div className="rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <Terminal className="h-5 w-5 text-teal-600 mb-2" />
              <div className="text-xs font-semibold">6-Agent LangGraph</div>
              <div className="text-[11px] text-stone-500 mt-1">Detection, RCA, Context, Repair, Verification & Governance</div>
            </div>
            <div className="rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <Cpu className="h-5 w-5 text-teal-600 mb-2" />
              <div className="text-xs font-semibold">Isolated Replicas</div>
              <div className="text-[11px] text-stone-500 mt-1">Real pytest + ephemeral /health probing before review</div>
            </div>
            <div className="rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <GitBranch className="h-5 w-5 text-teal-600 mb-2" />
              <div className="text-xs font-semibold">Hash-Bound Approval</div>
              <div className="text-[11px] text-stone-500 mt-1">RBAC reviewer sign-off + snapshot rollback protection</div>
            </div>
          </div>
        </div>

        <div className="mt-10 flex flex-wrap items-center gap-3 text-[11px] font-mono text-stone-500">
          <span className="inline-flex items-center gap-1"><CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" /> 25-Table Persistence</span>
          <span>•</span>
          <span>NetworkX Epistemic KG</span>
          <span>•</span>
          <span>ChromaDB RAG</span>
          <span>•</span>
          <span>20 Research Scenarios</span>
        </div>
      </div>

      {/* Right Sign-In Panel */}
      <div className="lg:col-span-5 flex items-center justify-center p-8 lg:p-12 bg-white dark:bg-[#0f1722]">
        <div className="w-full max-w-sm space-y-6">
          <div>
            <h2 className="text-xl font-bold tracking-tight">Operator Sign In</h2>
            <p className="text-xs text-stone-500 dark:text-slate-400 mt-1">
              Authenticate with your RBAC role to access the SecureHeal-AI deck.
            </p>
          </div>

          <div className="flex gap-1 p-1 rounded-xl bg-stone-100 dark:bg-slate-900 text-xs">
            {(["login", "register", "recover"] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMode(m)}
                className={`flex-1 py-1.5 rounded-lg font-medium capitalize transition-colors ${
                  mode === m ? "bg-white dark:bg-slate-800 shadow-sm text-stone-900 dark:text-white" : "text-stone-500"
                }`}
              >
                {m}
              </button>
            ))}
          </div>

          {error && <ErrorBanner message={error} onDismiss={() => setError("")} />}
          {info && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 dark:bg-emerald-950/40 dark:border-emerald-800 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-300">
              {info}
              {issuedTokenHint && <div className="mt-1 font-mono">Reset Token: {issuedTokenHint}</div>}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode !== "recover" && (
              <div>
                <label className="block text-xs font-semibold mb-1">Username</label>
                <input
                  type="text"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-stone-300 dark:border-slate-700 bg-transparent focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>
            )}

            {(mode === "register" || mode === "recover") && (
              <div>
                <label className="block text-xs font-semibold mb-1">Email</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-stone-300 dark:border-slate-700 bg-transparent focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>
            )}

            {mode === "register" && (
              <div>
                <label className="block text-xs font-semibold mb-1">Full Name</label>
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-stone-300 dark:border-slate-700 bg-transparent"
                />
              </div>
            )}

            {mode === "recover" && (
              <div>
                <label className="block text-xs font-semibold mb-1">Reset Token (empty to request)</label>
                <input
                  type="text"
                  value={resetToken}
                  onChange={(e) => setResetToken(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-stone-300 dark:border-slate-700 bg-transparent"
                />
              </div>
            )}

            {(mode !== "recover" || resetToken) && (
              <div>
                <label className="block text-xs font-semibold mb-1">
                  {mode === "recover" ? "New Password" : "Password"}
                </label>
                <input
                  type="password"
                  required
                  minLength={mode === "login" ? 4 : 8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-stone-300 dark:border-slate-700 bg-transparent focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold disabled:opacity-50"
            >
              <Lock className="h-4 w-4" />
              {busy ? "Authenticating..." : mode === "login" ? "Enter Workbench" : mode === "register" ? "Create Account" : "Submit"}
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>

          {mode === "login" && (
            <div className="pt-4 border-t border-stone-200 dark:border-slate-800">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-stone-400 mb-2">
                Quick-Fill Demo Role
              </div>
              <div className="flex flex-wrap gap-1.5">
                {QUICK_ROLES.map((r) => (
                  <button
                    key={r.label}
                    type="button"
                    onClick={() => {
                      setUsername(r.user);
                      setPassword(r.pass);
                    }}
                    className={`px-2.5 py-1 rounded-lg border text-[11px] font-mono transition-colors ${
                      username === r.user
                        ? "border-teal-600 bg-teal-50 text-teal-800 dark:bg-teal-950/50 dark:text-teal-300"
                        : "border-stone-200 dark:border-slate-700 hover:border-stone-400"
                    }`}
                  >
                    {r.label}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
