import React, { useEffect, useState } from "react";
import { Bell, BookOpen, FlaskConical, History, Settings, Trash2, Users } from "lucide-react";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { apiRequest } from "../api/client";
import { EmptyState, ErrorBanner, LoadingSkeleton, StatusBadge } from "../components/UiPrimitives";

export const KnowledgeMemoryPage: React.FC = () => {
  const [data, setData] = useState<any>({ results: [], db_entries: [] });
  const [query, setQuery] = useState("");
  const [title, setTitle] = useState("");
  const [cweId, setCweId] = useState("CWE-89");
  const [content, setContent] = useState("");
  const [isRejected, setIsRejected] = useState(false);

  const load = async () => {
    const qs = query ? `?query=${encodeURIComponent(query)}` : "";
    const res = await apiRequest(`/api/knowledge${qs}`);
    setData(res);
  };

  useEffect(() => {
    load();
  }, []);

  const ingest = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiRequest("/api/knowledge", {
      method: "POST",
      body: JSON.stringify({
        title,
        cwe_id: cweId,
        content,
        is_verified_solution: !isRejected,
        is_rejected_solution: isRejected,
      }),
    });
    setTitle("");
    setContent("");
    load();
  };

  const remove = async (id: string) => {
    await apiRequest(`/api/knowledge/${id}`, { method: "DELETE" });
    load();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap justify-between items-center gap-3">
        <h1 className="text-xl font-semibold flex items-center gap-2"><BookOpen className="h-5 w-5 text-teal-600" /> Knowledge Memory (RAG)</h1>
        <div className="flex gap-2">
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Semantic search CWE / pattern..." className="px-3 py-1.5 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800" />
          <button onClick={load} className="px-3 py-1.5 rounded bg-navy-700 text-white text-xs">Search</button>
        </div>
      </div>

      <form onSubmit={ingest} className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-4 space-y-3 text-xs">
        <div className="font-semibold">Ingest Redacted Knowledge Document</div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <input required placeholder="Title" value={title} onChange={(e) => setTitle(e.target.value)} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-transparent" />
          <input placeholder="CWE ID (e.g. CWE-89)" value={cweId} onChange={(e) => setCweId(e.target.value)} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-transparent" />
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={isRejected} onChange={(e) => setIsRejected(e.target.checked)} />
            Store as Rejected Solution
          </label>
        </div>
        <textarea required rows={3} placeholder="Redacted pattern, solution, or coding standard..." value={content} onChange={(e) => setContent(e.target.value)} className="w-full px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-transparent" />
        <button type="submit" className="px-4 py-1.5 rounded bg-teal-700 text-white font-medium">Store Knowledge</button>
      </form>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {(data.results || []).map((r: any) => (
          <div key={r.id} className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-4 text-xs space-y-1">
            <div className="flex justify-between font-semibold">
              <span>{r.source}</span>
              <span className="text-slate-500">Score: {r.score}</span>
            </div>
            <pre className="whitespace-pre-wrap text-slate-600 dark:text-slate-300 font-sans">{r.document}</pre>
          </div>
        ))}
      </div>

      {data.db_entries?.length > 0 && (
        <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-4 space-y-2 text-xs">
          <h2 className="font-semibold">Persisted Custom Memory Entries</h2>
          {data.db_entries.map((e: any) => (
            <div key={e.id} className="flex justify-between items-center p-2 border-b border-slate-100 dark:border-slate-700 last:border-0">
              <div>
                <span className="font-semibold">{e.title}</span> <StatusBadge status={e.is_rejected_solution ? "rejected" : "verified"} />
              </div>
              <button onClick={() => remove(e.id)} className="text-red-600 hover:underline inline-flex items-center gap-1"><Trash2 className="h-3 w-3" /> Delete</button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export const ResearchAnalyticsPage: React.FC = () => {
  const [scenarios, setScenarios] = useState<any[]>([]);
  const [results, setResults] = useState<any>(null);
  const [running, setRunning] = useState(false);

  useEffect(() => {
    apiRequest("/api/experiments/scenarios").then((d) => setScenarios(d.scenarios || []));
  }, []);

  const runExperiments = async () => {
    setRunning(true);
    try {
      const res = await apiRequest("/api/experiments/run", {
        method: "POST",
        body: JSON.stringify({ repetitions: 1 }),
      });
      setResults(res);
    } finally {
      setRunning(false);
    }
  };

  const exportFile = async (fmt: "csv" | "json") => {
    const token = localStorage.getItem("secureheal_token");
    const resp = await fetch(`/api/experiments/export?fmt=${fmt}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    const text = await resp.text();
    const blob = new Blob([text], { type: fmt === "csv" ? "text/csv" : "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `secureheal_experiments.${fmt}`;
    a.click();
  };

  const chartData = results
    ? Object.entries(results.baselines || {}).map(([key, b]: [string, any]) => ({
        baseline: key,
        precision: b.metrics?.detection_precision?.mean ?? 0,
        verifiedRate: b.metrics?.verified_repair_success_rate?.mean ?? 0,
        regressionPrev: b.metrics?.regression_prevention_rate?.mean ?? 0,
      }))
    : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap justify-between items-center gap-3">
        <h1 className="text-xl font-semibold flex items-center gap-2"><FlaskConical className="h-5 w-5 text-teal-600" /> Research Analytics (20 Scenarios & Baselines)</h1>
        <div className="flex gap-2">
          <button disabled={running} onClick={runExperiments} className="px-3 py-1.5 rounded bg-navy-700 text-white text-xs font-medium disabled:opacity-50">
            {running ? "Executing 20 Scenarios..." : "Run Benchmark Suite"}
          </button>
          <button onClick={() => exportFile("csv")} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700 text-xs">Export CSV</button>
          <button onClick={() => exportFile("json")} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700 text-xs">Export JSON</button>
        </div>
      </div>

      {results && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-4 h-72">
            <h2 className="text-sm font-semibold mb-2">Observed Baseline Comparison</h2>
            <ResponsiveContainer width="100%" height="88%">
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                <XAxis dataKey="baseline" tick={{ fontSize: 11 }} />
                <YAxis domain={[0, 1]} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Legend />
                <Bar dataKey="precision" fill="#1e3a5f" name="Detection Precision" />
                <Bar dataKey="verifiedRate" fill="#0f766e" name="Verified Repair Rate" />
                <Bar dataKey="regressionPrev" fill="#059669" name="Regression Prevention" />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-4 text-xs overflow-y-auto h-72">
            <h2 className="text-sm font-semibold mb-2">Proposed System 20 Measured Metrics</h2>
            <div className="grid grid-cols-2 gap-2">
              {Object.entries(results.baselines?.proposed?.metrics || {}).map(([k, v]: [string, any]) => (
                <div key={k} className="p-2 rounded bg-slate-50 dark:bg-slate-900 flex justify-between">
                  <span className="truncate pr-2">{k}</span>
                  <strong>{v.mean != null ? v.mean : "NOT MEASURED"}</strong>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 overflow-x-auto">
        <table className="w-full text-xs text-left">
          <thead className="border-b border-slate-200 dark:border-slate-700 text-slate-500">
            <tr>
              <th className="p-3">ID</th>
              <th className="p-3">Scenario</th>
              <th className="p-3">Expected Root Cause</th>
              <th className="p-3">Expected Recovery</th>
            </tr>
          </thead>
          <tbody>
            {scenarios.map((s) => (
              <tr key={s.scenario_id} className="border-b border-slate-100 dark:border-slate-700/60">
                <td className="p-3 font-mono font-semibold">{s.scenario_id}</td>
                <td className="p-3">{s.name}</td>
                <td className="p-3 text-slate-500">{s.expected_root_cause}</td>
                <td className="p-3"><code>{s.expected_recovery}</code></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export const AuditLogsPage: React.FC = () => {
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiRequest("/api/audit?page=1&page_size=100")
      .then((d) => setItems(d.items || []))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingSkeleton />;

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold flex items-center gap-2"><History className="h-5 w-5 text-teal-600" /> Audit Logs</h1>
      {items.length === 0 ? (
        <EmptyState title="No audit logs yet" description="Authentication, workflow, approval, deployment, and rollback actions are logged persistently." />
      ) : (
        <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="border-b border-slate-200 dark:border-slate-700 text-slate-500">
              <tr>
                <th className="p-3">Timestamp</th>
                <th className="p-3">Actor</th>
                <th className="p-3">Action</th>
                <th className="p-3">Resource</th>
                <th className="p-3">Details</th>
              </tr>
            </thead>
            <tbody>
              {items.map((a) => (
                <tr key={a.id} className="border-b border-slate-100 dark:border-slate-700/60">
                  <td className="p-3 font-mono text-[11px]">{a.created_at?.slice(0, 19)}</td>
                  <td className="p-3">{a.actor_username} ({a.actor_role})</td>
                  <td className="p-3 font-semibold">{a.action}</td>
                  <td className="p-3">{a.resource_type}</td>
                  <td className="p-3 font-mono text-[11px]">{JSON.stringify(a.details)}</td>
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
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const res = await apiRequest("/api/notifications");
      setItems(res.notifications || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const markRead = async (id: string) => {
    await apiRequest(`/api/notifications/${id}/read`, { method: "POST" });
    load();
  };

  if (loading) return <LoadingSkeleton />;

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold flex items-center gap-2"><Bell className="h-5 w-5 text-teal-600" /> Notifications</h1>
      {items.length === 0 ? (
        <EmptyState title="No notifications" description="Incident alerts, approval requests, and rollback warnings appear here." />
      ) : (
        <div className="space-y-2">
          {items.map((n) => (
            <div key={n.id} className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-4 text-xs flex justify-between items-center">
              <div>
                <div className="flex items-center gap-2 font-semibold">
                  <StatusBadge status={n.severity} />
                  <span>{n.title}</span>
                </div>
                <p className="text-slate-600 dark:text-slate-300 mt-1">{n.message}</p>
              </div>
              {!n.is_read && (
                <button onClick={() => markRead(n.id)} className="px-3 py-1 rounded border border-slate-300 dark:border-slate-700">
                  Mark Read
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
  const [users, setUsers] = useState<any[]>([]);
  const [roles, setRoles] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [form, setForm] = useState({ username: "", email: "", full_name: "", role: "Developer", password: "" });

  const load = async () => {
    try {
      const res = await apiRequest("/api/users");
      setUsers(res.users || []);
      setRoles(res.roles || []);
    } catch (e: any) {
      setError(e.message);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    try {
      await apiRequest("/api/users", { method: "POST", body: JSON.stringify(form) });
      setForm({ username: "", email: "", full_name: "", role: "Developer", password: "" });
      load();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const changeRole = async (id: string, role: string) => {
    setError("");
    try {
      await apiRequest(`/api/users/${id}`, { method: "PATCH", body: JSON.stringify({ role }) });
      load();
    } catch (err: any) {
      setError(err.message);
    }
  };

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-semibold flex items-center gap-2"><Users className="h-5 w-5 text-teal-600" /> User Management (RBAC)</h1>
      {error && <ErrorBanner message={error} onDismiss={() => setError("")} />}

      <form onSubmit={create} className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-4 grid grid-cols-1 md:grid-cols-6 gap-3 text-xs">
        <input required placeholder="Username" value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-transparent" />
        <input required type="email" placeholder="Email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-transparent" />
        <input placeholder="Full Name" value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-transparent" />
        <select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })} className="px-2 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900">
          {roles.map((r) => <option key={r} value={r}>{r}</option>)}
        </select>
        <input required minLength={8} type="password" placeholder="Password (8+ chars)" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-transparent" />
        <button type="submit" className="px-3 py-1.5 rounded bg-navy-700 text-white font-medium">Create User</button>
      </form>

      <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 overflow-x-auto">
        <table className="w-full text-xs text-left">
          <thead className="border-b border-slate-200 dark:border-slate-700 text-slate-500">
            <tr>
              <th className="p-3">Username</th>
              <th className="p-3">Email</th>
              <th className="p-3">Role</th>
              <th className="p-3">Status</th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id} className="border-b border-slate-100 dark:border-slate-700/60">
                <td className="p-3 font-semibold">{u.username}</td>
                <td className="p-3">{u.email}</td>
                <td className="p-3">
                  <select value={u.role} onChange={(e) => changeRole(u.id, e.target.value)} className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900">
                    {roles.map((r) => <option key={r} value={r}>{r}</option>)}
                  </select>
                </td>
                <td className="p-3"><StatusBadge status={u.is_active ? "active" : "disabled"} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export const SettingsPage: React.FC = () => {
  const [info, setInfo] = useState<any>(null);
  const [backupMsg, setBackupMsg] = useState("");

  useEffect(() => {
    apiRequest("/api/settings").then(setInfo);
  }, []);

  const triggerBackup = async () => {
    const res = await apiRequest("/api/settings/backup", { method: "POST" });
    setBackupMsg(res.backup_path ? `Backup saved at ${res.backup_path}` : "External DB backup managed outside SQLite");
  };

  if (!info) return <LoadingSkeleton />;

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-semibold flex items-center gap-2"><Settings className="h-5 w-5 text-teal-600" /> System Settings</h1>
      {backupMsg && <div className="rounded bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs text-emerald-700">{backupMsg}</div>}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-xs">
        <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-4 space-y-2">
          <h2 className="text-sm font-semibold">Environment Diagnostics (Sanitized)</h2>
          <pre className="bg-slate-50 dark:bg-slate-900 p-3 rounded overflow-x-auto">{JSON.stringify(info.environment, null, 2)}</pre>
          <button onClick={triggerBackup} className="px-3 py-1.5 rounded bg-navy-700 text-white font-medium">Create Database Backup</button>
        </div>

        <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-4 space-y-2">
          <h2 className="text-sm font-semibold">Candidate Ranking Weights</h2>
          <pre className="bg-slate-50 dark:bg-slate-900 p-3 rounded">{JSON.stringify(info.weights, null, 2)}</pre>
          <h2 className="text-sm font-semibold pt-2">Configured AI Models</h2>
          <pre className="bg-slate-50 dark:bg-slate-900 p-3 rounded overflow-x-auto">{JSON.stringify(info.model_configurations, null, 2)}</pre>
        </div>
      </div>
    </div>
  );
};
