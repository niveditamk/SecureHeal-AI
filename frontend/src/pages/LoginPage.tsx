import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Shield, Lock, UserCheck } from "lucide-react";
import { apiRequest } from "../api/client";
import { useAuth } from "../context/AuthContext";
import { ErrorBanner } from "../components/UiPrimitives";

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
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [busy, setBusy] = useState(false);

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
        if (password.length < 8) {
          throw new Error("Password must be at least 8 characters");
        }
        await apiRequest("/api/auth/register", {
          method: "POST",
          body: JSON.stringify({ username: username.trim(), email: email.trim(), full_name: fullName.trim(), password }),
        });
        setInfo("Account registered with Read-only Viewer role. You may now sign in.");
        setMode("login");
      } else {
        if (!resetToken) {
          const res = await apiRequest<{ dev_reset_token?: string }>("/api/auth/recover", {
            method: "POST",
            body: JSON.stringify({ email: email.trim() }),
          });
          setInfo("Recovery token generated (valid 30 minutes).");
          if (res.dev_reset_token) setIssuedTokenHint(res.dev_reset_token);
        } else {
          await apiRequest("/api/auth/reset-password", {
            method: "POST",
            body: JSON.stringify({ email: email.trim(), reset_token: resetToken.trim(), new_password: password }),
          });
          setInfo("Password updated successfully. Please sign in.");
          setMode("login");
        }
      }
    } catch (err: any) {
      setError(err.message || "Authentication error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-100 dark:bg-slate-900 px-4">
      <div className="w-full max-w-md rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 p-8 shadow-sm">
        <div className="flex items-center gap-2.5 mb-6">
          <div className="p-2 rounded-lg bg-navy-800 text-white">
            <Shield className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-semibold text-slate-900 dark:text-slate-100">SecureHeal-AI</h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Explainable Multi-Agent Self-Healing Platform
            </p>
          </div>
        </div>

        <div className="flex gap-2 mb-5 border-b border-slate-200 dark:border-slate-800 pb-2 text-xs">
          <button
            type="button"
            onClick={() => setMode("login")}
            className={`px-3 py-1.5 rounded font-medium ${mode === "login" ? "bg-navy-700 text-white" : "text-slate-500"}`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => setMode("register")}
            className={`px-3 py-1.5 rounded font-medium ${mode === "register" ? "bg-navy-700 text-white" : "text-slate-500"}`}
          >
            Register
          </button>
          <button
            type="button"
            onClick={() => setMode("recover")}
            className={`px-3 py-1.5 rounded font-medium ${mode === "recover" ? "bg-navy-700 text-white" : "text-slate-500"}`}
          >
            Recover Password
          </button>
        </div>

        {error && <div className="mb-4"><ErrorBanner message={error} onDismiss={() => setError("")} /></div>}
        {info && (
          <div className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 dark:bg-emerald-950/40 dark:border-emerald-800 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-300">
            {info}
            {issuedTokenHint && <div className="mt-1 font-mono">Dev Token: {issuedTokenHint}</div>}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode !== "recover" && (
            <div>
              <label className="block text-xs font-medium mb-1">Username</label>
              <input
                type="text"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
              />
            </div>
          )}

          {(mode === "register" || mode === "recover") && (
            <div>
              <label className="block text-xs font-medium mb-1">Email</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
              />
            </div>
          )}

          {mode === "register" && (
            <div>
              <label className="block text-xs font-medium mb-1">Full Name</label>
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
              />
            </div>
          )}

          {mode === "recover" && (
            <div>
              <label className="block text-xs font-medium mb-1">Reset Token (leave empty to request)</label>
              <input
                type="text"
                value={resetToken}
                onChange={(e) => setResetToken(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
              />
            </div>
          )}

          {(mode !== "recover" || resetToken) && (
            <div>
              <label className="block text-xs font-medium mb-1">
                {mode === "recover" ? "New Password" : "Password"}
              </label>
              <input
                type="password"
                required
                minLength={mode === "login" ? 4 : 8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
              />
            </div>
          )}

          <button
            type="submit"
            disabled={busy}
            className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-md bg-navy-700 hover:bg-navy-800 text-white text-sm font-medium disabled:opacity-50"
          >
            <Lock className="h-4 w-4" />
            {busy ? "Processing..." : mode === "login" ? "Sign In" : mode === "register" ? "Create Account" : "Submit"}
          </button>
        </form>

        <div className="mt-6 pt-4 border-t border-slate-200 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400">
          <div className="flex items-center gap-1 font-medium text-slate-700 dark:text-slate-300 mb-1">
            <UserCheck className="h-3.5 w-3.5" /> Local Development Accounts
          </div>
          <div>Admin: <code>admin</code> / <code>Admin@SecureHeal1!</code></div>
          <div>Reviewer: <code>reviewer</code> / <code>Reviewer@SecureHeal1!</code></div>
          <div>Developer: <code>developer</code> / <code>Dev@SecureHeal1!</code></div>
        </div>
      </div>
    </div>
  );
};
