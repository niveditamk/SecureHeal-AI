import React, { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Check, Database, ShieldCheck } from "lucide-react";
import { apiRequest } from "../../api/client";
import {
  EmptyState,
  ErrorBanner,
  LoadingSkeleton,
  StatusBadge,
  useToast,
} from "../../components/ui/Primitives";
import { useAuth } from "../../context/AuthContext";

/* ---------------- Standalone Audit, Notifications & User Pages ---------------- */

export const AuditLogsPage: React.FC = () => {
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiRequest<{ items: any[] }>("/api/audit?page=1&page_size=100")
      .then((d) => setItems(d.items || []))
      .catch((e: any) => setError(e?.message || "Failed to load audit logs."))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingSkeleton rows={5} />;

  return (
    <div className="space-y-4">
      <div className="pb-3 border-b border-[#DFE4E0] dark:border-[#35433D]">
        <h1 className="text-[24px] font-semibold tracking-tight">Audit Logs</h1>
        <p className="text-[13px] text-[#68736F] dark:text-[#A4B1AA] mt-0.5">
          Immutable authentication, workflow, approval, deployment, and recovery trail.
        </p>
      </div>
      {error && <ErrorBanner message={error} onDismiss={() => setError(null)} />}
      {items.length === 0 ? (
        <EmptyState
          title="No audit events logged"
          description="Actions performed across SecureHeal Operations Studio are persisted here."
        />
      ) : (
        <div className="sh-panel overflow-x-auto">
          <table className="w-full text-left text-[13px]">
            <thead className="bg-[#EEF1ED] dark:bg-[#27332E] text-[12px] text-[#68736F] dark:text-[#A4B1AA]">
              <tr>
                <th className="px-4 py-2.5 font-medium">Timestamp</th>
                <th className="px-4 py-2.5 font-medium">Actor</th>
                <th className="px-4 py-2.5 font-medium">Action</th>
                <th className="px-4 py-2.5 font-medium">Resource</th>
                <th className="px-4 py-2.5 font-medium">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEF1ED] dark:divide-[#27332E]">
              {items.map((a) => (
                <tr key={a.id} className="hover:bg-[#F7F7F3] dark:hover:bg-[#27332E]/50">
                  <td className="px-4 py-2.5 font-mono text-[12px] whitespace-nowrap">
                    {a.created_at ? new Date(a.created_at).toLocaleString() : "-"}
                  </td>
                  <td className="px-4 py-2.5">{a.actor_username} ({a.actor_role})</td>
                  <td className="px-4 py-2.5 font-mono text-[12px] font-semibold">{a.action}</td>
                  <td className="px-4 py-2.5 text-[12px]">{a.resource_type}</td>
                  <td className="px-4 py-2.5 font-mono text-[11px] text-[#68736F] dark:text-[#A4B1AA] max-w-md truncate">
                    {JSON.stringify(a.details)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

export const NotificationsPage: React.FC = () => {
  const { notify } = useToast();
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const res = await apiRequest<{ notifications: any[] }>("/api/notifications");
      setItems(res.notifications || []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const markRead = async (id: string | number) => {
    await apiRequest(`/api/notifications/${id}/read`, { method: "POST" });
    notify("Notification marked read.", "info");
    load();
  };

  if (loading) return <LoadingSkeleton rows={4} />;

  return (
    <div className="space-y-4">
      <div className="pb-3 border-b border-[#DFE4E0] dark:border-[#35433D]">
        <h1 className="text-[24px] font-semibold tracking-tight">Notifications</h1>
        <p className="text-[13px] text-[#68736F] dark:text-[#A4B1AA] mt-0.5">
          Incident alerts, verification completions, pending reviews, and recovery statuses.
        </p>
      </div>
      {items.length === 0 ? (
        <EmptyState title="Inbox zero" description="No system alerts or notifications recorded." />
      ) : (
        <div className="sh-panel divide-y divide-[#EEF1ED] dark:divide-[#27332E]">
          {items.map((n) => (
            <div key={n.id} className="p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <StatusBadge status={n.severity} />
                  <span className="text-[14px] font-semibold">{n.title}</span>
                </div>
                <p className="text-[13px] text-[#68736F] dark:text-[#A4B1AA]">{n.message}</p>
              </div>
              {!n.is_read && (
                <button
                  type="button"
                  onClick={() => markRead(n.id)}
                  className="sh-btn-secondary inline-flex items-center gap-1 px-3 py-1.5 text-[12px]"
                >
                  <Check className="h-3.5 w-3.5" /> Mark Read
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export const UserManagementPage: React.FC = () => {
  const { notify } = useToast();
  const [users, setUsers] = useState<any[]>([]);
  const [roles, setRoles] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({ username: "", email: "", full_name: "", role: "Developer", password: "" });

  const load = useCallback(async () => {
    setError(null);
    try {
      const res = await apiRequest<{ users: any[]; roles: string[] }>("/api/users");
      setUsers(res.users || []);
      setRoles(res.roles || []);
    } catch (e: any) {
      setError(e?.message || "Requires Administrator permissions to manage workspace users.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiRequest("/api/users", { method: "POST", body: JSON.stringify(form) });
      notify(`Created user '${form.username}'.`, "success");
      setForm({ username: "", email: "", full_name: "", role: "Developer", password: "" });
      load();
    } catch (err: any) {
      setError(err?.message || "Unable to create user.");
    }
  };

  const changeRole = async (id: string, role: string) => {
    try {
      await apiRequest(`/api/users/${id}`, { method: "PATCH", body: JSON.stringify({ role }) });
      notify("Role updated.", "success");
      load();
    } catch (err: any) {
      notify(err?.message || "Unable to change role.", "error");
    }
  };

  if (loading) return <LoadingSkeleton rows={4} />;

  return (
    <div className="space-y-5">
      <div className="pb-3 border-b border-[#DFE4E0] dark:border-[#35433D]">
        <h1 className="text-[24px] font-semibold tracking-tight">User Management & RBAC</h1>
        <p className="text-[13px] text-[#68736F] dark:text-[#A4B1AA] mt-0.5">
          Manage Administrator, Developer, Reviewer, Researcher, and Read-only Viewer workspace accounts.
        </p>
      </div>
      {error && <ErrorBanner message={error} onDismiss={() => setError(null)} />}

      <form onSubmit={create} className="sh-panel p-4 grid grid-cols-1 md:grid-cols-6 gap-3 items-end">
        <input
          required
          placeholder="Username"
          value={form.username}
          onChange={(e) => setForm({ ...form, username: e.target.value })}
          className="sh-input px-2.5 py-2 text-[13px]"
        />
        <input
          required
          type="email"
          placeholder="Email"
          value={form.email}
          onChange={(e) => setForm({ ...form, email: e.target.value })}
          className="sh-input px-2.5 py-2 text-[13px]"
        />
        <input
          placeholder="Full Name"
          value={form.full_name}
          onChange={(e) => setForm({ ...form, full_name: e.target.value })}
          className="sh-input px-2.5 py-2 text-[13px]"
        />
        <select
          value={form.role}
          onChange={(e) => setForm({ ...form, role: e.target.value })}
          className="sh-input px-2.5 py-2 text-[13px]"
        >
          {(roles.length ? roles : ["Administrator", "Developer", "Reviewer", "Researcher", "Read-only Viewer"]).map((r) => (
            <option key={r} value={r}>{r}</option>
          ))}
        </select>
        <input
          required
          minLength={8}
          type="password"
          placeholder="Password (8+ chars)"
          value={form.password}
          onChange={(e) => setForm({ ...form, password: e.target.value })}
          className="sh-input px-2.5 py-2 text-[13px]"
        />
        <button type="submit" className="sh-btn-primary py-2 px-3 text-[13px]">
          Create User
        </button>
      </form>

      <div className="sh-panel overflow-x-auto">
        <table className="w-full text-left text-[13px]">
          <thead className="bg-[#EEF1ED] dark:bg-[#27332E] text-[12px] text-[#68736F] dark:text-[#A4B1AA]">
            <tr>
              <th className="px-4 py-2.5 font-medium">Username</th>
              <th className="px-4 py-2.5 font-medium">Email</th>
              <th className="px-4 py-2.5 font-medium">Role</th>
              <th className="px-4 py-2.5 font-medium">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EEF1ED] dark:divide-[#27332E]">
            {users.map((u) => (
              <tr key={u.id} className="hover:bg-[#F7F7F3] dark:hover:bg-[#27332E]/50">
                <td className="px-4 py-2.5 font-semibold">{u.username}</td>
                <td className="px-4 py-2.5">{u.email}</td>
                <td className="px-4 py-2.5">
                  <select
                    aria-label={`Role for ${u.username}`}
                    value={u.role}
                    onChange={(e) => changeRole(u.id, e.target.value)}
                    className="sh-input px-2 py-1 text-[12px]"
                  >
                    {roles.map((r) => (
                      <option key={r} value={r}>{r}</option>
                    ))}
                  </select>
                </td>
                <td className="px-4 py-2.5">
                  <StatusBadge status={u.is_active ? "active" : "disabled"} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

/* ---------------- Structured Settings Workspace ---------------- */

type SettingsSection =
  | "general"
  | "profile"
  | "appearance"
  | "applications"
  | "ai_providers"
  | "monitoring"
  | "notifications"
  | "users"
  | "roles"
  | "integrations"
  | "audit";

export const SettingsAdminPage: React.FC = () => {
  const { user, darkMode, toggleDarkMode } = useAuth();
  const { notify } = useToast();
  const [section, setSection] = useState<SettingsSection>("general");
  const [info, setInfo] = useState<any>(null);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [backupPath, setBackupPath] = useState<string | null>(null);

  useEffect(() => {
    apiRequest("/api/settings").then(setInfo).catch(() => {});
  }, []);

  const triggerBackup = async () => {
    try {
      const res = await apiRequest<{ backup_path?: string }>("/api/settings/backup", { method: "POST" });
      setBackupPath(res.backup_path || "External database backup handled via host volume.");
      notify("Database backup created.", "success");
    } catch (e: any) {
      notify(e?.message || "Database backup failed.", "error");
    }
  };

  const changePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest("/api/auth/change-password", {
        method: "POST",
        body: JSON.stringify({ current_password: currentPassword, new_password: newPassword }),
      });
      notify("Password updated cleanly.", "success");
      setCurrentPassword("");
      setNewPassword("");
    } catch (err: any) {
      notify(err?.message || "Unable to update password.", "error");
    }
  };

  const navItems: { id: SettingsSection; label: string }[] = [
    { id: "general", label: "General" },
    { id: "profile", label: "Profile & Security" },
    { id: "appearance", label: "Appearance" },
    { id: "applications", label: "Applications" },
    { id: "ai_providers", label: "AI Providers" },
    { id: "monitoring", label: "Monitoring & Ranking" },
    { id: "notifications", label: "Notifications" },
    { id: "users", label: "User Management" },
    { id: "roles", label: "Roles & Permissions" },
    { id: "integrations", label: "Integrations" },
    { id: "audit", label: "Audit Logs" },
  ];

  return (
    <div className="space-y-5">
      <div className="pb-3 border-b border-[#DFE4E0] dark:border-[#35433D]">
        <h1 className="text-[24px] font-semibold tracking-tight">Settings & Administration</h1>
        <p className="text-[13px] text-[#68736F] dark:text-[#A4B1AA] mt-0.5">
          Workspace configuration, sanitized environment diagnostics, AI provider endpoints, RBAC, and database backups.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <aside className="lg:col-span-3 sh-panel p-2 space-y-0.5">
          {navItems.map((n) => (
            <button
              key={n.id}
              type="button"
              onClick={() => setSection(n.id)}
              className={`w-full text-left px-3 py-2 rounded-[6px] text-[13px] font-medium transition-colors ${
                section === n.id
                  ? "bg-[#176B5B] text-white"
                  : "text-[#68736F] dark:text-[#A4B1AA] hover:bg-[#EEF1ED] dark:hover:bg-[#27332E]"
              }`}
            >
              {n.label}
            </button>
          ))}
        </aside>

        <section className="lg:col-span-9 sh-panel p-5 space-y-4">
          {section === "general" && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-[17px] font-semibold">Sanitized Environment Diagnostics</h2>
                <button
                  type="button"
                  onClick={triggerBackup}
                  className="sh-btn-primary inline-flex items-center gap-1.5 px-3.5 py-2 text-[13px]"
                >
                  <Database className="h-4 w-4" /> Create SQLite Backup
                </button>
              </div>
              {backupPath && (
                <div className="p-3 rounded-[6px] border border-[#247653]/30 bg-[#247653]/10 text-[12px] text-[#247653] dark:text-[#65B69D] font-mono">
                  {backupPath}
                </div>
              )}
              <pre className="p-3.5 rounded-[6px] bg-[#202925] text-[#E9EFEB] font-mono text-[12px] overflow-x-auto">
                {JSON.stringify(info?.environment || { status: "Loading diagnostics..." }, null, 2)}
              </pre>
            </div>
          )}

          {section === "profile" && (
            <div className="space-y-5">
              <div>
                <h2 className="text-[17px] font-semibold">Authenticated Profile</h2>
                <p className="text-[13px] text-[#68736F] dark:text-[#A4B1AA] mt-1">
                  Signed in as <strong>{user?.full_name || user?.username}</strong> ({user?.role}) · {user?.email}
                </p>
              </div>
              <form onSubmit={changePassword} className="max-w-md space-y-3 pt-3 border-t border-[#DFE4E0] dark:border-[#35433D]">
                <h3 className="text-[14px] font-semibold">Change Password</h3>
                <input
                  type="password"
                  required
                  placeholder="Current password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="sh-input w-full px-3 py-2 text-[13px]"
                />
                <input
                  type="password"
                  required
                  minLength={8}
                  placeholder="New password (min 8 chars)"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="sh-input w-full px-3 py-2 text-[13px]"
                />
                <button type="submit" className="sh-btn-primary px-4 py-2 text-[13px]">
                  Update Password
                </button>
              </form>
            </div>
          )}

          {section === "appearance" && (
            <div className="space-y-3">
              <h2 className="text-[17px] font-semibold">Workspace Appearance</h2>
              <p className="text-[13px] text-[#68736F] dark:text-[#A4B1AA]">
                Switch between default Operations Studio Light Mode (#F7F7F3) and Deep Slate Dark Mode (#161D1B).
              </p>
              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => darkMode && toggleDarkMode()}
                  className={`px-4 py-2 rounded-[6px] border text-[13px] font-medium ${
                    !darkMode ? "border-[#176B5B] bg-[#EEF1ED]" : "border-[#35433D]"
                  }`}
                >
                  Light Mode (Default)
                </button>
                <button
                  type="button"
                  onClick={() => !darkMode && toggleDarkMode()}
                  className={`px-4 py-2 rounded-[6px] border text-[13px] font-medium ${
                    darkMode ? "border-[#65B69D] bg-[#27332E]" : "border-[#DFE4E0]"
                  }`}
                >
                  Deep Slate Dark Mode
                </button>
              </div>
            </div>
          )}

          {section === "applications" && (
            <div className="space-y-3 text-[13px]">
              <h2 className="text-[17px] font-semibold">Registered Service Boundaries</h2>
              <p className="text-[#68736F] dark:text-[#A4B1AA]">
                Manage authorized local demonstration services, health check intervals, and fault targets in the Service Directory.
              </p>
              <Link to="/applications" className="sh-btn-primary inline-block px-4 py-2 text-[13px]">
                Open Service Directory
              </Link>
            </div>
          )}

          {section === "ai_providers" && (
            <div className="space-y-3">
              <h2 className="text-[17px] font-semibold">Configured Model Providers (Credentials Masked)</h2>
              <pre className="p-3.5 rounded-[6px] bg-[#202925] text-[#E9EFEB] font-mono text-[12px] overflow-x-auto">
                {JSON.stringify(info?.model_configurations || [], null, 2)}
              </pre>
            </div>
          )}

          {section === "monitoring" && (
            <div className="space-y-3">
              <h2 className="text-[17px] font-semibold">Candidate Ranking & Risk Weights</h2>
              <pre className="p-3.5 rounded-[6px] bg-[#202925] text-[#E9EFEB] font-mono text-[12px] overflow-x-auto">
                {JSON.stringify(info?.weights || {}, null, 2)}
              </pre>
            </div>
          )}

          {section === "notifications" && <NotificationsPage />}
          {section === "users" && <UserManagementPage />}
          {section === "audit" && <AuditLogsPage />}

          {section === "roles" && (
            <div className="space-y-3 text-[13px]">
              <h2 className="text-[17px] font-semibold flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-[#176B5B]" /> Role-Based Access Control Matrix
              </h2>
              <ul className="space-y-2 text-[#68736F] dark:text-[#A4B1AA]">
                <li><strong className="text-[#242927] dark:text-[#E9EFEB]">Administrator</strong> — Full configuration, user management, approvals, deployment, and rollback.</li>
                <li><strong className="text-[#242927] dark:text-[#E9EFEB]">Reviewer</strong> — Inspect diffs, execute verification, sign off or reject repair approvals.</li>
                <li><strong className="text-[#242927] dark:text-[#E9EFEB]">Developer</strong> — Register local services, inspect telemetry, initiate diagnosis workflows.</li>
                <li><strong className="text-[#242927] dark:text-[#E9EFEB]">Researcher</strong> — Run synthetic benchmarks, export experiment CSV/JSON datasets.</li>
                <li><strong className="text-[#242927] dark:text-[#E9EFEB]">Read-only Viewer</strong> — Inspect dashboards, metrics, and audit logs without mutating state.</li>
              </ul>
            </div>
          )}

          {section === "integrations" && (
            <div className="space-y-3 text-[13px]">
              <h2 className="text-[17px] font-semibold">GitHub & VS Code Integrations</h2>
              <p className="text-[#68736F] dark:text-[#A4B1AA]">
                Milestone synchronization runs via <span className="font-mono">scripts/GITHUB-SYNC.ps1</span> and native VS Code workspace tasks in <span className="font-mono">.vscode/tasks.json</span>.
              </p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
