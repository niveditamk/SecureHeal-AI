import React, { useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { Eye, EyeOff, ArrowLeft } from "lucide-react";
import { apiRequest } from "../../api/client";
import { SecureHealLogo } from "../../components/branding/SecureHealLogo";
import { ErrorBanner, useToast } from "../../components/ui/Primitives";
import { useAuth } from "../../context/AuthContext";

type AuthMode = "login" | "register" | "recover";

export const LoginPage: React.FC = () => {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const { notify } = useToast();

  const [mode, setMode] = useState<AuthMode>("login");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [rememberSession, setRememberSession] = useState(true);
  const [showPassword, setShowPassword] = useState(false);

  // Registration fields
  const [email, setEmail] = useState("");
  const [fullName, setFullName] = useState("");

  // Recovery fields
  const [recoveryToken, setRecoveryToken] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [recoveryStep, setRecoveryStep] = useState<"request" | "confirm">("request");
  const [recoveryNote, setRecoveryNote] = useState<string | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (user) {
    return <Navigate to="/" replace />;
  }

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!username.trim() || !password) {
      setError("Enter both your username or email and password.");
      return;
    }
    setSubmitting(true);
    try {
      await login(username.trim(), password);
      if (!rememberSession) {
        sessionStorage.setItem("secureheal_session_ephemeral", "1");
      } else {
        sessionStorage.removeItem("secureheal_session_ephemeral");
      }
      navigate("/", { replace: true });
    } catch (err: any) {
      setError(err?.message || "Sign-in failed. Verify your credentials.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!username.trim() || !email.trim() || !fullName.trim() || password.length < 8) {
      setError("Provide username, full name, valid email, and a password of at least 8 characters.");
      return;
    }
    setSubmitting(true);
    try {
      await apiRequest("/api/auth/register", {
        method: "POST",
        body: JSON.stringify({
          username: username.trim(),
          email: email.trim(),
          full_name: fullName.trim(),
          password,
        }),
      });
      notify("Account registered. Sign in with your new credentials.", "success");
      setMode("login");
      setPassword("");
    } catch (err: any) {
      setError(err?.message || "Registration failed.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleRecoverRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!email.trim()) {
      setError("Enter your account email address.");
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiRequest<{ message?: string; recovery_token?: string }>("/api/auth/recover", {
        method: "POST",
        body: JSON.stringify({ email: email.trim() }),
      });
      setRecoveryNote(
        res.recovery_token
          ? `Recovery token issued (local mode): ${res.recovery_token}`
          : res.message || "If the email matches an account, a recovery token was generated."
      );
      if (res.recovery_token) setRecoveryToken(res.recovery_token);
      setRecoveryStep("confirm");
    } catch (err: any) {
      setError(err?.message || "Unable to initiate password recovery.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!recoveryToken.trim() || newPassword.length < 8) {
      setError("Provide the recovery token and a new password (minimum 8 characters).");
      return;
    }
    setSubmitting(true);
    try {
      await apiRequest("/api/auth/reset-password", {
        method: "POST",
        body: JSON.stringify({ token: recoveryToken.trim(), new_password: newPassword }),
      });
      notify("Password updated. Sign in with your new password.", "success");
      setMode("login");
      setRecoveryStep("request");
      setRecoveryNote(null);
    } catch (err: any) {
      setError(err?.message || "Failed to reset password.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen grid lg:grid-cols-12 bg-[#FFFFFF] dark:bg-[#202925]">
      {/* LEFT SECTION — Deep forest green editorial canvas */}
      <aside className="lg:col-span-6 xl:col-span-7 bg-[#173C35] text-[#E9EFEB] px-8 sm:px-12 lg:px-16 py-10 flex flex-col justify-between">
        <div>
          <SecureHealLogo size={28} variant="on-dark" subtitle="Software Reliability and Recovery Platform" />
        </div>

        <div className="my-10 space-y-8 max-w-xl">
          {/* Minimal software dependency & recovery SVG artwork */}
          <div className="border border-[#27332E] bg-[#161D1B]/40 rounded-[8px] p-5">
            <svg
              viewBox="0 0 460 150"
              className="w-full h-auto"
              fill="none"
              aria-hidden="true"
            >
              {/* Grid hairline */}
              <line x1="20" y1="75" x2="440" y2="75" stroke="#27332E" strokeWidth="1" />
              <line x1="150" y1="18" x2="150" y2="132" stroke="#27332E" strokeWidth="1" />
              <line x1="310" y1="18" x2="310" y2="132" stroke="#27332E" strokeWidth="1" />

              {/* Dependency connectors */}
              <path d="M92 48 H150 V75 H205" stroke="#65B69D" strokeWidth="1.6" />
              <path d="M92 102 H150 V75" stroke="#A4B1AA" strokeWidth="1.4" strokeDasharray="3 3" />
              <path d="M255 75 H310 V48 H365" stroke="#65B69D" strokeWidth="1.6" />
              <path d="M310 75 V102 H365" stroke="#A4B1AA" strokeWidth="1.4" />

              {/* Service & replica nodes */}
              <rect x="24" y="34" width="68" height="28" rx="4" fill="#202925" stroke="#65B69D" strokeWidth="1.2" />
              <text x="58" y="52" textAnchor="middle" fill="#E9EFEB" fontSize="10" fontFamily="IBM Plex Mono, monospace">api-gw</text>

              <rect x="24" y="88" width="68" height="28" rx="4" fill="#202925" stroke="#35433D" strokeWidth="1.2" />
              <text x="58" y="106" textAnchor="middle" fill="#A4B1AA" fontSize="10" fontFamily="IBM Plex Mono, monospace">worker</text>

              <rect x="205" y="59" width="50" height="32" rx="4" fill="#176B5B" stroke="#65B69D" strokeWidth="1.4" />
              <text x="230" y="79" textAnchor="middle" fill="#FFFFFF" fontSize="10" fontFamily="IBM Plex Mono, monospace">verify</text>

              <rect x="365" y="34" width="72" height="28" rx="4" fill="#202925" stroke="#65B69D" strokeWidth="1.2" />
              <text x="401" y="52" textAnchor="middle" fill="#E9EFEB" fontSize="10" fontFamily="IBM Plex Mono, monospace">replica</text>

              <rect x="365" y="88" width="72" height="28" rx="4" fill="#202925" stroke="#35433D" strokeWidth="1.2" />
              <text x="401" y="106" textAnchor="middle" fill="#A4B1AA" fontSize="10" fontFamily="IBM Plex Mono, monospace">snapshot</text>
            </svg>
          </div>

          <div className="space-y-3">
            <h1 className="text-[28px] sm:text-[32px] font-semibold tracking-tight text-[#FFFFFF] leading-tight">
              Keep your applications running.
            </h1>
            <p className="text-[15px] text-[#D2DDD7] leading-relaxed">
              Monitor services, investigate incidents and review software recovery from one workspace.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-4 pt-6 border-t border-[#27332E] text-[12px] text-[#A4B1AA]">
          <div>
            <div className="font-medium text-[#E9EFEB]">Causal Diagnosis</div>
            <div className="mt-0.5">Evidence-linked root cause timelines</div>
          </div>
          <div>
            <div className="font-medium text-[#E9EFEB]">Isolated Verification</div>
            <div className="mt-0.5">Replica build, test, and policy checks</div>
          </div>
          <div>
            <div className="font-medium text-[#E9EFEB]">Human Governance</div>
            <div className="mt-0.5">Signed review gates & versioned rollback</div>
          </div>
        </div>
      </aside>

      {/* RIGHT SECTION — Warm white clean workspace sign-in */}
      <section className="lg:col-span-6 xl:col-span-5 flex items-center justify-center px-6 sm:px-12 py-12 bg-[#FFFFFF] dark:bg-[#202925] text-[#242927] dark:text-[#E9EFEB]">
        <div className="w-full max-w-sm space-y-6">
          <div className="space-y-1.5">
            {mode !== "login" && (
              <button
                type="button"
                onClick={() => {
                  setMode("login");
                  setError(null);
                  setRecoveryNote(null);
                }}
                className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#68736F] hover:text-[#242927] dark:hover:text-[#E9EFEB] mb-2"
              >
                <ArrowLeft className="h-3.5 w-3.5" /> Back to sign in
              </button>
            )}
            <h2 className="text-[24px] font-semibold tracking-tight">
              {mode === "login"
                ? "Sign in to workspace"
                : mode === "register"
                ? "Create workspace account"
                : "Reset account password"}
            </h2>
            <p className="text-[13px] text-[#68736F] dark:text-[#A4B1AA]">
              {mode === "login"
                ? "Enter your workspace username or email to continue."
                : mode === "register"
                ? "Controlled registration assigns default read-only viewer permissions."
                : "Request a recovery token and configure a new password."}
            </p>
          </div>

          {error && <ErrorBanner message={error} onDismiss={() => setError(null)} />}

          {recoveryNote && (
            <div className="rounded-[8px] border border-[#38678A]/35 bg-[#38678A]/10 px-3.5 py-2.5 text-[12px] text-[#38678A] dark:text-[#7BB0D8] break-all">
              {recoveryNote}
            </div>
          )}

          {mode === "login" && (
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label htmlFor="login-username" className="block text-[13px] font-medium mb-1">
                  Username or Email
                </label>
                <input
                  id="login-username"
                  type="text"
                  autoComplete="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="engineer@organization.local"
                  className="sh-input w-full px-3 py-2 text-[14px]"
                  required
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label htmlFor="login-password" className="block text-[13px] font-medium">
                    Password
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setMode("recover");
                      setError(null);
                    }}
                    className="text-[12px] font-medium text-[#176B5B] dark:text-[#65B69D] hover:underline"
                  >
                    Forgot password?
                  </button>
                </div>
                <div className="relative">
                  <input
                    id="login-password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter password"
                    className="sh-input w-full pl-3 pr-10 py-2 text-[14px]"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#68736F] hover:text-[#242927] dark:hover:text-[#E9EFEB]"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <label className="flex items-center gap-2 text-[13px] text-[#68736F] dark:text-[#A4B1AA] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={rememberSession}
                  onChange={(e) => setRememberSession(e.target.checked)}
                  className="h-4 w-4 rounded border-[#DFE4E0] text-[#176B5B] focus:ring-[#176B5B]"
                />
                <span>Keep session signed in on this device</span>
              </label>

              <button
                type="submit"
                disabled={submitting}
                className="sh-btn-primary w-full py-2.5 text-[14px]"
              >
                {submitting ? "Signing in..." : "Sign in"}
              </button>

              <div className="pt-2 text-center text-[13px] text-[#68736F] dark:text-[#A4B1AA]">
                Need an account?{" "}
                <button
                  type="button"
                  onClick={() => {
                    setMode("register");
                    setError(null);
                  }}
                  className="font-medium text-[#176B5B] dark:text-[#65B69D] hover:underline"
                >
                  Register viewer account
                </button>
              </div>
            </form>
          )}

          {mode === "register" && (
            <form onSubmit={handleRegister} className="space-y-3.5">
              <div>
                <label htmlFor="reg-fullname" className="block text-[13px] font-medium mb-1">
                  Full Name
                </label>
                <input
                  id="reg-fullname"
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="sh-input w-full px-3 py-2 text-[14px]"
                  required
                />
              </div>
              <div>
                <label htmlFor="reg-username" className="block text-[13px] font-medium mb-1">
                  Username
                </label>
                <input
                  id="reg-username"
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="sh-input w-full px-3 py-2 text-[14px]"
                  required
                />
              </div>
              <div>
                <label htmlFor="reg-email" className="block text-[13px] font-medium mb-1">
                  Email
                </label>
                <input
                  id="reg-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="sh-input w-full px-3 py-2 text-[14px]"
                  required
                />
              </div>
              <div>
                <label htmlFor="reg-password" className="block text-[13px] font-medium mb-1">
                  Password (min 8 chars)
                </label>
                <input
                  id="reg-password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="sh-input w-full px-3 py-2 text-[14px]"
                  required
                />
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="sh-btn-primary w-full py-2.5 text-[14px]"
              >
                {submitting ? "Creating account..." : "Create Account"}
              </button>
            </form>
          )}

          {mode === "recover" && (
            <div className="space-y-4">
              {recoveryStep === "request" ? (
                <form onSubmit={handleRecoverRequest} className="space-y-3.5">
                  <div>
                    <label htmlFor="rec-email" className="block text-[13px] font-medium mb-1">
                      Account Email
                    </label>
                    <input
                      id="rec-email"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="sh-input w-full px-3 py-2 text-[14px]"
                      required
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="sh-btn-primary w-full py-2.5 text-[14px]"
                  >
                    {submitting ? "Requesting..." : "Request Recovery Token"}
                  </button>
                </form>
              ) : (
                <form onSubmit={handleResetConfirm} className="space-y-3.5">
                  <div>
                    <label htmlFor="rec-token" className="block text-[13px] font-medium mb-1">
                      Recovery Token
                    </label>
                    <input
                      id="rec-token"
                      type="text"
                      value={recoveryToken}
                      onChange={(e) => setRecoveryToken(e.target.value)}
                      className="sh-input w-full px-3 py-2 text-[14px] font-mono"
                      required
                    />
                  </div>
                  <div>
                    <label htmlFor="rec-new-pass" className="block text-[13px] font-medium mb-1">
                      New Password
                    </label>
                    <input
                      id="rec-new-pass"
                      type="password"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      className="sh-input w-full px-3 py-2 text-[14px]"
                      required
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="sh-btn-primary w-full py-2.5 text-[14px]"
                  >
                    {submitting ? "Updating..." : "Reset Password"}
                  </button>
                </form>
              )}
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
