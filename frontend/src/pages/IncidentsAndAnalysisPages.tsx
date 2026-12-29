import React, { useEffect, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { Bot, Play, Plus, Search, Network } from "lucide-react";
import { ReactFlow, Background, Controls, MiniMap } from "@xyflow/react";
import { apiRequest } from "../api/client";
import { EmptyState, ErrorBanner, LoadingSkeleton, StatusBadge } from "../components/UiPrimitives";

export const IncidentCenterPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const [incidents, setIncidents] = useState<any[]>([]);
  const [search, setSearch] = useState(searchParams.get("search") || "");
  const [statusFilter, setStatusFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [runningId, setRunningId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [form, setForm] = useState({
    service_name: "python-fastapi-target",
    language: "python",
    classification: "sql_injection",
    severity: "critical",
    description: "Detected SQL syntax error on /api/users/search",
  });

  const load = async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ page: "1", page_size: "50" });
      if (search) qs.set("search", search);
      if (statusFilter) qs.set("status", statusFilter);
      const res = await apiRequest(`/api/incidents?${qs.toString()}`);
      setIncidents(res.incidents || []);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [statusFilter]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    try {
      await apiRequest("/api/incidents", {
        method: "POST",
        body: JSON.stringify({
          ...form,
          evidence: [
            {
              source: "log",
              type: `${form.classification}_alert`,
              severity: form.severity,
              content: { raw_line: form.description, file: "app/main.py" },
            },
          ],
        }),
      });
      load();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const runWorkflow = async (incCode: string) => {
    setRunningId(incCode);
    setError("");
    try {
      await apiRequest(`/api/incidents/${incCode}/run`, {
        method: "POST",
        body: JSON.stringify({ allow_deterministic_demo_fallback: true }),
      });
      load();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setRunningId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold">Incident Center</h1>
        <div className="flex items-center gap-2">
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter by ID, service, CWE..."
            className="px-3 py-1.5 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
          />
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-2 py-1.5 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
          >
            <option value="">All Statuses</option>
            <option value="detected">detected</option>
            <option value="investigating">investigating</option>
            <option value="pending_approval">pending_approval</option>
            <option value="approved">approved</option>
            <option value="deployed">deployed</option>
            <option value="rolled_back">rolled_back</option>
            <option value="rejected">rejected</option>
          </select>
          <button onClick={load} className="px-3 py-1.5 rounded bg-navy-700 text-white text-xs">
            Search
          </button>
        </div>
      </div>

      {error && <ErrorBanner message={error} onDismiss={() => setError("")} />}

      <form onSubmit={handleCreate} className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-4 grid grid-cols-1 md:grid-cols-6 gap-3 items-end">
        <div>
          <label className="block text-[11px] font-medium mb-1">Service</label>
          <input value={form.service_name} onChange={(e) => setForm({ ...form, service_name: e.target.value })} className="w-full px-2.5 py-1.5 text-xs rounded border border-slate-300 dark:border-slate-700 bg-transparent" />
        </div>
        <div>
          <label className="block text-[11px] font-medium mb-1">Classification</label>
          <select value={form.classification} onChange={(e) => setForm({ ...form, classification: e.target.value })} className="w-full px-2 py-1.5 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900">
            <option value="sql_injection">SQL Injection (CWE-89)</option>
            <option value="xss">XSS (CWE-79)</option>
            <option value="missing_auth">Missing Auth (CWE-862)</option>
            <option value="ssrf">SSRF (CWE-918)</option>
            <option value="path_traversal">Path Traversal (CWE-22)</option>
            <option value="command_injection">Command Injection (CWE-78)</option>
            <option value="insecure_deserialization">Deserialization (CWE-502)</option>
            <option value="hardcoded_credentials">Hardcoded Creds (CWE-798)</option>
          </select>
        </div>
        <div>
          <label className="block text-[11px] font-medium mb-1">Severity</label>
          <select value={form.severity} onChange={(e) => setForm({ ...form, severity: e.target.value })} className="w-full px-2 py-1.5 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900">
            <option value="critical">critical</option>
            <option value="high">high</option>
            <option value="medium">medium</option>
          </select>
        </div>
        <div className="md:col-span-2">
          <label className="block text-[11px] font-medium mb-1">Evidence Summary</label>
          <input value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="w-full px-2.5 py-1.5 text-xs rounded border border-slate-300 dark:border-slate-700 bg-transparent" />
        </div>
        <button type="submit" className="inline-flex items-center justify-center gap-1 py-1.5 px-3 rounded bg-teal-700 hover:bg-teal-800 text-white text-xs font-medium">
          <Plus className="h-3.5 w-3.5" /> Create Incident
        </button>
      </form>

      {loading ? (
        <LoadingSkeleton />
      ) : incidents.length === 0 ? (
        <EmptyState title="No incidents found" description="Create a synthetic incident or enable monitoring on an application." />
      ) : (
        <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="border-b border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-500">
              <tr>
                <th className="p-3">Incident</th>
                <th className="p-3">Service</th>
                <th className="p-3">Classification</th>
                <th className="p-3">Severity</th>
                <th className="p-3">Status</th>
                <th className="p-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {incidents.map((inc) => (
                <tr key={inc.id} className="border-b border-slate-100 dark:border-slate-700/60 last:border-0">
                  <td className="p-3 font-mono font-semibold">
                    <Link to={`/incidents/${inc.incident_code}`} className="text-navy-700 dark:text-teal-400 hover:underline">
                      {inc.incident_code}
                    </Link>
                  </td>
                  <td className="p-3">{inc.service_name}</td>
                  <td className="p-3"><code>{inc.classification}</code></td>
                  <td className="p-3"><StatusBadge status={inc.severity} /></td>
                  <td className="p-3"><StatusBadge status={inc.status} /></td>
                  <td className="p-3 text-right space-x-2">
                    <button
                      disabled={runningId === inc.incident_code}
                      onClick={() => runWorkflow(inc.incident_code)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-navy-700 text-white text-xs disabled:opacity-50"
                    >
                      <Play className="h-3 w-3" /> {runningId === inc.incident_code ? "Running..." : "Run Pipeline"}
                    </button>
                    <Link to={`/incidents/${inc.incident_code}`} className="inline-flex px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700">
                      Inspect
                    </Link>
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

export const IncidentDetailsPage: React.FC = () => {
  const { id } = useParams();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!id) return;
    apiRequest(`/api/incidents/${id}`)
      .then(setData)
      .catch((e: any) => setError(e.message))
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) return <LoadingSkeleton />;
  if (error) return <ErrorBanner message={error} />;
  if (!data) return <EmptyState title="Incident not found" description="Select an incident from Incident Center." />;

  const xai = data.xai_report || {};
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">{data.incident_code} — {data.title}</h1>
          <p className="text-xs text-slate-500">{data.service_name} ({data.language}) • v{data.application_version}</p>
        </div>
        <div className="flex items-center gap-2">
          <StatusBadge status={data.severity} />
          <StatusBadge status={data.status} />
        </div>
      </div>

      {Object.keys(xai).length > 0 && (
        <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-4 space-y-2">
          <h2 className="text-sm font-semibold">Explainable AI (XAI) Decision Summary</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            <div><span className="font-semibold">What happened:</span> {xai.what_happened}</div>
            <div><span className="font-semibold">Likely root cause:</span> {xai.likely_root_cause}</div>
            <div><span className="font-semibold">Why repair proposed:</span> {xai.why_repair_proposed}</div>
            <div><span className="font-semibold">Recommended action:</span> {xai.recommended_developer_action}</div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-4">
          <h2 className="text-sm font-semibold mb-3">Redacted Evidence ({data.evidence?.length ?? 0})</h2>
          <div className="space-y-2 max-h-80 overflow-y-auto">
            {(data.evidence || []).map((ev: any) => (
              <div key={ev.id} className="p-2.5 rounded border border-slate-100 dark:border-slate-700 text-xs">
                <div className="flex justify-between font-medium mb-1">
                  <span>{ev.source} — {ev.type}</span>
                  <StatusBadge status={ev.severity} />
                </div>
                <pre className="text-[11px] text-slate-600 dark:text-slate-300 whitespace-pre-wrap">{JSON.stringify(ev.content, null, 2)}</pre>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-4">
          <h2 className="text-sm font-semibold mb-3">Agent Executions ({data.agent_executions?.length ?? 0})</h2>
          <div className="space-y-2 max-h-80 overflow-y-auto">
            {(data.agent_executions || []).map((a: any) => (
              <div key={a.id} className="p-2.5 rounded border border-slate-100 dark:border-slate-700 text-xs">
                <div className="flex justify-between items-center">
                  <span className="font-semibold">{a.role}</span>
                  <div className="flex items-center gap-2">
                    <span className="text-slate-500">{a.duration_ms} ms</span>
                    <StatusBadge status={a.status} />
                  </div>
                </div>
                <p className="text-slate-600 dark:text-slate-300 mt-1">{a.decision_summary}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

const SIX_AGENTS = [
  { key: "threat_detection", label: "1. Threat Detection" },
  { key: "root_cause_analysis", label: "2. Causal Root Cause" },
  { key: "context_intelligence", label: "3. Context Intelligence" },
  { key: "repair_generation", label: "4. Repair Generation" },
  { key: "patch_verification", label: "5. Independent Verification" },
  { key: "recovery_governance", label: "6. Recovery Governance" },
];

export const AgentActivityPage: React.FC = () => {
  const [executions, setExecutions] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiRequest("/api/agents?limit=100")
      .then((d) => setExecutions(d.executions || []))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingSkeleton />;

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-semibold flex items-center gap-2"><Bot className="h-5 w-5 text-teal-600" /> AI Agent Activity</h1>

      <div className="grid grid-cols-2 md:grid-cols-6 gap-3">
        {SIX_AGENTS.map((ag) => {
          const latest = executions.find((e) => e.agent_name === ag.key);
          return (
            <div key={ag.key} className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-3 text-xs">
              <div className="font-semibold mb-1.5">{ag.label}</div>
              <StatusBadge status={latest?.status || "pending"} />
              <div className="mt-2 text-[11px] text-slate-500">
                {latest ? `${latest.duration_ms} ms • retries: ${latest.retry_count}` : "Awaiting execution"}
              </div>
            </div>
          );
        })}
      </div>

      {executions.length === 0 ? (
        <EmptyState title="No agent activity recorded" description="Run a pipeline on an incident to inspect live agent execution traces." />
      ) : (
        <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 divide-y divide-slate-100 dark:divide-slate-700">
          {executions.map((ex) => (
            <div key={ex.id} className="p-3.5 text-xs flex flex-wrap justify-between gap-2">
              <div>
                <div className="font-semibold">{ex.role} <span className="font-mono text-[11px] text-slate-500">({ex.agent_name})</span></div>
                <div className="text-slate-600 dark:text-slate-300 mt-0.5">{ex.decision_summary}</div>
              </div>
              <div className="flex items-center gap-3">
                <span className="text-slate-500">{ex.duration_ms} ms</span>
                <StatusBadge status={ex.status} />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export const RootCauseAnalysisPage: React.FC = () => {
  const [causes, setCauses] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiRequest("/api/root-causes")
      .then((d) => setCauses(d.root_causes || []))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingSkeleton />;

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-semibold flex items-center gap-2"><Search className="h-5 w-5 text-teal-600" /> Root Cause Analysis</h1>
      {causes.length === 0 ? (
        <EmptyState title="No root cause analyses recorded" description="Execute an incident pipeline to generate causal chains and ranked hypotheses." />
      ) : (
        <div className="space-y-4">
          {causes.map((r) => (
            <div key={r.id} className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-4 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-sm">{r.hypothesis}</span>
                <StatusBadge status={r.is_inferred ? "AI-Inferred Hypothesis" : "Observed"} />
              </div>
              <div className="text-slate-500">
                Component: <code>{r.affected_component?.file}</code> ({r.affected_component?.function}) • Confidence: {(r.confidence * 100).toFixed(0)}%
              </div>
              {r.causal_chain?.length > 0 && (
                <div>
                  <div className="font-semibold mt-2">Causal Chain:</div>
                  <ol className="list-decimal list-inside space-y-0.5 text-slate-600 dark:text-slate-300">
                    {r.causal_chain.map((step: string, idx: number) => <li key={idx}>{step}</li>)}
                  </ol>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export const KnowledgeGraphPage: React.FC = () => {
  const [graphData, setGraphData] = useState<any>({ nodes: [], edges: [], stats: {} });
  const [originFilter, setOriginFilter] = useState("");
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const qs = originFilter ? `?origin=${originFilter}` : "";
      const data = await apiRequest(`/api/knowledge-graph${qs}`);
      setGraphData(data);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [originFilter]);

  const rebuild = async () => {
    await apiRequest("/api/knowledge-graph/build?app_name=python-fastapi-target", { method: "POST" });
    load();
  };

  const rfNodes = (graphData.nodes || []).slice(0, 60).map((n: any, idx: number) => ({
    id: n.id,
    position: { x: (idx % 5) * 230, y: Math.floor(idx / 5) * 100 },
    data: { label: `[${n.node_type}] ${n.label}` },
    style: {
      fontSize: 11,
      borderRadius: 6,
      border: "1px solid #94a3b8",
      padding: 6,
      background: n.node_type === "Incident" ? "#fef3c7" : n.node_type === "Root Cause" ? "#fee2e2" : "#ffffff",
      color: "#0f172a",
    },
  }));

  const rfEdges = (graphData.edges || []).slice(0, 100).map((e: any) => ({
    id: e.id,
    source: e.source,
    target: e.target,
    label: `${e.relation} (${e.origin})`,
    animated: e.origin === "ai_inferred",
    style: { stroke: e.origin === "ai_inferred" ? "#d97706" : "#0f766e" },
    labelStyle: { fontSize: 9 },
  }));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold flex items-center gap-2"><Network className="h-5 w-5 text-teal-600" /> Knowledge Graph</h1>
        <div className="flex items-center gap-2">
          <select value={originFilter} onChange={(e) => setOriginFilter(e.target.value)} className="px-2.5 py-1.5 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800">
            <option value="">All Origins (Observed + AI-Inferred)</option>
            <option value="observed">Observed Only</option>
            <option value="ai_inferred">AI-Inferred Only</option>
          </select>
          <button onClick={rebuild} className="px-3 py-1.5 rounded bg-navy-700 text-white text-xs font-medium">
            Rebuild From Source
          </button>
        </div>
      </div>

      <div className="text-xs text-slate-500">
        Nodes: {graphData.stats?.total_nodes ?? 0} • Observed Edges: {graphData.stats?.observed_edges ?? 0} • AI-Inferred Edges: {graphData.stats?.ai_inferred_edges ?? 0}
      </div>

      <div className="h-[520px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 overflow-hidden">
        {loading ? (
          <LoadingSkeleton rows={6} />
        ) : rfNodes.length === 0 ? (
          <EmptyState title="Knowledge Graph is empty" description="Click 'Rebuild From Source' or run an incident workflow to populate graph nodes." />
        ) : (
          <ReactFlow nodes={rfNodes} edges={rfEdges} fitView>
            <Background />
            <Controls />
            <MiniMap />
          </ReactFlow>
        )}
      </div>
    </div>
  );
};
